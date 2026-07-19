/**
 * 代码缺陷自动化审计工具
 *
 * 扫描项目中以下四类缺陷：
 *   R1 — 硬编码 Mock 数据 / 占位字符串
 *   R2 — 空实现 / Stub 函数（Alert.alert 占位、TODO 空回调）
 *   R3 — 死链接 / 占位 URL（router.push 目标不存在、空 href）
 *   R4 — locked / disabled 占位组件
 *
 * 用法：
 *   npx tsx scripts/audit/code-audit.ts [srcDir] [--json]
 *   默认扫描 src/，输出 Markdown 报告到项目根目录。
 *   --json 额外输出 JSON 格式。
 *
 * 依赖：typescript（项目已有）
 */

import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

// ──────────────────────────── 类型定义 ────────────────────────────

interface IssueLocation {
  file: string;
  line: number;
  column: number;
  snippet: string; // 相关代码片段（截断到 120 字）
}

interface Issue {
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  category: string;
  title: string;
  description: string;
  location: IssueLocation;
  suggestion?: string;
}

interface AuditReport {
  summary: {
    totalFiles: number;
    scannedFiles: number;
    totalIssues: number;
    bySeverity: Record<string, number>;
    byCategory: Record<string, number>;
    byRule: Record<string, number>;
  };
  issues: Issue[];
}

// ──────────────────────────── 配置 ────────────────────────────

const CONFIG = {
  /** Glob 匹配排除的路径 */
  excludeGlobs: [
    '**/node_modules/**',
    '**/dist/**',
    '**/__tests__/**',
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
    '**/android/**',
    '**/ios/**',
  ],

  /** 硬编码占位字符串正则（匹配后标记为 warning） */
  placeholderPatterns: [
    { pattern: /['"]加载中[….]*['"]/, label: '硬编码加载占位符' },
    { pattern: /['"]暂无['"]/, label: '硬编码空状态占位符' },
    { pattern: /['"]\d+\.?\d*万['"]/, label: '硬编码数字（疑似 Mock 数据）' },
    { pattern: /功能开发中[,，]?\s*敬请期待/, label: 'Stub 功能文案' },
    { pattern: /即将上线/, label: '占位上线预告文案' },
  ],

  /** 明确标记 Mock 数据的变量/常量名模式 */
  mockNamePatterns: [
    /^MOCK_/,
    /^mock[A-Z]/,
    /^SAMPLE_/,
    /^SAMPLE[A-Z]/,
    /[Mm]ock[Dd]ata/,
    /^DUMMY_/,
    /^FAKE_/,
  ],

  /** 空实现 Alert 消息模板（精确匹配） */
  stubAlertMessages: [
    '功能开发中',
    '即将上线',
    '敬请期待',
    '开发中',
    '功能锁定',
    '等级解锁',
    '功能开发中，敬请期待',
  ],

  /** 空回调模式（出现这些则标记） */
  emptyCallbackPatterns: [
    { pattern: /\/\/\s*TODO[：:]\s*\S+/, label: 'TODO 回调占位（未实现）' },
    { pattern: /\/\/\s*FIXME[：:]\s*\S+/, label: 'FIXME 标记' },
  ],

  /** router.push 所在文件相对路径映射（用于验证目标页面是否存在） */
  routerBaseDir: 'src/app',
} as const;

// ──────────────────────────── 工具函数 ────────────────────────────

function getFiles(dir: string, exts = ['.ts', '.tsx']): string[] {
  const results: string[] = [];
  function walk(d: string) {
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const e of entries) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) {
        if (!CONFIG.excludeGlobs.some((g) => minimatch(fp, g))) {
          walk(fp);
        }
      } else if (exts.includes(path.extname(e.name))) {
        if (!CONFIG.excludeGlobs.some((g) => minimatch(fp, g))) {
          results.push(fp);
        }
      }
    }
  }
  walk(dir);
  return results;
}

/** 极简 minimatch（支持 ** 和 *） */
function minimatch(str: string, pattern: string): boolean {
  const re = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '<<<GLOBSTAR>>>')
    .replace(/\*/g, '[^/\\\\]*')
    .replace(/<<<GLOBSTAR>>>/g, '.*');
  return new RegExp(re).test(str.replace(/\\/g, '/'));
}

function getLineCol(source: string, pos: number): { line: number; column: number } {
  const before = source.substring(0, pos);
  const line = (before.match(/\n/g) || []).length + 1;
  const lastNewline = before.lastIndexOf('\n');
  const column = pos - lastNewline;
  return { line, column };
}

function extractSnippet(source: string, pos: number, maxLen = 120): string {
  const start = Math.max(0, pos);
  const lineStart = source.lastIndexOf('\n', start) + 1;
  const lineEnd = source.indexOf('\n', start);
  const line = source.substring(lineStart, lineEnd === -1 ? source.length : lineEnd);
  return line.trim().substring(0, maxLen);
}

/** 检查节点前面是否有 // DEV-ONLY 注释 */
function hasDevOnlyComment(source: string, node: ts.Node, sourceFile: ts.SourceFile): boolean {
  const nodeStart = node.getStart(sourceFile);
  const lineStart = source.lastIndexOf('\n', nodeStart - 1) + 1;
  const prevLineEnd = lineStart > 0 ? lineStart - 1 : 0;
  const prevLineStart = prevLineEnd > 0 ? source.lastIndexOf('\n', prevLineEnd - 1) + 1 : 0;
  const prevLine = source.substring(prevLineStart, prevLineEnd).trim();
  return /DEV-ONLY/i.test(prevLine);
}

/** 创建 Issue 对象 */
function issue(
  ruleId: string,
  severity: Issue['severity'],
  category: string,
  title: string,
  description: string,
  location: IssueLocation,
  suggestion?: string,
): Issue {
  return { ruleId, severity, category, title, description, location, suggestion };
}

/** 去重 key：同一文件的同一位置只报告一次 */
function dedupKey(ruleId: string, file: string, line: number): string {
  return `${ruleId}::${file}::${line}`;
}

// ──────────────────────────── AST 检测规则 ────────────────────────────

interface RuleContext {
  sourceFile: ts.SourceFile;
  source: string;
  filePath: string;
  issues: Issue[];
}

// ── R1：硬编码 Mock 数据 ──

function detectHardcodedData(ctx: RuleContext): void {
  const { sourceFile, source, filePath } = ctx;
  const seen = new Set<string>(); // 同文件同位置去重，避免 R1 重复报告

  function visit(node: ts.Node) {
    // 1.1 变量声明含 MOCK_ / SAMPLE_ 等命名（跳过带有 DEV-ONLY 前置注释的情况）
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const name = node.name.text;
      if (CONFIG.mockNamePatterns.some((p) => p.test(name))) {
        // 跳过带有 DEV-ONLY 标记注释的声明
        if (hasDevOnlyComment(source, node, sourceFile)) return;
        const pos = node.name.getStart(sourceFile);
        const loc: IssueLocation = {
          file: filePath,
          ...getLineCol(source, pos),
          snippet: extractSnippet(source, pos),
        };
        const key = dedupKey('R1-MOCK-NAME', filePath, loc.line);
        if (!seen.has(key)) {
          seen.add(key);
          ctx.issues.push(
            issue('R1-MOCK-NAME', 'warning', 'hardcoded-mock',
              `Mock 数据声明: \`${name}\``,
              `变量命名 "${name}" 匹配 Mock 数据特征，可能包含硬编码占位数据。`,
              loc,
              '考虑从数据库/API 获取真实数据，或标记为 DEV-only。',
            ),
          );
        }
      }
    }

    // 1.2 字符串字面量匹配占位模式（WIP 文案降级为 info）
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const text = node.text;
      for (const pp of CONFIG.placeholderPatterns) {
        if (pp.pattern.test(text)) {
          const pos = node.getStart(sourceFile);
          const { line } = getLineCol(source, pos);
          const key = dedupKey('R1-PLACEHOLDER', filePath, line);
          if (seen.has(key)) continue; // 同一行不重复报
          seen.add(key);

          const loc: IssueLocation = {
            file: filePath,
            ...getLineCol(source, pos),
            snippet: extractSnippet(source, pos),
          };
          const isWipUiCopy = pp.label === 'Stub 功能文案' || pp.label === '占位上线预告文案';
          ctx.issues.push(
            issue('R1-PLACEHOLDER', isWipUiCopy ? 'info' : 'warning', 'hardcoded-mock',
              `${pp.label}: "${text}"`,
              `发现硬编码占位字符串 "${text}"，疑似 Mock 数据或未接真实数据源。`,
              loc,
              isWipUiCopy ? '确认该文案是否为设计预期的 WIP 提示。' : '替换为数据库查询结果或 API 响应值。',
            ),
          );
          break; // 一个节点只报一次
        }
      }
    }

    // 1.3 useState 默认值（仅标记明显异常的：大数或字符串 Mock）
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const callee = node.expression.text;
      if ((callee === 'useState' || callee === 'useRef') && node.arguments.length > 0) {
        const arg = node.arguments[0];
        // 跳过常见计数器类命名 (step, index, page, tab 等)
        let isCounter = false;
        const parentStatement = findParentVariable(node);
        if (parentStatement && ts.isIdentifier(parentStatement.name)) {
          const varName = parentStatement.name.text;
          isCounter = /^(step|index|page|tab|count|offset|current|progress|activeIndex|selectedIndex)$/i.test(varName);
        }
        if (ts.isNumericLiteral(arg) && !isCounter) {
          const pos = arg.getStart(sourceFile);
          const { line } = getLineCol(source, pos);
          const key = dedupKey('R1-USESTATE', filePath, line);
          if (!seen.has(key)) {
            seen.add(key);
            const loc: IssueLocation = {
              file: filePath,
              ...getLineCol(source, pos),
              snippet: extractSnippet(source, pos),
            };
            ctx.issues.push(
              issue('R1-USESTATE-NUMERIC', 'info', 'hardcoded-mock',
                `useState 硬编码数值初始值: ${arg.text}`,
                `useState 初始值 "${arg.text}" 可能是占位 Mock 数据。`,
                loc,
                '确认该值是否应由数据库或 API 提供。',
              ),
            );
          }
        }
        if (ts.isStringLiteral(arg) && /^['"]\d+\.?\d*万['"]$/.test(arg.text)) {
          const pos = arg.getStart(sourceFile);
          const { line } = getLineCol(source, pos);
          const key = dedupKey('R1-USESTATE', filePath, line);
          if (!seen.has(key)) {
            seen.add(key);
            const loc: IssueLocation = {
              file: filePath,
              ...getLineCol(source, pos),
              snippet: extractSnippet(source, pos),
            };
            ctx.issues.push(
              issue('R1-USESTATE-STRING', 'warning', 'hardcoded-mock',
                `useState 硬编码 Mock 字符串: "${arg.text}"`,
                `useState 初始值 "${arg.text}" 是明显 Mock 数据。`,
                loc,
              ),
            );
          }
        }
      }
    }

    // 1.4 对象字面量属性值为明显 Mock 模式（已由 1.2 覆盖则跳过）
    if (ts.isPropertyAssignment(node)) {
      const val = node.initializer;
      if (ts.isStringLiteral(val)) {
        for (const pp of CONFIG.placeholderPatterns) {
          if (pp.pattern.test(val.text)) {
            const pos = val.getStart(sourceFile);
            const { line } = getLineCol(source, pos);
            const key = dedupKey('R1-OBJ', filePath, line);
            if (seen.has(key)) continue; // 1.2 已报过则跳
            seen.add(key);
            const loc: IssueLocation = {
              file: filePath,
              ...getLineCol(source, pos),
              snippet: extractSnippet(source, pos),
            };
            ctx.issues.push(
              issue('R1-OBJECT-MOCK', 'warning', 'hardcoded-mock',
                `对象属性含 Mock 值: "${val.text}"`,
                `属性值 "${val.text}" 是占位 Mock 数据。`,
                loc,
              ),
            );
            break;
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
}

/** 向上查找变量声明的标识符名 */
function findParentVariable(node: ts.Node): ts.VariableDeclaration | null {
  let current = node.parent;
  while (current) {
    if (ts.isVariableDeclaration(current)) return current;
    current = current.parent;
  }
  return null;
}

// ── R2：空实现 / Stub 函数 ──

function detectStubFunctions(ctx: RuleContext): void {
  const { sourceFile, source, filePath } = ctx;

  function visit(node: ts.Node) {
    // 2.1 箭头函数 / 函数声明内仅含 Alert.alert
    if (
      (ts.isArrowFunction(node) || ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) &&
      node.body
    ) {
      const body = node.body;
      const bodyStatements: ts.Statement[] = ts.isBlock(body)
        ? Array.from(body.statements)
        : [body as unknown as ts.Statement];

      if (bodyStatements.length === 1) {
        const stmt = bodyStatements[0];
        // 检测 Alert.alert(...) 调用
        if (
          ts.isExpressionStatement(stmt) &&
          ts.isCallExpression(stmt.expression) &&
          ts.isPropertyAccessExpression(stmt.expression.expression) &&
          stmt.expression.expression.name.text === 'alert'
        ) {
          const args = stmt.expression.arguments;
          // 检查消息文本是否匹配 Stub 文案
          for (const arg of args) {
            if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
              for (const msg of CONFIG.stubAlertMessages) {
                if (arg.text.includes(msg)) {
                  const pos = stmt.getStart(sourceFile);
                  const loc: IssueLocation = {
                    file: filePath,
                    ...getLineCol(source, pos),
                    snippet: extractSnippet(source, pos),
                  };
                  ctx.issues.push(
                    issue('R2-STUB-ALERT', 'error', 'stub-function',
                      `空实现: Alert.alert("${arg.text.substring(0, 40)}")`,
                      `该函数仅弹出占位 Alert，无实际业务逻辑。`,
                      loc,
                      '实现真正的业务逻辑或标记函数为废弃。',
                    ),
                  );
                  break;
                }
              }
            }
          }
        }
      }

      // 2.2 函数体仅含 TODO 注释（回调为空）
      if (ts.isBlock(body) && body.statements.length === 0) {
        // 查找该函数上一行是否有 TODO 注释
        const funcStart = node.getStart(sourceFile);
        const beforeText = source.substring(Math.max(0, funcStart - 200), funcStart);
        const todoMatch = beforeText.match(/\/\/\s*TODO[：:]\s*(.+?)(?:\n|$)/);
        if (todoMatch) {
          const pos = funcStart;
          const loc: IssueLocation = {
            file: filePath,
            ...getLineCol(source, pos),
            snippet: `// TODO: ${todoMatch[1].trim()}`,
          };
          ctx.issues.push(
            issue('R2-TODO-EMPTY', 'error', 'stub-function',
              `空回调: ${todoMatch[1].trim()}`,
              `TODO 标记的空回调函数，未实现任何逻辑。`,
              loc,
              '实现对应业务逻辑或移除该回调。',
            ),
          );
        }
      }

      // 2.3 函数体仅含 console.log + TODO 注释
      if (ts.isBlock(body) && body.statements.length >= 1) {
        let hasOnlyLog = true;
        for (const st of body.statements) {
          if (ts.isExpressionStatement(st) && ts.isCallExpression(st.expression)) {
            const expr = st.expression;
            if (
              ts.isPropertyAccessExpression(expr.expression) &&
              expr.expression.expression.kind === ts.SyntaxKind.Identifier &&
              (expr.expression.expression as ts.Identifier).text === 'console' &&
              expr.expression.name.text === 'log'
            ) {
              continue;
            }
          }
          hasOnlyLog = false;
          break;
        }
        if (hasOnlyLog && body.statements.length > 0) {
          const funcStart = node.getStart(sourceFile);
          const beforeText = source.substring(Math.max(0, funcStart - 200), funcStart);
          if (/\/\/\s*TODO[：:]/.test(beforeText)) {
            const pos = funcStart;
            const loc: IssueLocation = {
              file: filePath,
              ...getLineCol(source, pos),
              snippet: extractSnippet(source, pos),
            };
            ctx.issues.push(
              issue('R2-TODO-LOG', 'warning', 'stub-function',
                'Stub 实现: console.log + TODO',
                '函数仅含 console.log 和 TODO 注释，未实现业务逻辑。',
                loc,
              ),
            );
          }
        }
      }
    }

    // 2.4 onClick 绑定直接调用 Alert.alert（内联 Stub）
    if (
      ts.isJsxAttribute(node) &&
      node.name.text === 'onPress' &&
      node.initializer &&
      ts.isJsxExpression(node.initializer) &&
      node.initializer.expression
    ) {
      const expr = node.initializer.expression;
      if (ts.isArrowFunction(expr) && ts.isCallExpression(expr.body)) {
        const call = expr.body;
        if (
          ts.isPropertyAccessExpression(call.expression) &&
          call.expression.name.text === 'alert'
        ) {
          for (const arg of call.arguments) {
            if (ts.isStringLiteral(arg)) {
              for (const msg of CONFIG.stubAlertMessages) {
                if (arg.text.includes(msg)) {
                  const pos = node.getStart(sourceFile);
                  const loc: IssueLocation = {
                    file: filePath,
                    ...getLineCol(source, pos),
                    snippet: extractSnippet(source, pos),
                  };
                  ctx.issues.push(
                    issue('R2-INLINE-STUB', 'error', 'stub-function',
                      `内联 Stub: onPress → Alert("${arg.text.substring(0, 30)}")`,
                      `onPress 内联调用 Alert 占位，功能未实现。`,
                      loc,
                      '实现真正的导航或操作逻辑。',
                    ),
                  );
                  break;
                }
              }
            }
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
}

// ── R3：死链接 / 占位 URL ──

function detectDeadLinks(ctx: RuleContext, existingRoutes: Set<string>): void {
  const { sourceFile, source, filePath } = ctx;

  function visit(node: ts.Node) {
    // 3.1 router.push / router.replace 目标路径验证
    if (ts.isCallExpression(node)) {
      if (
        ts.isPropertyAccessExpression(node.expression) &&
        (node.expression.name.text === 'push' || node.expression.name.text === 'replace')
      ) {
        const obj = node.expression.expression;
        const isRouter =
          (ts.isIdentifier(obj) && (obj.text === 'router')) ||
          (ts.isCallExpression(obj) && ts.isIdentifier(obj.expression) && obj.expression.text === 'useRouter');

        if (isRouter && node.arguments.length > 0) {
          const arg = node.arguments[0];
          let routePath = '';
          if (ts.isStringLiteral(arg)) {
            routePath = arg.text;
          } else if (
            ts.isObjectLiteralExpression(arg)
          ) {
            const pathProp = arg.properties.find(
              (p): p is ts.PropertyAssignment =>
                ts.isPropertyAssignment(p) &&
                ts.isIdentifier(p.name) &&
                p.name.text === 'pathname' &&
                ts.isStringLiteral(p.initializer),
            );
            if (pathProp) {
              routePath = pathProp.initializer.text;
            }
          }

          if (routePath && !routePath.startsWith('http')) {
            const cleaned = routePath === '/' ? 'index' : routePath.replace(/^\//, '');
            // Expo Router 文件路由：匹配各种路径组合 + 根路径 index
            const candidateFiles: string[] = [];
            for (const suffix of ['.tsx', '.ts']) {
              candidateFiles.push(`src/app/${cleaned}${suffix}`);
              candidateFiles.push(`src/app/(tabs)/${cleaned}${suffix}`);
              candidateFiles.push(`src/app/${cleaned}/index${suffix}`);
              candidateFiles.push(`src/app/(tabs)/${cleaned}/index${suffix}`);
            }
            const exists = candidateFiles.some((f) => existingRoutes.has(f));

            if (!exists) {
              const pos = arg.getStart(sourceFile);
              const loc: IssueLocation = {
                file: filePath,
                ...getLineCol(source, pos),
                snippet: extractSnippet(source, pos),
              };
              ctx.issues.push(
                issue('R3-DEAD-ROUTE', 'error', 'dead-link',
                  `死链接: router.push("${routePath}")`,
                  `路由目标 "${routePath}" 对应的页面文件不存在。`,
                  loc,
                  '创建对应页面文件或修正路由路径。',
                ),
              );
            }
          }
        }
      }
    }

    // 3.2 href / url / link 属性为空或 '#'
    if (ts.isJsxAttribute(node)) {
      const attrName = node.name.text.toLowerCase();
      if (
        (attrName === 'href' || attrName === 'url' || attrName === 'link') &&
        node.initializer
      ) {
        let val = '';
        if (ts.isStringLiteral(node.initializer)) {
          val = node.initializer.text;
        } else if (
          ts.isJsxExpression(node.initializer) &&
          node.initializer.expression &&
          ts.isStringLiteral(node.initializer.expression)
        ) {
          val = node.initializer.expression.text;
        }
        if (val === '' || val === '#') {
          const pos = node.getStart(sourceFile);
          const loc: IssueLocation = {
            file: filePath,
            ...getLineCol(source, pos),
            snippet: extractSnippet(source, pos),
          };
          ctx.issues.push(
            issue('R3-EMPTY-URL', 'error', 'dead-link',
              `空 URL 属性: ${attrName}="${val}"`,
              `"${attrName}" 属性值为空，链接无效。`,
              loc,
              '填充实际链接 URL。',
            ),
          );
        }
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
}

// ── R4：locked / disabled 占位组件 ──

function detectPlaceholderUI(ctx: RuleContext): void {
  const { sourceFile, source, filePath } = ctx;

  function visit(node: ts.Node) {
    // 4.1 对象属性 locked: true（跳过颜色常量如 '#E5E5E5'）
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      (node.name.text === 'locked' || node.name.text === 'disabled')
    ) {
      const valRaw = node.initializer.getText(sourceFile);
      const isColorHex = /^['"]#[0-9a-fA-F]{3,8}['"]$/.test(valRaw);
      if (
        node.initializer.kind === ts.SyntaxKind.TrueKeyword ||
        (ts.isStringLiteral(node.initializer) && node.initializer.text !== '' && !isColorHex)
      ) {
        const value =
          node.initializer.kind === ts.SyntaxKind.TrueKeyword
            ? 'true'
            : `"${(node.initializer as ts.StringLiteral).text}"`;
        const pos = node.getStart(sourceFile);
        const loc: IssueLocation = {
          file: filePath,
          ...getLineCol(source, pos),
          snippet: extractSnippet(source, pos),
        };
        ctx.issues.push(
          issue('R4-LOCKED-UI', 'info', 'placeholder-ui',
            `占位组件: ${node.name.text}=${value}`,
            `组件标记为 ${node.name.text}=${value}，功能未启用。`,
            loc,
            '完成对应功能开发后移除锁定标记。',
          ),
        );
      }
    }

    // 4.2 lockLabel 属性
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'lockLabel' &&
      ts.isStringLiteral(node.initializer)
    ) {
      const pos = node.getStart(sourceFile);
      const loc: IssueLocation = {
        file: filePath,
        ...getLineCol(source, pos),
        snippet: extractSnippet(source, pos),
      };
      ctx.issues.push(
        issue('R4-LOCKLABEL', 'info', 'placeholder-ui',
          `锁定等级标签: "${node.initializer.text}"`,
          `lockLabel="${node.initializer.text}" 标记该功能受限访问。`,
          loc,
        ),
      );
    }

    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
}

// ──────────────────────────── 主扫描逻辑 ────────────────────────────

function buildRouteIndex(srcDir: string, projectRoot: string): Set<string> {
  const routes = new Set<string>();
  const appDir = path.resolve(projectRoot, CONFIG.routerBaseDir);
  function walk(d: string) {
    if (!fs.existsSync(d)) return;
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const e of entries) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'node_modules' && !e.name.startsWith('.')) {
          walk(fp);
        }
      } else if (['.tsx', '.ts'].includes(path.extname(e.name))) {
        // 存储相对路径（从 projectRoot 开始），方便后续匹配
        routes.add(path.relative(projectRoot, fp).replace(/\\/g, '/'));
      }
    }
  }
  walk(appDir);
  return routes;
}

function scanFile(
  filePath: string,
  source: string,
  routeIndex: Set<string>,
): Issue[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  const ctx: RuleContext = {
    sourceFile,
    source,
    filePath,
    issues: [],
  };

  detectHardcodedData(ctx);
  detectStubFunctions(ctx);
  detectDeadLinks(ctx, routeIndex);
  detectPlaceholderUI(ctx);

  return ctx.issues;
}

function generateMarkdownReport(report: AuditReport): string {
  const s = report.summary;
  const lines: string[] = [
    '# 代码缺陷审计报告',
    '',
    `> 扫描时间：${new Date().toISOString()}`,
    `> 扫描文件：${s.scannedFiles} / ${s.totalFiles}`,
    '',
    '## 概览',
    '',
    `| 指标 | 数值 |`,
    `|------|------|`,
    `| 缺陷总数 | **${s.totalIssues}** |`,
    `| 错误 (error) | ${s.bySeverity.error || 0} |`,
    `| 警告 (warning) | ${s.bySeverity.warning || 0} |`,
    `| 信息 (info) | ${s.bySeverity.info || 0} |`,
    '',
    '### 按类别分布',
    '',
    ...Object.entries(s.byCategory).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '### 按规则分布',
    '',
    ...Object.entries(s.byRule).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '---',
    '',
    '## 缺陷详情',
    '',
  ];

  // 按严重程度分组
  const bySev = { error: [] as Issue[], warning: [] as Issue[], info: [] as Issue[] };
  for (const iss of report.issues) {
    bySev[iss.severity].push(iss);
  }

  for (const sev of ['error', 'warning', 'info'] as const) {
    const items = bySev[sev];
    if (items.length === 0) continue;

    const sevLabel = { error: '🔴 错误', warning: '🟡 警告', info: '🔵 信息' }[sev];
    lines.push(`### ${sevLabel}（${items.length} 项）`);
    lines.push('');

    for (const iss of items) {
      lines.push(`#### ${iss.title}`);
      lines.push('');
      lines.push(`- **规则**：\`${iss.ruleId}\` | **严重度**：${iss.severity}`);
      lines.push(`- **位置**：\`${iss.location.file}:${iss.location.line}:${iss.location.column}\``);
      lines.push(`- **说明**：${iss.description}`);
      if (iss.suggestion) {
        lines.push(`- **建议**：${iss.suggestion}`);
      }
      lines.push('');
      lines.push('```');
      lines.push(iss.location.snippet);
      lines.push('```');
      lines.push('');
    }
  }

  lines.push('---');
  lines.push('');
  lines.push('*报告由 `scripts/audit/code-audit.ts` 自动生成*');

  return lines.join('\n');
}

// ──────────────────────────── 入口 ────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const srcDir = path.resolve(args[0] || 'src');
  const outputJson = args.includes('--json');

  const projectRoot = path.resolve(srcDir, '..');

  if (!fs.existsSync(srcDir)) {
    console.error(`错误：源码目录不存在: ${srcDir}`);
    process.exit(1);
  }

  console.log(`🔍 扫描目录: ${srcDir}`);

  const files = getFiles(srcDir);
  const relevantFiles = files.filter(
    (f) => !CONFIG.excludeGlobs.some((g) => minimatch(f, g)),
  );
  const routeIndex = buildRouteIndex(srcDir, projectRoot);

  console.log(`📄 待扫描文件: ${relevantFiles.length}`);
  console.log(`🗺️  已知路由: ${routeIndex.size} 个`);
  console.log('');

  const allIssues: Issue[] = [];

  for (const filePath of relevantFiles) {
    const relPath = path.relative(projectRoot, filePath);
    const source = fs.readFileSync(filePath, 'utf-8');
    const issues = scanFile(filePath, source, routeIndex);
    // 转换为相对路径
    for (const iss of issues) {
      iss.location.file = relPath;
    }
    allIssues.push(...issues);
  }

  // 构建报告
  const bySeverity: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const byRule: Record<string, number> = {};

  for (const iss of allIssues) {
    bySeverity[iss.severity] = (bySeverity[iss.severity] || 0) + 1;
    byCategory[iss.category] = (byCategory[iss.category] || 0) + 1;
    byRule[iss.ruleId] = (byRule[iss.ruleId] || 0) + 1;
  }

  const report: AuditReport = {
    summary: {
      totalFiles: files.length,
      scannedFiles: relevantFiles.length,
      totalIssues: allIssues.length,
      bySeverity,
      byCategory,
      byRule,
    },
    issues: allIssues,
  };

  // 输出 Markdown 报告
  const mdPath = path.join(projectRoot, 'code-audit-report.md');
  fs.writeFileSync(mdPath, generateMarkdownReport(report), 'utf-8');
  console.log(`✅ Markdown 报告: ${mdPath}`);

  // 可选 JSON 输出
  if (outputJson) {
    const jsonPath = path.join(projectRoot, 'code-audit-report.json');
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');
    console.log(`✅ JSON 报告: ${jsonPath}`);
  }

  // 摘要输出
  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  审计摘要');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`  文件数:  ${report.summary.scannedFiles}`);
  console.log(`  缺陷数:  ${report.summary.totalIssues}`);
  console.log(`  🔴 错误: ${bySeverity.error || 0}`);
  console.log(`  🟡 警告: ${bySeverity.warning || 0}`);
  console.log(`  🔵 信息: ${bySeverity.info || 0}`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  process.exit(report.summary.totalIssues > 0 ? 0 : 0);
}

main().catch((err) => {
  console.error('审计脚本异常:', err);
  process.exit(1);
});

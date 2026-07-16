/**
 * 组件依赖矩阵扫描脚本
 *
 * 扫描 src/ 下所有 .tsx 文件，分析每个组件的：
 * - 定义位置
 * - 被哪些文件引用
 * - 引用了哪些文件
 *
 * 生成 Markdown 报告，标记异常模式。
 *
 * 运行方式: npx tsx scripts/audit/component-deps.ts
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC_ROOT = path.resolve(__dirname, '../../src');
const OUTPUT = path.resolve(__dirname, '../../component-deps-report.md');
const DOMAINS = ['chat', 'diagnosis', 'profile', 'reference', 'modals', 'shared', 'common', 'dev'] as const;
type Domain = (typeof DOMAINS)[number];

// ─── 工具函数 ───────────────────────────────────────────────────────

function walkDir(dir: string, ext: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results;
}

/** 从 TSX 文件中提取所有 import 路径（含相对路径和 @/ 别名） */
function extractImports(filePath: string): string[] {
  const code = fs.readFileSync(filePath, 'utf-8');
  const re = /import\s+(?:(?:[\s\S]*?from\s+)?['"]([^'"]+)['"])/g;
  const imports: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const raw = m[1];
    // 只保留相对路径和 @/ 别名
    if (raw.startsWith('.') || raw.startsWith('@/')) {
      imports.push(raw);
    }
  }
  return imports;
}

/** 将相对 import 路径解析为绝对文件路径 */
function resolveImport(fromFile: string, importPath: string): string | null {
  if (importPath.startsWith('@/')) {
    return path.resolve(SRC_ROOT, importPath.slice(2));
  }
  const dir = path.dirname(fromFile);
  const resolved = path.resolve(dir, importPath);
  // 尝试 .tsx / .ts / index.tsx / index.ts
  for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
    const candidate = resolved + ext;
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** 判断文件属于哪个领域 */
function getDomain(filePath: string): Domain | 'pages' | 'store' | 'services' | 'hooks' | 'db' | 'types' | 'utils' | 'unknown' {
  const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, '/');
  if (rel.startsWith('app/')) return 'pages';
  for (const d of DOMAINS) {
    if (rel.startsWith(`components/${d}/`)) return d;
  }
  if (rel.startsWith('store/')) return 'store';
  if (rel.startsWith('services/')) return 'services';
  if (rel.startsWith('hooks/')) return 'hooks';
  if (rel.startsWith('db/')) return 'db';
  if (rel.startsWith('types/')) return 'types';
  if (rel.startsWith('utils/')) return 'utils';
  return 'unknown';
}

/** 判断是否为组件文件（src/components/ 下 .tsx 非 index 文件） */
function isComponentFile(filePath: string): boolean {
  const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, '/');
  return rel.startsWith('components/') && filePath.endsWith('.tsx') && !path.basename(filePath, '.tsx').startsWith('index');
}

// ─── 主流程 ─────────────────────────────────────────────────────────

function main() {
  const allTsxFiles = walkDir(SRC_ROOT, '.tsx');
  const componentFiles = allTsxFiles.filter(isComponentFile);
  const allSourceFiles = [...allTsxFiles, ...walkDir(SRC_ROOT, '.ts')];

  // 建立 "文件 → 被引用者列表" 映射（反向索引）
  const referencedBy = new Map<string, string[]>(); // fileAbsPath → [referrer paths]
  const importsOf = new Map<string, string[]>();    // fileAbsPath → [imported file paths]

  for (const file of allSourceFiles) {
    const rawImports = extractImports(file);
    const resolved: string[] = [];
    for (const imp of rawImports) {
      const target = resolveImport(file, imp);
      if (target) {
        resolved.push(target);
        if (!referencedBy.has(target)) referencedBy.set(target, []);
        referencedBy.get(target)!.push(file);
      }
    }
    importsOf.set(file, resolved);
  }

  // ── 异常检测 ────────────────────────────────────────────────────

  const crossDomainRefs: Array<{ component: string; domain: string; referrer: string; referrerDomain: string }> = [];
  const devOnlyComponents: string[] = [];
  const unusedComponents: string[] = [];
  const modalBadRefs: Array<{ modal: string; referrer: string; referrerDomain: string }> = [];

  for (const compFile of componentFiles) {
    const compDomain = getDomain(compFile);
    const refs = referencedBy.get(compFile) || [];

    if (refs.length === 0) {
      unusedComponents.push(compFile);
      continue;
    }

    // 检查是否只在 dev 页面被引用
    const nonDevRefs = refs.filter((r) => getDomain(r) !== 'pages');
    const devPageRefs = refs.filter((r) => {
      const d = getDomain(r);
      return d === 'dev' || (d === 'pages' && r.includes('apps.tsx'));
    });
    if (refs.length > 0 && nonDevRefs.length === 0 && devPageRefs.length > 0) {
      devOnlyComponents.push(compFile);
    }

    // 检查跨领域引用
    for (const ref of refs) {
      const refDomain = getDomain(ref);
      if (refDomain === 'pages') continue; // pages 可以引用任何
      if (refDomain === 'dev') continue;    // dev 工具页面不限制
      if (compDomain !== 'unknown' && refDomain !== 'unknown' && compDomain !== refDomain && compDomain !== 'shared' && compDomain !== 'common') {
        crossDomainRefs.push({
          component: compFile,
          domain: compDomain,
          referrer: ref,
          referrerDomain: refDomain,
        });
      }
    }

    // Modal 被非页面级组件引用
    if (compDomain === 'modals') {
      const badRef = refs.find((r) => {
        const d = getDomain(r);
        return d !== 'pages' && d !== 'dev';
      });
      if (badRef) {
        modalBadRefs.push({
          modal: compFile,
          referrer: badRef,
          referrerDomain: getDomain(badRef),
        });
      }
    }
  }

  // ── 生成报告 ────────────────────────────────────────────────────

  const toRel = (f: string) => path.relative(path.dirname(OUTPUT), f).replace(/\\/g, '/');

  const lines: string[] = [
    '# 组件依赖矩阵报告',
    '',
    `> 自动生成于 ${new Date().toISOString().split('T')[0]}，扫描 ${componentFiles.length} 个组件文件`,
    '',
  ];

  // 跨领域引用
  if (crossDomainRefs.length > 0) {
    lines.push('## 跨领域引用（需要关注）', '');
    for (const cd of crossDomainRefs) {
      lines.push(`- \`${toRel(cd.component)}\` (**${cd.domain}**) 被 \`${toRel(cd.referrer)}\` (**${cd.referrerDomain}**) 引用`);
    }
    lines.push('');
  } else {
    lines.push('## 跨领域引用', '', '未发现跨领域引用。', '');
  }

  // Modal 错误引用
  if (modalBadRefs.length > 0) {
    lines.push('## Modal 被非页面级组件引用', '');
    for (const m of modalBadRefs) {
      lines.push(`- \`${toRel(m.modal)}\` 被 \`${toRel(m.referrer)}\` (${m.referrerDomain}) 引用 — 应仅由页面引用`);
    }
    lines.push('');
  }

  // 仅在 Dev 页面中使用的组件
  if (devOnlyComponents.length > 0) {
    lines.push('## 仅在 Dev 页面中使用的组件', '');
    for (const c of devOnlyComponents) {
      lines.push(`- \`${toRel(c)}\``);
    }
    lines.push('');
  }

  // 未使用的组件
  if (unusedComponents.length > 0) {
    lines.push('## 未被引用的组件（死代码）', '');
    for (const c of unusedComponents) {
      lines.push(`- \`${toRel(c)}\``);
    }
    lines.push('');
  }

  // 组件摘要
  lines.push('## 组件清单', '');
  lines.push('| 组件文件 | 领域 | 被引用次数 | 引用者 |');
  lines.push('|----------|------|-----------|--------|');
  for (const compFile of componentFiles.sort()) {
    const domain = getDomain(compFile);
    const refs = referencedBy.get(compFile) || [];
    const refList = refs.map((r) => toRel(r)).join(', ') || '—';
    lines.push(`| \`${toRel(compFile)}\` | ${domain} | ${refs.length} | ${refList} |`);
  }

  fs.writeFileSync(OUTPUT, lines.join('\n'), 'utf-8');
  console.log(`依赖矩阵报告已生成: ${OUTPUT}`);
  console.log(`  组件总数: ${componentFiles.length}`);
  console.log(`  跨领域引用: ${crossDomainRefs.length}`);
  console.log(`  Modal 错误引用: ${modalBadRefs.length}`);
  console.log(`  未使用组件: ${unusedComponents.length}`);
}

main();

import * as fs from "fs";
import * as path from "path";
import { Rule, RuleDetail } from "../types.js";

const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";
const SRC_DIR = path.join(PROJECT_ROOT, "src");

/**
 * Collect all .ts/.tsx files under src/ recursively.
 */
function collectSrcFiles(): string[] {
  const files: string[] = [];
  function walk(dir: string) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        files.push(full);
      }
    }
  }
  walk(SRC_DIR);
  return files;
}

/**
 * Extract local import paths from file content.
 * Returns resolved absolute paths of local imports (relative imports starting with . or @/).
 */
function extractLocalImports(filePath: string): string[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const regex = /import\s+(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  const imports: string[] = [];
  let match;
  while ((match = regex.exec(content)) !== null) {
    const importPath = match[1];
    // Only local imports: relative paths or @/ alias
    if (importPath.startsWith(".") || importPath.startsWith("@/")) {
      let resolved: string;
      if (importPath.startsWith("@/")) {
        resolved = path.resolve(SRC_DIR, importPath.slice(2));
      } else {
        resolved = path.resolve(path.dirname(filePath), importPath);
      }
      // Resolve extensions: .ts, .tsx, /index.ts, /index.tsx
      imports.push(resolveTsFile(resolved));
    }
  }
  return imports;
}

function resolveTsFile(p: string): string {
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const attempt = p + ext;
    if (fs.existsSync(attempt)) return attempt;
  }
  // Not found — return as-is for graph purposes
  return p;
}

// ==================== ARCH-01: Layered Dependencies ====================

interface LayerRule {
  layer: RegExp;          // Regex matching the layer directory
  allowed: RegExp[];      // Allowed import destination patterns
}

const LAYER_RULES: LayerRule[] = [
  {
    layer: /[\\/]components[\\/]/,
    allowed: [/[\\/]components[\\/]/, /[\\/]hooks[\\/]/, /[\\/]utils[\\/]/, /[\\/]types[\\/]/, /[\\/]config[\\/]/, /[\\/]assets[\\/]/],
  },
  {
    layer: /[\\/]hooks[\\/]/,
    allowed: [/[\\/]services[\\/]/, /[\\/]store[\\/]/, /[\\/]db[\\/]dao[\\/]/, /[\\/]utils[\\/]/, /[\\/]types[\\/]/],
  },
  {
    layer: /[\\/]services[\\/]/,
    allowed: [/[\\/]services[\\/]/, /[\\/]db[\\/]dao[\\/]/, /[\\/]utils[\\/]/, /[\\/]types[\\/]/, /[\\/]config[\\/]/],
  },
  {
    layer: /[\\/]db[\\/]dao[\\/]/,
    allowed: [/[\\/]db[\\/]/, /[\\/]utils[\\/]/, /[\\/]types[\\/]/],
  },
  {
    layer: /[\\/]store[\\/]/,
    allowed: [/[\\/]services[\\/]/, /[\\/]db[\\/]dao[\\/]/, /[\\/]utils[\\/]/, /[\\/]types[\\/]/],
  },
  {
    layer: /[\\/]utils[\\/]/,
    allowed: [/^$/],   // No business layer imports allowed
  },
];

function getLayer(filePath: string): string | null {
  const rel = path.relative(SRC_DIR, filePath);
  if (rel.startsWith("components")) return "components";
  if (rel.startsWith("hooks")) return "hooks";
  if (rel.startsWith("services")) return "services";
  if (rel.startsWith("db\\dao") || rel.startsWith("db/dao")) return "db/dao";
  if (rel.startsWith("store")) return "store";
  if (rel.startsWith("utils")) return "utils";
  if (rel.startsWith("types")) return "types";
  if (rel.startsWith("config")) return "config";
  if (rel.startsWith("assets")) return "assets";
  return null;
}

export const archRules: Rule[] = [
  // ARCH-01
  {
    id: "ARCH-01",
    name: "分层依赖检查",
    dimension: "架构",
    severity: "error",
    description: "检查各层 import 是否违反分层依赖规则",
    check() {
      const details: RuleDetail[] = [];
      const files = collectSrcFiles();

      for (const filePath of files) {
        const fromLayer = getLayer(filePath);
        if (!fromLayer) continue;

        const layerRule = LAYER_RULES.find(lr => lr.layer.test(filePath));
        if (!layerRule) continue;

        const imports = extractLocalImports(filePath);
        for (const imp of imports) {
          const toLayer = getLayer(imp);
          if (!toLayer) continue;
          if (fromLayer === toLayer) continue; // same-layer allowed

          const allowed = layerRule.allowed.some(r => r.test(imp));
          if (!allowed) {
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              message: `从 [${fromLayer}] 层违规引用 [${toLayer}] 层：${path.relative(PROJECT_ROOT, imp)}`,
              severity: "error",
            });
          }
        }
      }

      return {
        ruleId: "ARCH-01",
        name: "分层依赖检查",
        dimension: "架构",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `发现 ${details.length} 处违反分层依赖的引用`,
        details: details.slice(0, 30),
      };
    },
  },

  // ARCH-02: Circular Dependencies
  {
    id: "ARCH-02",
    name: "循环依赖检测",
    dimension: "架构",
    severity: "error",
    description: "构建 import 有向图，DFS 检测所有环",
    check() {
      const files = collectSrcFiles();
      const graph = new Map<string, string[]>();

      for (const f of files) {
        const imports = extractLocalImports(f);
        graph.set(f, imports.filter(imp => files.includes(imp)));
      }

      const WHITE = 0, GRAY = 1, BLACK = 2;
      const color = new Map<string, number>();
      const cycles: string[][] = [];

      function dfs(u: string, stack: string[]) {
        color.set(u, GRAY);
        stack.push(u);
        const neighbors = graph.get(u) || [];
        for (const v of neighbors) {
          const c = color.get(v) || WHITE;
          if (c === GRAY) {
            const idx = stack.indexOf(v);
            if (idx >= 0) {
              cycles.push(stack.slice(idx).concat(v));
            }
          } else if (c === WHITE) {
            dfs(v, stack);
          }
        }
        stack.pop();
        color.set(u, BLACK);
      }

      for (const f of files) {
        if (!color.has(f)) {
          dfs(f, []);
        }
      }

      const details: RuleDetail[] = cycles.map(c => ({
        file: path.relative(PROJECT_ROOT, c[0]),
        message: `循环依赖: ${c.map(p => path.relative(SRC_DIR, p)).join(" → ")}`,
        severity: "error",
      }));

      return {
        ruleId: "ARCH-02",
        name: "循环依赖检测",
        dimension: "架构",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `发现 ${details.length} 个循环依赖`,
        details,
      };
    },
  },

  // ARCH-03: Unreferenced Files
  {
    id: "ARCH-03",
    name: "未引用文件",
    dimension: "架构",
    severity: "warn",
    description: "找出 src/ 下未被任何文件 import 的 .ts/.tsx 文件",
    check() {
      const files = collectSrcFiles();
      const imported = new Set<string>();

      for (const f of files) {
        const imps = extractLocalImports(f);
        for (const imp of imps) {
          imported.add(path.normalize(imp));
        }
      }

      // Entry points that are valid even if not imported
      const entryDirs = [path.join(SRC_DIR, "app"), path.join(SRC_DIR, "assets", "skills")];
      const skillsDir = path.join(SRC_DIR, "assets", "skills");

      const unreferenced = files.filter(f => {
        const norm = path.normalize(f);
        if (imported.has(norm)) return false;
        // Entry files in app/ are valid
        if (norm.startsWith(path.join(SRC_DIR, "app"))) return false;
        // Skill files are loaded dynamically
        if (norm.startsWith(skillsDir)) return false;
        // db/index.ts, db/schema.ts are infrastructure
        const rel = path.relative(SRC_DIR, f);
        if (rel === "db\\index.ts" || rel === "db\\schema.ts" || rel === "db\\validation.ts" || rel === "db\\migrations.ts") return false;
        return true;
      });

      const details: RuleDetail[] = unreferenced.map(f => ({
        file: path.relative(PROJECT_ROOT, f),
        message: "该文件未被任何其他源文件 import",
        severity: "warn",
      }));

      return {
        ruleId: "ARCH-03",
        name: "未引用文件",
        dimension: "架构",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `发现 ${details.length} 个未被引用的文件`,
        details,
      };
    },
  },

  // ARCH-04: Skill Completeness
  {
    id: "ARCH-04",
    name: "Skill 完整性",
    dimension: "架构",
    severity: "warn",
    description: "检查 skill-dispatcher.ts 是否引用了 src/assets/skills/ 下的所有 skill 模块",
    check() {
      const skillsDir = path.join(SRC_DIR, "assets", "skills");
      const dispatcherPath = path.join(SRC_DIR, "services", "skill-dispatcher.ts");

      const details: RuleDetail[] = [];

      if (!fs.existsSync(skillsDir)) {
        return {
          ruleId: "ARCH-04",
          name: "Skill 完整性",
          dimension: "架构",
          severity: "warn",
          passed: false,
          score: 5,
          message: "skills 目录不存在",
          details: [],
        };
      }

      const skillFiles = fs.readdirSync(skillsDir)
        .filter(f => f.endsWith(".ts"))
        .map(f => f.replace(/\.ts$/, ""));

      if (!fs.existsSync(dispatcherPath)) {
        return {
          ruleId: "ARCH-04",
          name: "Skill 完整性",
          dimension: "架构",
          severity: "warn",
          passed: false,
          score: skillFiles.length * 5,
          message: `skill-dispatcher.ts 不存在，${skillFiles.length} 个 skill 未被引用`,
          details: skillFiles.map(s => ({
            file: path.relative(PROJECT_ROOT, path.join(skillsDir, s + ".ts")),
            message: `Skill "${s}" 未被 skill-dispatcher.ts 引用（文件不存在）`,
            severity: "warn",
          })),
        };
      }

      const dispatcherContent = fs.readFileSync(dispatcherPath, "utf-8");
      const unreferencedSkills: string[] = [];

      for (const skill of skillFiles) {
        // Check if skill is imported or required in any way (import, require, dynamic import, path reference)
        if (!dispatcherContent.includes(skill)) {
          unreferencedSkills.push(skill);
        }
      }

      const skillDetails: RuleDetail[] = unreferencedSkills.map(s => ({
        file: path.relative(PROJECT_ROOT, path.join(skillsDir, s + ".ts")),
        message: `Skill "${s}" 未被 skill-dispatcher.ts 引用`,
        severity: "warn",
      }));

      return {
        ruleId: "ARCH-04",
        name: "Skill 完整性",
        dimension: "架构",
        severity: "warn",
        passed: unreferencedSkills.length === 0,
        score: unreferencedSkills.length * 5,
        message: `${skillFiles.length} 个 skill 中，${unreferencedSkills.length} 个未被引用`,
        details: skillDetails,
      };
    },
  },

  // ARCH-05: DAO Usage Compliance
  {
    id: "ARCH-05",
    name: "DAO 使用规范",
    dimension: "架构",
    severity: "error",
    description: "非 db/dao/ 层文件不应直接 import expo-sqlite 或 SQL 相关模块",
    check() {
      const files = collectSrcFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const rel = path.relative(SRC_DIR, filePath);
        if (rel.startsWith("db\\dao") || rel.startsWith("db/dao")) continue;
        if (rel.startsWith("db\\") || rel.startsWith("db/")) continue;

        const content = fs.readFileSync(filePath, "utf-8");
        const regex = /import\s+(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]*(?:expo-sqlite|sqlite)['"](?:[^'"]*))/gi;
        // Simpler: just grep the whole file
        if (/expo-sqlite/.test(content) || /from\s+['"]expo-sqlite/.test(content)) {
          details.push({
            file: path.relative(PROJECT_ROOT, filePath),
            message: `非 DAO 层文件直接引用 expo-sqlite`,
            severity: "error",
          });
        }
      }

      return {
        ruleId: "ARCH-05",
        name: "DAO 使用规范",
        dimension: "架构",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `发现 ${details.length} 处非 DAO 层直接引用 expo-sqlite`,
        details,
      };
    },
  },

  // ARCH-06: Store Usage Scope (services should not import store)
  {
    id: "ARCH-06",
    name: "Store 使用范围",
    dimension: "架构",
    severity: "error",
    description: "检查 services/ 层是否直接 import 了 store/ 模块",
    check() {
      const files = collectSrcFiles();
      const details: RuleDetail[] = [];
      const servicesDir = path.join(SRC_DIR, "services");

      for (const filePath of files) {
        if (!filePath.startsWith(servicesDir)) continue;

        const imports = extractLocalImports(filePath);
        for (const imp of imports) {
          if (/[\\/]store[\\/]/.test(imp)) {
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              message: `services/ 层不应直接引用 store/ 层：${path.relative(PROJECT_ROOT, imp)}`,
              severity: "error",
            });
          }
        }
      }

      return {
        ruleId: "ARCH-06",
        name: "Store 使用范围",
        dimension: "架构",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `发现 ${details.length} 处 services/ 层引用 store/ 层`,
        details,
      };
    },
  },

  // ARCH-07: File Line Count
  {
    id: "ARCH-07",
    name: "文件行数检查",
    dimension: "架构",
    severity: "warn",
    description: "标记超过 300 行的 .ts/.tsx 文件",
    check() {
      const files = collectSrcFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const lines = fs.readFileSync(filePath, "utf-8").split("\n").length;
        if (lines > 300) {
          details.push({
            file: path.relative(PROJECT_ROOT, filePath),
            line: lines,
            message: `文件 ${lines} 行（超过 300 行阈值）`,
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "ARCH-07",
        name: "文件行数检查",
        dimension: "架构",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `发现 ${details.length} 个超过 300 行的文件`,
        details,
      };
    },
  },
];

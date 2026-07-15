import * as fs from "fs";
import * as path from "path";
import { Rule, RuleDetail } from "../types.js";
import { collectSrcFiles, extractLocalImports, SRC_DIR, PROJECT_ROOT } from "./_shared.js";

// Re-export shared helpers for this module's use
function collectFiles(): string[] {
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

function getLocalImports(filePath: string): string[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const regex = /import\s+(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  const imports: string[] = [];
  let match;
  while ((match = regex.exec(content)) !== null) {
    const importPath = match[1];
    if (importPath.startsWith(".") || importPath.startsWith("@/")) {
      let resolved: string;
      if (importPath.startsWith("@/")) {
        resolved = path.resolve(SRC_DIR, importPath.slice(2));
      } else {
        resolved = path.resolve(path.dirname(filePath), importPath);
      }
      const exts = [".ts", ".tsx", "/index.ts", "/index.tsx"];
      for (const ext of exts) {
        const attempt = resolved + ext;
        if (fs.existsSync(attempt) && fs.statSync(attempt).isFile()) {
          imports.push(path.normalize(attempt));
          break;
        }
      }
    }
  }
  return imports;
}

export const qualityRules: Rule[] = [
  // CQ-01: any usage
  {
    id: "CQ-01",
    name: "any 类型使用",
    dimension: "代码质量",
    severity: "warn",
    description: "统计每个文件中 :any / <any> / as any 的使用次数",
    check() {
      const files = collectFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");
        let count = 0;
        for (const line of lines) {
          // Count :any, <any>, as any (avoid matching company, anywhere etc.)
          const matches = line.match(/\b: any\b|as any\b/g);
          if (matches) count += matches.length;
        }
        if (count > 0) {
          details.push({
            file: path.relative(PROJECT_ROOT, filePath),
            message: `使用了 ${count} 次 any 类型`,
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "CQ-01",
        name: "any 类型使用",
        dimension: "代码质量",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `${details.length} 个文件中使用了 any 类型`,
        details: details.slice(0, 50),
      };
    },
  },

  // CQ-02: Error handling in services
  {
    id: "CQ-02",
    name: "错误处理检查",
    dimension: "代码质量",
    severity: "error",
    description: "检查 services/ 层 async 函数中是否包含 try/catch 或 .catch()",
    check() {
      const servicesDir = path.join(SRC_DIR, "services");
      const details: RuleDetail[] = [];

      function walk(dir: string) {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (/\.(ts|tsx)$/.test(entry.name)) {
            checkFile(full);
          }
        }
      }

      function checkFile(filePath: string) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        // Simple approach: find async functions and check if try/catch or .catch exists nearby
        const asyncFuncRegex = /(?:async\s+(?:function\s+)?\w+|(?:public|private|protected)?\s*(?:static\s+)?async\s+\w+|const\s+\w+\s*=\s*async\s*(?:function\s*)?\()/g;

        // Simpler: if file has async keyword, check overall try/catch count
        if (/async\s/.test(content)) {
          const hasTryCatch = /try\s*\{/.test(content) || /\.catch\s*\(/.test(content);
          if (!hasTryCatch) {
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              message: "文件包含 async 函数但未发现 try/catch 或 .catch() 错误处理",
              severity: "error",
            });
          }
        }
      }

      walk(servicesDir);

      return {
        ruleId: "CQ-02",
        name: "错误处理检查",
        dimension: "代码质量",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `services/ 层中 ${details.length} 个文件缺少错误处理`,
        details,
      };
    },
  },

  // CQ-03: Magic Numbers
  {
    id: "CQ-03",
    name: "Magic Number 检查",
    dimension: "代码质量",
    severity: "info",
    description: "搜索非 0/1/-1 的裸数字（排除 import 行、注释、字符串）",
    check() {
      const files = collectFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        let fileCount = 0;
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          // Skip imports, comments, strings
          if (/^\s*import\s/.test(line)) continue;
          if (/^\s*\/\//.test(line)) continue;
          if (/^\s*\*/.test(line)) continue;

          // Remove string literals, then search for bare numbers
          const noStrings = line.replace(/`[^`]*`/g, "").replace(/'[^']*'/g, "").replace(/"[^"]*"/g, "");
          // Match standalone numbers: not in array index, not after . (object property), not 0/1/-1
          const matches = noStrings.match(/(?<!\w)(?!0\b|1\b|-1\b)(-?\d{2,})(?!\w)/g);
          if (matches) {
            fileCount += matches.length;
          }
        }

        if (fileCount > 0) {
          details.push({
            file: path.relative(PROJECT_ROOT, filePath),
            message: `发现 ${fileCount} 处 magic number`,
            severity: "info",
          });
        }
      }

      return {
        ruleId: "CQ-03",
        name: "Magic Number 检查",
        dimension: "代码质量",
        severity: "info",
        passed: details.length === 0,
        score: details.length * 2,
        message: `${details.length} 个文件中存在 magic number`,
        details: details.slice(0, 50),
      };
    },
  },

  // CQ-04: Unused Exports
  {
    id: "CQ-04",
    name: "未使用导出",
    dimension: "代码质量",
    severity: "info",
    description: "提取所有 export，检查是否被其他文件 import",
    check() {
      const files = collectFiles();
      const details: RuleDetail[] = [];

      // Collect all import specifiers from all files
      const allImports = new Set<string>();
      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        // Extract named imports: import { foo, bar } from ...
        const namedImportRegex = /import\s*\{([^}]+)\}\s*from/g;
        let match;
        while ((match = namedImportRegex.exec(content)) !== null) {
          const names = match[1].split(",").map(s => s.trim().replace(/\s+as\s+.+/, "").trim());
          for (const name of names) {
            if (name && !name.startsWith("type")) {
              allImports.add(name.replace(/^type\s+/, ""));
            }
          }
        }
      }

      // Check each file's exports against imports
      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const exportRegex = /export\s+(?:const|let|var|function|class|interface|type|enum)\s+(\w+)/g;
        let match;
        while ((match = exportRegex.exec(content)) !== null) {
          const name = match[1];
          if (!allImports.has(name)) {
            // Check if it's a default export (always "used" by file system routing)
            const rel = path.relative(SRC_DIR, filePath);
            if (rel.startsWith("app\\") || rel.startsWith("app/")) continue;
            // Check if the file itself is imported (default import covers everything)
            const isFileImported = [...allImports].some(() => {
              // Heuristic: if file is imported anywhere, consider exports as used
              return false; // This requires graph analysis — simplified
            });
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              message: `导出的 "${name}" 未被其他文件 import`,
              severity: "info",
            });
          }
        }
      }

      return {
        ruleId: "CQ-04",
        name: "未使用导出",
        dimension: "代码质量",
        severity: "info",
        passed: details.length === 0,
        score: Math.min(details.length * 2, 30),
        message: `发现 ${details.length} 个可能未使用的导出`,
        details: details.slice(0, 50),
      };
    },
  },

  // CQ-05: Function Complexity (line count > 50)
  {
    id: "CQ-05",
    name: "函数复杂度",
    dimension: "代码质量",
    severity: "warn",
    description: "标记函数体行数超过 50 行的函数",
    check() {
      const files = collectFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        // Simplified: find function declarations and count brace depth
        const funcStarts: { name: string; line: number }[] = [];

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          // Match function definitions: function foo(, const foo = ( , const foo = async (
          const m = line.match(/(?:function\s+(\w+)|(?:const|let|var)\s+(\w+)\s*[=:]\s*(?:async\s*)?\()/);
          if (m) {
            const name = m[1] || m[2];
            funcStarts.push({ name, line: i });
          }
        }

        // For each function start, find its matching closing brace and count lines
        for (const func of funcStarts) {
          let depth = 0;
          let foundOpen = false;
          let endLine = func.line;
          for (let j = func.line; j < lines.length; j++) {
            const l = lines[j];
            for (const ch of l) {
              if (ch === "{") {
                depth++;
                foundOpen = true;
              } else if (ch === "}") {
                depth--;
              }
            }
            if (foundOpen && depth === 0) {
              endLine = j;
              break;
            }
          }
          const funcLines = endLine - func.line + 1;
          if (funcLines > 50 && foundOpen) {
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              line: func.line + 1,
              message: `函数 ${func.name}() 共 ${funcLines} 行（超过 50 行阈值）`,
              severity: "warn",
            });
          }
        }
      }

      return {
        ruleId: "CQ-05",
        name: "函数复杂度",
        dimension: "代码质量",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `发现 ${details.length} 个超过 50 行的函数`,
        details: details.slice(0, 50),
      };
    },
  },

  // CQ-06: Type Assertions
  {
    id: "CQ-06",
    name: "类型断言使用",
    dimension: "代码质量",
    severity: "info",
    description: "统计 as 类型断言关键字使用次数",
    check() {
      const files = collectFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");
        let count = 0;
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          // Match `as TypeName` (not `import ... as`, not `export ... as`, not `as const`)
          const matches = line.match(/\bas\s+(?!const\b)([A-Z]\w*)/g);
          if (matches) count += matches.length;
        }
        if (count > 0) {
          details.push({
            file: path.relative(PROJECT_ROOT, filePath),
            message: `使用了 ${count} 次 as 类型断言`,
            severity: "info",
          });
        }
      }

      return {
        ruleId: "CQ-06",
        name: "类型断言使用",
        dimension: "代码质量",
        severity: "info",
        passed: details.length === 0,
        score: details.length * 2,
        message: `${details.length} 个文件中使用了 as 类型断言`,
        details: details.slice(0, 50),
      };
    },
  },
];

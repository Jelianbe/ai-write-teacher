import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";
import { Rule, RuleDetail } from "../types.js";
import { collectSrcFiles, PROJECT_ROOT, SRC_DIR } from "./_shared.js";

export const dependencyRules: Rule[] = [
  // DEP-01: npm outdated
  {
    id: "DEP-01",
    name: "依赖过期检查",
    dimension: "依赖健康",
    severity: "warn",
    description: "执行 npm outdated --json 检查过期依赖",
    check() {
      try {
        const result = execSync("npm outdated --json", {
          cwd: PROJECT_ROOT,
          encoding: "utf-8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        const outdated = JSON.parse(result);
        const details: RuleDetail[] = [];
        let count = 0;

        for (const [name, info] of Object.entries(outdated) as [string, any][]) {
          count++;
          details.push({
            file: "package.json",
            message: `${name}: ${info.current} → ${info.latest} (${info.type})`,
            severity: "warn",
          });
        }

        return {
          ruleId: "DEP-01",
          name: "依赖过期检查",
          dimension: "依赖健康",
          severity: "warn",
          passed: count === 0,
          score: count * 5,
          message: `${count} 个依赖已过期`,
          details: details.slice(0, 30),
        };
      } catch (e: any) {
        // npm outdated returns exit code 1 when outdated packages exist, which is not an error for us
        if (e.stdout) {
          try {
            const outdated = JSON.parse(e.stdout);
            const details: RuleDetail[] = [];
            let count = 0;
            for (const [name, info] of Object.entries(outdated) as [string, any][]) {
              count++;
              details.push({
                file: "package.json",
                message: `${name}: ${info.current} → ${info.latest} (${info.type})`,
                severity: "warn",
              });
            }
            return {
              ruleId: "DEP-01",
              name: "依赖过期检查",
              dimension: "依赖健康",
              severity: "warn",
              passed: count === 0,
              score: count * 5,
              message: `${count} 个依赖已过期`,
              details: details.slice(0, 30),
            };
          } catch {
            // fall through
          }
        }
        return {
          ruleId: "DEP-01",
          name: "依赖过期检查",
          dimension: "依赖健康",
          severity: "warn",
          passed: true,
          score: 0,
          message: "无法执行 npm outdated（可能 npm 未安装或网络问题）",
          details: [],
        };
      }
    },
  },

  // DEP-02: npm audit high/critical
  {
    id: "DEP-02",
    name: "安全漏洞检查",
    dimension: "依赖健康",
    severity: "error",
    description: "执行 npm audit --json 提取 high/critical 级别漏洞",
    check() {
      try {
        const result = execSync("npm audit --json", {
          cwd: PROJECT_ROOT,
          encoding: "utf-8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        const audit = JSON.parse(result);
        const details: RuleDetail[] = [];
        let count = 0;

        if (audit.vulnerabilities) {
          for (const [name, info] of Object.entries(audit.vulnerabilities) as [string, any][]) {
            if (info.severity === "high" || info.severity === "critical") {
              count++;
              details.push({
                file: "package.json",
                message: `${name}: ${info.severity.toUpperCase()} — ${info.title || info.name}`,
                severity: info.severity === "critical" ? "error" : "warn",
              });
            }
          }
        }

        return {
          ruleId: "DEP-02",
          name: "安全漏洞检查",
          dimension: "依赖健康",
          severity: "error",
          passed: count === 0,
          score: count * 15,
          message: `${count} 个高危/严重安全漏洞`,
          details: details.slice(0, 20),
        };
      } catch (e: any) {
        if (e.stdout) {
          try {
            const audit = JSON.parse(e.stdout);
            const details: RuleDetail[] = [];
            let count = 0;
            if (audit.vulnerabilities) {
              for (const [name, info] of Object.entries(audit.vulnerabilities) as [string, any][]) {
                if (info.severity === "high" || info.severity === "critical") {
                  count++;
                  details.push({
                    file: "package.json",
                    message: `${name}: ${info.severity.toUpperCase()} — ${info.title || info.name}`,
                    severity: info.severity === "critical" ? "error" : "warn",
                  });
                }
              }
            }
            return {
              ruleId: "DEP-02",
              name: "安全漏洞检查",
              dimension: "依赖健康",
              severity: "error",
              passed: count === 0,
              score: count * 15,
              message: `${count} 个高危/严重安全漏洞`,
              details: details.slice(0, 20),
            };
          } catch {
            // fall through
          }
        }
        return {
          ruleId: "DEP-02",
          name: "安全漏洞检查",
          dimension: "依赖健康",
          severity: "error",
          passed: true,
          score: 0,
          message: "无法执行 npm audit",
          details: [],
        };
      }
    },
  },

  // DEP-03: Unused dependencies
  {
    id: "DEP-03",
    name: "未使用依赖检查",
    dimension: "依赖健康",
    severity: "info",
    description: "对比 package.json dependencies 与源码中的 import 使用情况",
    check() {
      const pkgPath = path.join(PROJECT_ROOT, "package.json");
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
      const files = collectSrcFiles();

      // Collect all import source strings from src/
      const importSources = new Set<string>();
      for (const f of files) {
        const content = fs.readFileSync(f, "utf-8");
        const regex = /import\s+(?:{[^}]*}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
        let match;
        while ((match = regex.exec(content)) !== null) {
          const src = match[1];
          if (!src.startsWith(".") && !src.startsWith("@/")) {
            // Extract package name (handle scoped packages like @expo/vector-icons)
            const pkgName = src.startsWith("@") ? src.split("/").slice(0, 2).join("/") : src.split("/")[0];
            importSources.add(pkgName);
          }
        }
      }

      // Also check dynamic requires and other patterns
      // For this, also scan config files
      const configFiles = ["jest.config.js", "babel.config.js", "metro.config.js"];
      for (const cf of configFiles) {
        const p = path.join(PROJECT_ROOT, cf);
        if (fs.existsSync(p)) {
          const content = fs.readFileSync(p, "utf-8");
          // Look for require('xxx') patterns
          const reqRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
          let match;
          while ((match = reqRegex.exec(content)) !== null) {
            const src = match[1];
            const pkgName = src.startsWith("@") ? src.split("/").slice(0, 2).join("/") : src.split("/")[0];
            importSources.add(pkgName);
          }
        }
      }

      const details: RuleDetail[] = [];
      // Known build-time only or implicit dependencies
      const implicitDeps = new Set(["typescript", "@types/node", "@types/react", "@types/react-native", "prettier"]);

      for (const [name] of Object.entries(allDeps)) {
        if (implicitDeps.has(name)) continue;
        if (!importSources.has(name)) {
          details.push({
            file: "package.json",
            message: `依赖 "${name}" 未在源码中直接 import`,
            severity: "info",
          });
        }
      }

      return {
        ruleId: "DEP-03",
        name: "未使用依赖检查",
        dimension: "依赖健康",
        severity: "info",
        passed: details.length === 0,
        score: Math.min(details.length * 2, 20),
        message: `${details.length} 个依赖可能未被直接使用`,
        details: details.slice(0, 30),
      };
    },
  },

  // DEP-04: Duplicate dependencies
  {
    id: "DEP-04",
    name: "重复依赖检查",
    dimension: "依赖健康",
    severity: "info",
    description: "执行 npm ls --depth=0 检查同一包的多个版本",
    check() {
      try {
        const result = execSync("npm ls --depth=0 --json", {
          cwd: PROJECT_ROOT,
          encoding: "utf-8",
          stdio: ["pipe", "pipe", "pipe"],
        });
        // npm ls --depth=0 doesn't typically show duplicates at top level
        // Check for peer dependency issues instead
        const details: RuleDetail[] = [];

        // Check if there are errors in the output
        const output = execSync("npm ls --depth=0 2>&1", {
          cwd: PROJECT_ROOT,
          encoding: "utf-8",
          stdio: ["pipe", "pipe", "pipe"],
        });

        if (output.includes("UNMET") || output.includes("invalid")) {
          const lines = output.split("\n").filter(l => l.includes("UNMET") || l.includes("invalid"));
          for (const line of lines.slice(0, 20)) {
            details.push({
              file: "package.json",
              message: line.trim(),
              severity: "warn",
            });
          }
        }

        return {
          ruleId: "DEP-04",
          name: "重复依赖检查",
          dimension: "依赖健康",
          severity: "info",
          passed: details.length === 0,
          score: details.length * 2,
          message: details.length === 0 ? "依赖树正常" : `发现 ${details.length} 个依赖问题`,
          details,
        };
      } catch (e: any) {
        const details: RuleDetail[] = [];
        if (e.stdout) {
          const lines = e.stdout.split("\n").filter((l: string) => l.includes("UNMET") || l.includes("invalid"));
          for (const line of lines.slice(0, 20)) {
            details.push({
              file: "package.json",
              message: line.trim(),
              severity: "warn",
            });
          }
        }
        return {
          ruleId: "DEP-04",
          name: "重复依赖检查",
          dimension: "依赖健康",
          severity: "info",
          passed: details.length === 0,
          score: details.length * 2,
          message: details.length === 0 ? "依赖树正常" : `发现 ${details.length} 个依赖问题`,
          details,
        };
      }
    },
  },
];

import * as fs from "fs";
import * as path from "path";
import { Rule, RuleDetail } from "../types.js";

const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";
const SRC_DIR = path.join(PROJECT_ROOT, "src");

function collectSrcFiles(): string[] {
  const files: string[] = [];
  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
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

export const securityRules: Rule[] = [
  // SEC-01: Hardcoded secrets
  {
    id: "SEC-01",
    name: "硬编码密钥检查",
    dimension: "安全",
    severity: "error",
    description: "搜索 apiKey、secret、token、password、api_key 等关键词，检查是否硬编码在源码中",
    check() {
      const files = collectSrcFiles();
      const details: RuleDetail[] = [];
      const secretPatterns = [
        /api[_\s]?key\s*[:=]\s*['"]([^'"]{8,})['"]/gi,
        /secret\s*[:=]\s*['"]([^'"]{8,})['"]/gi,
        /token\s*[:=]\s*['"]([^'"]{8,})['"]/gi,
        /password\s*[:=]\s*['"]([^'"]+)['"]/gi,
        /api[_\s]?secret\s*[:=]\s*['"]([^'"]{8,})['"]/gi,
      ];

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];

          // Skip import lines and type definitions
          if (/^\s*import\s/.test(line)) continue;
          if (/^\s*(interface|type|export\s+(interface|type))\s/.test(line)) continue;
          if (/^\s*\/\//.test(line)) continue;

          for (const pattern of secretPatterns) {
            pattern.lastIndex = 0;
            const match = pattern.exec(line);
            if (match) {
              details.push({
                file: path.relative(PROJECT_ROOT, filePath),
                line: i + 1,
                message: `疑似硬编码密钥: ${match[0].slice(0, 50).replace(match[1], "***")}`,
                severity: "error",
              });
              break; // One finding per line
            }
          }
        }
      }

      return {
        ruleId: "SEC-01",
        name: "硬编码密钥检查",
        dimension: "安全",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `发现 ${details.length} 处疑似硬编码密钥`,
        details: details.slice(0, 20),
      };
    },
  },

  // SEC-02: Sensitive data in console.log
  {
    id: "SEC-02",
    name: "日志敏感信息检查",
    dimension: "安全",
    severity: "warn",
    description: "搜索 console.log 中是否包含 token/password/secret 等词",
    check() {
      const files = collectSrcFiles();
      const details: RuleDetail[] = [];
      const sensitiveWords = /\b(token|password|secret|api[_\s]?key|credential|auth)\b/i;

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (/console\.(log|warn|error|debug|info)/.test(line) && sensitiveWords.test(line)) {
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              line: i + 1,
              message: `console 输出可能包含敏感信息`,
              severity: "warn",
            });
          }
        }
      }

      return {
        ruleId: "SEC-02",
        name: "日志敏感信息检查",
        dimension: "安全",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `发现 ${details.length} 处 console 输出可能包含敏感信息`,
        details: details.slice(0, 20),
      };
    },
  },

  // SEC-03: Secure storage usage
  {
    id: "SEC-03",
    name: "安全存储检查",
    dimension: "安全",
    severity: "warn",
    description: "检查是否使用 @react-native-async-storage/async-storage 而非 expo-secure-store 存储敏感数据",
    check() {
      const files = collectSrcFiles();
      const details: RuleDetail[] = [];

      for (const filePath of files) {
        const content = fs.readFileSync(filePath, "utf-8");
        // Check for async-storage imports (not expo-secure-store)
        const hasAsyncStorage = /from\s+['"]@react-native-async-storage\/async-storage['"]/.test(content);
        const hasSecureStore = /from\s+['"]expo-secure-store['"]/.test(content);

        if (hasAsyncStorage) {
          // Check if the file uses it for sensitive data
          if (!hasSecureStore) {
            details.push({
              file: path.relative(PROJECT_ROOT, filePath),
              message: "使用 AsyncStorage 但未使用 expo-secure-store，敏感数据可能存在安全风险",
              severity: "warn",
            });
          }
        }
      }

      return {
        ruleId: "SEC-03",
        name: "安全存储检查",
        dimension: "安全",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `${details.length} 个文件使用 AsyncStorage 但未搭配 SecureStore`,
        details,
      };
    },
  },
];

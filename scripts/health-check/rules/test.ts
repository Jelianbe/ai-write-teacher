import * as fs from "fs";
import * as path from "path";
import { Rule, RuleDetail } from "../types.js";

const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";
const SRC_DIR = path.join(PROJECT_ROOT, "src");

export const testRules: Rule[] = [
  // TEST-01: Service test files
  {
    id: "TEST-01",
    name: "Service 测试覆盖",
    dimension: "测试覆盖",
    severity: "warn",
    description: "检查每个 service 文件是否有对应的 .test.ts 文件",
    check() {
      const servicesDir = path.join(SRC_DIR, "services");
      const details: RuleDetail[] = [];
      if (!fs.existsSync(servicesDir)) {
        return { ruleId: "TEST-01", name: "Service 测试覆盖", dimension: "测试覆盖", severity: "warn", passed: false, score: 5, message: "services/ 目录不存在", details: [] };
      }

      const files = fs.readdirSync(servicesDir).filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts"));
      for (const f of files) {
        const testFile = f.replace(/\.ts$/, ".test.ts");
        if (!fs.existsSync(path.join(servicesDir, testFile))) {
          details.push({
            file: `src/services/${f}`,
            message: `缺少对应的测试文件 src/services/${testFile}`,
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "TEST-01",
        name: "Service 测试覆盖",
        dimension: "测试覆盖",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `${files.length} 个 service 文件中，${details.length} 个缺少测试`,
        details,
      };
    },
  },

  // TEST-02: DAO test files
  {
    id: "TEST-02",
    name: "DAO 测试覆盖",
    dimension: "测试覆盖",
    severity: "warn",
    description: "检查每个 DAO 文件是否有对应的 .test.ts 文件",
    check() {
      const daoDir = path.join(SRC_DIR, "db", "dao");
      const details: RuleDetail[] = [];
      if (!fs.existsSync(daoDir)) {
        return { ruleId: "TEST-02", name: "DAO 测试覆盖", dimension: "测试覆盖", severity: "warn", passed: false, score: 5, message: "db/dao/ 目录不存在", details: [] };
      }

      const files = fs.readdirSync(daoDir).filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts"));
      for (const f of files) {
        const testFile = f.replace(/\.ts$/, ".test.ts");
        if (!fs.existsSync(path.join(daoDir, testFile))) {
          details.push({
            file: `src/db/dao/${f}`,
            message: `缺少对应的测试文件 src/db/dao/${testFile}`,
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "TEST-02",
        name: "DAO 测试覆盖",
        dimension: "测试覆盖",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `${files.length} 个 DAO 文件中，${details.length} 个缺少测试`,
        details,
      };
    },
  },

  // TEST-03: Store test files
  {
    id: "TEST-03",
    name: "Store 测试覆盖",
    dimension: "测试覆盖",
    severity: "warn",
    description: "检查每个 store 文件是否有对应的 .test.ts 文件",
    check() {
      const storeDir = path.join(SRC_DIR, "store");
      const details: RuleDetail[] = [];
      if (!fs.existsSync(storeDir)) {
        return { ruleId: "TEST-03", name: "Store 测试覆盖", dimension: "测试覆盖", severity: "warn", passed: false, score: 5, message: "store/ 目录不存在", details: [] };
      }

      const files = fs.readdirSync(storeDir).filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts"));
      for (const f of files) {
        const testFile = f.replace(/\.ts$/, ".test.ts");
        if (!fs.existsSync(path.join(storeDir, testFile))) {
          details.push({
            file: `src/store/${f}`,
            message: `缺少对应的测试文件 src/store/${testFile}`,
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "TEST-03",
        name: "Store 测试覆盖",
        dimension: "测试覆盖",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `${files.length} 个 Store 文件中，${details.length} 个缺少测试`,
        details,
      };
    },
  },

  // TEST-04: Hook test files
  {
    id: "TEST-04",
    name: "Hook 测试覆盖",
    dimension: "测试覆盖",
    severity: "warn",
    description: "检查每个 hook 文件是否有对应的 .test.ts 文件",
    check() {
      const hooksDir = path.join(SRC_DIR, "hooks");
      const details: RuleDetail[] = [];
      if (!fs.existsSync(hooksDir)) {
        return { ruleId: "TEST-04", name: "Hook 测试覆盖", dimension: "测试覆盖", severity: "warn", passed: false, score: 5, message: "hooks/ 目录不存在", details: [] };
      }

      const files = fs.readdirSync(hooksDir).filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts"));
      for (const f of files) {
        const testFile = f.replace(/\.ts$/, ".test.ts");
        if (!fs.existsSync(path.join(hooksDir, testFile))) {
          details.push({
            file: `src/hooks/${f}`,
            message: `缺少对应的测试文件 src/hooks/${testFile}`,
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "TEST-04",
        name: "Hook 测试覆盖",
        dimension: "测试覆盖",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: `${files.length} 个 Hook 文件中，${details.length} 个缺少测试`,
        details,
      };
    },
  },

  // TEST-05: Critical service tests
  {
    id: "TEST-05",
    name: "关键 Service 测试",
    dimension: "测试覆盖",
    severity: "error",
    description: "检查 chat-service.ts、diagnosis-service.ts、llm-client.ts 是否有测试",
    check() {
      const criticalServices = ["chat-service.ts", "diagnosis-service.ts", "llm-client.ts"];
      const servicesDir = path.join(SRC_DIR, "services");
      const details: RuleDetail[] = [];

      for (const svc of criticalServices) {
        const testFile = path.join(servicesDir, svc.replace(/\.ts$/, ".test.ts"));
        if (!fs.existsSync(testFile)) {
          details.push({
            file: `src/services/${svc}`,
            message: `关键 service 缺少测试文件`,
            severity: "error",
          });
        }
      }

      return {
        ruleId: "TEST-05",
        name: "关键 Service 测试",
        dimension: "测试覆盖",
        severity: "error",
        passed: details.length === 0,
        score: details.length * 15,
        message: `${details.length}/${criticalServices.length} 个关键 service 缺少测试`,
        details,
      };
    },
  },

  // TEST-06: Jest config
  {
    id: "TEST-06",
    name: "Jest 配置检查",
    dimension: "测试覆盖",
    severity: "info",
    description: "检查 jest.config.js 是否存在且有效",
    check() {
      const jestConfig = path.join(PROJECT_ROOT, "jest.config.js");
      const details: RuleDetail[] = [];

      if (!fs.existsSync(jestConfig)) {
        details.push({
          file: "jest.config.js",
          message: "jest.config.js 不存在",
          severity: "error",
        });
      } else {
        const content = fs.readFileSync(jestConfig, "utf-8");
        if (!content.includes("preset") || !content.includes("jest-expo")) {
          details.push({
            file: "jest.config.js",
            message: "jest.config.js 缺少 jest-expo preset 配置",
            severity: "warn",
          });
        }
      }

      return {
        ruleId: "TEST-06",
        name: "Jest 配置检查",
        dimension: "测试覆盖",
        severity: "info",
        passed: details.length === 0,
        score: details.length * 2,
        message: details.length === 0 ? "Jest 配置正常" : "Jest 配置存在问题",
        details,
      };
    },
  },
];

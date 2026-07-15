import * as fs from "fs";
import * as path from "path";
import { Rule, RuleDetail } from "../types.js";

const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";
const ANDROID_DIR = path.join(PROJECT_ROOT, "android");

export const androidRules: Rule[] = [
  // AND-01: ProGuard
  {
    id: "AND-01",
    name: "ProGuard 混淆检查",
    dimension: "Android 原生",
    severity: "warn",
    description: "检查 android/app/build.gradle 中 enableProguardInReleaseBuilds 是否开启",
    check() {
      const buildGradle = path.join(ANDROID_DIR, "app", "build.gradle");
      if (!fs.existsSync(buildGradle)) {
        return {
          ruleId: "AND-01",
          name: "ProGuard 混淆检查",
          dimension: "Android 原生",
          severity: "warn",
          passed: false,
          score: 5,
          message: "android/app/build.gradle 不存在",
          details: [{ file: "android/app/build.gradle", message: "文件不存在", severity: "warn" }],
        };
      }

      const content = fs.readFileSync(buildGradle, "utf-8");
      const details: RuleDetail[] = [];

      // Check enableProguardInReleaseBuilds
      if (/enableProguardInReleaseBuilds\s*=\s*false/.test(content)) {
        details.push({
          file: "android/app/build.gradle",
          message: "Release 混淆未开启 (enableProguardInReleaseBuilds = false)",
          severity: "warn",
        });
      } else if (!/enableProguardInReleaseBuilds/.test(content)) {
        details.push({
          file: "android/app/build.gradle",
          message: "未找到 enableProguardInReleaseBuilds 配置",
          severity: "info",
        });
      }

      // Check proguard-rules.pro
      const proguardRules = path.join(ANDROID_DIR, "app", "proguard-rules.pro");
      if (fs.existsSync(proguardRules)) {
        const prContent = fs.readFileSync(proguardRules, "utf-8");
        if (prContent.trim().length < 100) {
          details.push({
            file: "android/app/proguard-rules.pro",
            message: "混淆规则文件内容较少，可能未定制足够的保留规则",
            severity: "info",
          });
        }
      }

      return {
        ruleId: "AND-01",
        name: "ProGuard 混淆检查",
        dimension: "Android 原生",
        severity: "warn",
        passed: details.length === 0,
        score: details.length * 5,
        message: details.length === 0 ? "混淆配置正常" : `混淆配置存在 ${details.length} 个问题`,
        details,
      };
    },
  },

  // AND-02: New Architecture
  {
    id: "AND-02",
    name: "新架构检查",
    dimension: "Android 原生",
    severity: "info",
    description: "检查 android/gradle.properties 中 newArchEnabled 是否开启",
    check() {
      const gradleProps = path.join(ANDROID_DIR, "gradle.properties");
      if (!fs.existsSync(gradleProps)) {
        return {
          ruleId: "AND-02",
          name: "新架构检查",
          dimension: "Android 原生",
          severity: "info",
          passed: false,
          score: 2,
          message: "android/gradle.properties 不存在",
          details: [{ file: "android/gradle.properties", message: "文件不存在", severity: "info" }],
        };
      }

      const content = fs.readFileSync(gradleProps, "utf-8");
      const details: RuleDetail[] = [];

      const match = content.match(/newArchEnabled\s*=\s*(true|false)/);
      if (match) {
        if (match[1] === "false") {
          details.push({
            file: "android/gradle.properties",
            message: "React Native 新架构未启用 (newArchEnabled=false)",
            severity: "info",
          });
        }
      } else {
        details.push({
          file: "android/gradle.properties",
          message: "未找到 newArchEnabled 配置",
          severity: "info",
        });
      }

      return {
        ruleId: "AND-02",
        name: "新架构检查",
        dimension: "Android 原生",
        severity: "info",
        passed: details.length === 0,
        score: details.length * 2,
        message: details.length === 0 ? "新架构已启用" : "新架构未启用",
        details,
      };
    },
  },

  // AND-03: AndroidManifest permissions
  {
    id: "AND-03",
    name: "Android 权限清单",
    dimension: "Android 原生",
    severity: "info",
    description: "读取 AndroidManifest.xml，列出所有权限声明",
    check() {
      const manifest = path.join(ANDROID_DIR, "app", "src", "main", "AndroidManifest.xml");
      if (!fs.existsSync(manifest)) {
        return {
          ruleId: "AND-03",
          name: "Android 权限清单",
          dimension: "Android 原生",
          severity: "info",
          passed: false,
          score: 2,
          message: "AndroidManifest.xml 不存在",
          details: [{ file: "android/app/src/main/AndroidManifest.xml", message: "文件不存在", severity: "info" }],
        };
      }

      const content = fs.readFileSync(manifest, "utf-8");
      const details: RuleDetail[] = [];

      // Extract uses-permission lines
      const permRegex = /<uses-permission\s+android:name="([^"]+)"\s*\/?>/g;
      let match;
      const permissions: string[] = [];
      while ((match = permRegex.exec(content)) !== null) {
        permissions.push(match[1]);
      }

      // Check dangerous permissions
      const dangerousPerms = [
        "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE",
        "CAMERA", "RECORD_AUDIO", "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION",
        "READ_CONTACTS", "WRITE_CONTACTS",
      ];

      for (const perm of permissions) {
        const shortName = perm.replace("android.permission.", "");
        const isDangerous = dangerousPerms.includes(shortName);
        details.push({
          file: "android/app/src/main/AndroidManifest.xml",
          message: `${shortName}${isDangerous ? " [危险权限]" : ""}`,
          severity: isDangerous ? "warn" : "info",
        });
      }

      return {
        ruleId: "AND-03",
        name: "Android 权限清单",
        dimension: "Android 原生",
        severity: "info",
        passed: true,
        score: 0,
        message: `AndroidManifest.xml 声明了 ${permissions.length} 项权限`,
        details,
      };
    },
  },

  // AND-04: Kotlin static analysis configs
  {
    id: "AND-04",
    name: "Kotlin 静态分析配置",
    dimension: "Android 原生",
    severity: "info",
    description: "检查 android/ 目录下是否有 detekt/ktlint 配置",
    check() {
      const details: RuleDetail[] = [];

      function checkDir(dir: string) {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isFile()) {
            const name = entry.name.toLowerCase();
            if (name.includes("detekt") || name.includes("ktlint") || name.includes("lint")) {
              details.push({
                file: path.relative(PROJECT_ROOT, full),
                message: `发现静态分析配置: ${entry.name}`,
                severity: "info",
              });
            }
          }
        }
      }

      checkDir(ANDROID_DIR);
      checkDir(path.join(ANDROID_DIR, "app"));

      return {
        ruleId: "AND-04",
        name: "Kotlin 静态分析配置",
        dimension: "Android 原生",
        severity: "info",
        passed: details.length > 0,
        score: details.length === 0 ? 2 : 0,
        message: details.length === 0 ? "未发现 detekt/ktlint 配置" : `发现 ${details.length} 个静态分析配置`,
        details: details.length === 0 ? [{ file: "android/", message: "未配置 detekt 或 ktlint，建议添加 Kotlin 代码静态分析", severity: "info" }] : details,
      };
    },
  },
];

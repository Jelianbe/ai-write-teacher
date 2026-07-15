import * as fs from "fs";
import * as path from "path";
import { HealthReport, RuleResult, RuleDetail, Severity } from "./types.js";

const PROJECT_ROOT = "D:\\teacher\\yuesheng-android";
const DEV_DOCS = path.join(PROJECT_ROOT, "dev-docs");

const DIMENSION_LABELS: Record<string, string> = {
  "架构": "架构设计",
  "代码质量": "代码质量",
  "测试覆盖": "测试覆盖",
  "依赖健康": "依赖健康",
  "Android 原生": "Android 原生",
  "安全": "安全",
};

// ANSI colors
const RESET = "\x1b[0m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const BOLD = "\x1b[1m";
const GRAY = "\x1b[90m";
const MAGENTA = "\x1b[35m";

function severityColor(s: Severity): string {
  if (s === "error") return RED;
  if (s === "warn") return YELLOW;
  return CYAN;
}

function scoreColor(score: number): string {
  if (score >= 80) return GREEN;
  if (score >= 60) return YELLOW;
  return RED;
}

function bar(score: number, max: number = 100): string {
  const width = 30;
  const filled = Math.round((score / max) * width);
  const empty = width - filled;
  const c = scoreColor(score);
  return `${c}${"█".repeat(filled)}${GRAY}${"░".repeat(empty)}${RESET}`;
}

function padRight(s: string, len: number): string {
  // Account for ANSI codes when padding
  let visual = s.replace(/\x1b\[\d+(;\d+)?m/g, "");
  if (visual.length >= len) return s;
  return s + " ".repeat(len - visual.length);
}

export function terminal(report: HealthReport): void {
  console.log(`\n${BOLD}${CYAN}╔════════════════════════════════════════════════════╗${RESET}`);
  console.log(`${BOLD}${CYAN}║${RESET}        ${BOLD}月笙写作教练 — 架构健康体检报告${RESET}        ${BOLD}${CYAN}║${RESET}`);
  console.log(`${BOLD}${CYAN}╚════════════════════════════════════════════════════╝${RESET}`);
  console.log(`${GRAY}检查时间: ${report.timestamp}${RESET}`);
  console.log(`${GRAY}项目路径: ${report.projectRoot}${RESET}\n`);

  // Overall score
  const { summary } = report;
  const sc = summary.score;
  console.log(`${BOLD}总体评分:${RESET} ${scoreColor(sc)}${BOLD}${sc} / ${summary.maxScore}${RESET}`);
  console.log(`${bar(sc)}`);
  console.log(`通过: ${GREEN}${summary.passed}${RESET} / 失败: ${RED}${summary.failed}${RESET} / 总计: ${summary.totalRules}\n`);

  // Per-dimension scores
  console.log(`${BOLD}维度评分:${RESET}`);
  for (const [dim, stats] of Object.entries(summary.dimensionScores)) {
    const label = DIMENSION_LABELS[dim] || dim;
    const line = `  ${label}  ${stats.score}/100  (${stats.passed}/${stats.total})`;
    console.log(`${padRight(line, 50)} ${bar(stats.score)}`);
  }
  console.log();

  // Detail results by dimension
  const dims = ["架构", "代码质量", "测试覆盖", "依赖健康", "Android 原生", "安全"];
  for (const dim of dims) {
    const dimResults = report.results.filter(r => r.dimension === dim);
    const label = DIMENSION_LABELS[dim] || dim;
    console.log(`${BOLD}${MAGENTA}━━━ ${label} ━━━${RESET}`);

    for (const rule of dimResults) {
      const icon = rule.passed ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`;
      const sev = `[${rule.severity.toUpperCase()}]`;
      console.log(`  ${icon} ${severityColor(rule.severity)}${sev}${RESET} ${rule.name}`);
      console.log(`    ${GRAY}${rule.message}${RESET}`);

      if (rule.details && rule.details.length > 0) {
        const showDetails = rule.details.slice(0, 10);
        for (const d of showDetails) {
          const lineInfo = d.line ? `:${d.line}` : "";
          console.log(`      ${GRAY}${d.file}${lineInfo}${RESET}`);
          console.log(`      ${severityColor(d.severity)}↳ ${d.message}${RESET}`);
        }
        if (rule.details.length > 10) {
          console.log(`      ${GRAY}... 还有 ${rule.details.length - 10} 条${RESET}`);
        }
      }
    }
    console.log();
  }
}

export function markdown(report: HealthReport): string {
  const date = new Date().toISOString().split("T")[0];
  const filename = `health-report-${date}.md`;
  const filePath = path.join(DEV_DOCS, filename);

  if (!fs.existsSync(DEV_DOCS)) {
    fs.mkdirSync(DEV_DOCS, { recursive: true });
  }

  const lines: string[] = [];
  lines.push(`# 月笙写作教练 — 架构健康体检报告`);
  lines.push("");
  lines.push(`- **检查时间**: ${report.timestamp}`);
  lines.push(`- **项目路径**: ${report.projectRoot}`);
  lines.push("");

  // Overall
  const { summary } = report;
  lines.push("## 总体评分");
  lines.push("");
  lines.push(`| 指标 | 数值 |`);
  lines.push(`|------|------|`);
  lines.push(`| **健康评分** | **${summary.score} / ${summary.maxScore}** |`);
  lines.push(`| 通过规则 | ${summary.passed} |`);
  lines.push(`| 失败规则 | ${summary.failed} |`);
  lines.push(`| 总规则数 | ${summary.totalRules} |`);
  lines.push("");

  // Per-dimension
  lines.push("## 维度评分");
  lines.push("");
  lines.push("| 维度 | 评分 | 通过/总计 |");
  lines.push("|------|------|-----------|");
  for (const [dim, stats] of Object.entries(summary.dimensionScores)) {
    const label = DIMENSION_LABELS[dim] || dim;
    const emoji = stats.score >= 80 ? "🟢" : stats.score >= 60 ? "🟡" : "🔴";
    lines.push(`| ${emoji} ${label} | ${stats.score}/100 | ${stats.passed}/${stats.total} |`);
  }
  lines.push("");

  // Details
  const dims = ["架构", "代码质量", "测试覆盖", "依赖健康", "Android 原生", "安全"];
  for (const dim of dims) {
    const dimResults = report.results.filter(r => r.dimension === dim);
    const label = DIMENSION_LABELS[dim] || dim;
    lines.push(`## ${label}`);
    lines.push("");

    for (const rule of dimResults) {
      const icon = rule.passed ? "✅" : "❌";
      const sev = `\`${rule.severity.toUpperCase()}\``;
      lines.push(`### ${icon} ${sev} ${rule.name}`);
      lines.push(`> ${rule.message}`);
      lines.push("");

      if (rule.details && rule.details.length > 0) {
        lines.push("| 文件 | 问题 |");
        lines.push("|------|------|");
        const show = rule.details.slice(0, 30);
        for (const d of show) {
          const loc = d.line ? `:${d.line}` : "";
          const fileLink = `\`${d.file}${loc}\``;
          lines.push(`| ${fileLink} | ${d.message} |`);
        }
        if (rule.details.length > 30) {
          lines.push(`| ... | 还有 ${rule.details.length - 30} 条 |`);
        }
        lines.push("");
      }
    }
  }

  const md = lines.join("\n");
  fs.writeFileSync(filePath, md, "utf-8");
  return filePath;
}

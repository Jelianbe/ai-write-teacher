/**
 * 诊断一致性评测脚本
 *
 * 用法：
 *   npx tsx scripts/eval-diagnosis.ts
 *
 * 前置条件：
 *   1. 在 dev-docs/golden-set.json 中准备好人工标注的黄金集
 *   2. 在 dev-docs/llm-results.json 中准备好 LLM 诊断结果
 *
 * 黄金集格式（GoldenEntry[]）：
 *   [{ "id": "s001", "text": "原文...", "humanSyndromeId": "P003", "humanSeverity": "L2" }]
 *
 * LLM 结果格式（LLMResult[]）：
 *   [{ "id": "s001", "llmSyndromeId": "P003", "llmSeverity": "L2" }]
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  evaluateDiagnosis,
  interpretKappa,
  type GoldenEntry,
  type LLMResult,
} from '../src/services/diagnosis-evaluator';

const DEV_DOCS = path.join(__dirname, '..', 'dev-docs');
const GOLDEN_PATH = path.join(DEV_DOCS, 'golden-set.json');
const LLM_PATH = path.join(DEV_DOCS, 'llm-results.json');
const REPORT_PATH = path.join(DEV_DOCS, 'diagnosis-eval-report.md');

function main() {
  // 1. 检查文件
  if (!fs.existsSync(GOLDEN_PATH)) {
    console.error('❌ 黄金集文件不存在：dev-docs/golden-set.json');
    console.error('   请先创建人工标注的黄金集。');
    console.error('   格式：[{ "id": "s001", "text": "原文", "humanSyndromeId": "P003", "humanSeverity": "L2" }]');
    process.exit(1);
  }

  if (!fs.existsSync(LLM_PATH)) {
    console.error('❌ LLM 结果文件不存在：dev-docs/llm-results.json');
    console.error('   请先运行 LLM 诊断并保存结果。');
    console.error('   格式：[{ "id": "s001", "llmSyndromeId": "P003", "llmSeverity": "L2" }]');
    process.exit(1);
  }

  // 2. 加载数据
  const golden: GoldenEntry[] = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf-8'));
  const llmResults: LLMResult[] = JSON.parse(fs.readFileSync(LLM_PATH, 'utf-8'));

  console.log(`📊 黄金集：${golden.length} 条`);
  console.log(`📊 LLM 结果：${llmResults.length} 条`);

  // 3. 评测
  const result = evaluateDiagnosis(golden, llmResults);

  if (result.sampleCount === 0) {
    console.error('❌ 无匹配样本，请检查两份文件的 ID 是否一致。');
    process.exit(1);
  }

  // 4. 终端输出
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  诊断一致性评测结果');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`  样本数：${result.sampleCount}`);
  console.log('');
  console.log('  严重度一致性：');
  console.log(`    Cohen's Kappa : ${result.severityKappa.toFixed(4)}  (${interpretKappa(result.severityKappa)})`);
  console.log(`    QWK           : ${result.severityQWK.toFixed(4)}  (${interpretKappa(result.severityQWK)})`);
  console.log('');
  console.log('  症候 ID 一致性：');
  console.log(`    Cohen's Kappa : ${result.syndromeKappa.toFixed(4)}  (${interpretKappa(result.syndromeKappa)})`);
  console.log('');

  // 逐条对比
  const matched = result.details.filter(d => d.severityMatch && d.syndromeMatch).length;
  const partialMatched = result.details.filter(d => d.syndromeMatch && !d.severityMatch).length;
  const mismatched = result.details.filter(d => !d.syndromeMatch).length;
  console.log(`  完全匹配：${matched}/${result.sampleCount} (${(matched / result.sampleCount * 100).toFixed(1)}%)`);
  console.log(`  症候对严重度错：${partialMatched}/${result.sampleCount}`);
  console.log(`  症候错：${mismatched}/${result.sampleCount}`);

  // 5. 生成 Markdown 报告
  const report = generateReport(result);
  fs.writeFileSync(REPORT_PATH, report, 'utf-8');
  console.log(`\n📄 报告已写入：${REPORT_PATH}`);
}

function generateReport(result: ReturnType<typeof evaluateDiagnosis>): string {
  const lines: string[] = [];
  lines.push('# 诊断一致性评测报告');
  lines.push('');
  lines.push(`- **评测时间**: ${new Date().toISOString()}`);
  lines.push(`- **样本数**: ${result.sampleCount}`);
  lines.push('');
  lines.push('## 总览');
  lines.push('');
  lines.push('| 指标 | 值 | 解读 |');
  lines.push('|------|------|------|');
  lines.push(`| 严重度 Cohen's Kappa | ${result.severityKappa.toFixed(4)} | ${interpretKappa(result.severityKappa)} |`);
  lines.push(`| 严重度 QWK | ${result.severityQWK.toFixed(4)} | ${interpretKappa(result.severityQWK)} |`);
  lines.push(`| 症候 ID Cohen's Kappa | ${result.syndromeKappa.toFixed(4)} | ${interpretKappa(result.syndromeKappa)} |`);
  lines.push('');

  // 混淆矩阵
  lines.push('## 严重度混淆矩阵');
  lines.push('');
  lines.push('| 人工 \\ LLM | L1 | L2 | L3 |');
  lines.push('|------------|----|----|----|');
  const matrix: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const sevOrder = ['L1', 'L2', 'L3'] as const;
  for (const d of result.details) {
    const h = sevOrder.indexOf(d.human.severity);
    const l = sevOrder.indexOf(d.llm.severity);
    if (h >= 0 && l >= 0) matrix[h][l]++;
  }
  for (let i = 0; i < 3; i++) {
    lines.push(`| ${sevOrder[i]} | ${matrix[i][0]} | ${matrix[i][1]} | ${matrix[i][2]} |`);
  }
  lines.push('');

  // 逐条对比
  lines.push('## 逐条对比');
  lines.push('');
  lines.push('| ID | 人工标注 | LLM 诊断 | 症候 | 严重度 |');
  lines.push('|----|---------|---------|------|--------|');
  for (const d of result.details) {
    const synIcon = d.syndromeMatch ? '✅' : '❌';
    const sevIcon = d.severityMatch ? '✅' : '❌';
    lines.push(`| ${d.id} | ${d.human.syndromeId} ${d.human.severity} | ${d.llm.syndromeId} ${d.llm.severity} | ${synIcon} | ${sevIcon} |`);
  }
  lines.push('');

  return lines.join('\n');
}

main();

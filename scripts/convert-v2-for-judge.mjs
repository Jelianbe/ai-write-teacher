// 转换 V2 结果为 judge 兼容格式
import * as fs from 'fs';

const v2Results = JSON.parse(fs.readFileSync('scripts/smoke-test-v2-result.json', 'utf-8'));

const judgeCompatible = v2Results.map(r => {
  const converted = {
    textId: r.textId,
    textName: r.textName,
    style: r.style,
    // judge 脚本检查 parsed 字段
    parsed: r.verdict === 'PASS' ? true : (r.diagnosisParsed || false),
    verdict: r.verdict,
    genre: r.genre,
    reviewReason: r.reviewReason,
    diagnosed: r.diagnosed,
  };

  if (r.verdict === 'PASS') {
    // PASS 文本：空 syndromes，judge 会评估"裁判列出的明显问题"是否被 AI 覆盖
    converted.syndromes = [];
    converted.raw = r.reviewRaw || '';
    converted.totalProblems = 0;
  } else if (r.diagnosisParsed) {
    converted.syndromes = r.syndromes || [];
    converted.raw = r.diagnosisRaw || '';
    converted.totalProblems = r.syndromes?.length || 0;
    converted.feedbackSummary = r.feedbackSummary;
  } else {
    converted.syndromes = [];
    converted.raw = '';
    converted.error = r.error;
  }

  return converted;
});

const outPath = 'scripts/smoke-test-v2-judge-input.json';
fs.writeFileSync(outPath, JSON.stringify(judgeCompatible, null, 2), 'utf-8');
console.log('转换完成: ' + outPath);
console.log('\n各篇状态:');
for (const r of judgeCompatible) {
  console.log(`  文本 ${r.textId} ${r.textName}: verdict=${r.verdict}, syndromes=${r.syndromes.length}`);
}

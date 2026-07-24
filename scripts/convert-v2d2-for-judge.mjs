// 转换 V2d2 结果为 judge 兼容格式
import * as fs from 'fs';

const v2Results = JSON.parse(fs.readFileSync('scripts/smoke-test-v2d2-result.json', 'utf-8'));

const judgeCompatible = v2Results.map(r => {
  const converted = {
    textId: r.textId,
    textName: r.textName,
    style: r.style,
    parsed: r.verdict === 'PASS' ? true : (r.diagnosisParsed || false),
    verdict: r.verdict,
    genre: r.genre,
    reviewReason: r.reviewReason,
    matchedSignals: r.matchedSignals,
    diagnosed: r.diagnosed,
  };

  if (r.verdict === 'PASS') {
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

const outPath = 'scripts/smoke-test-v2d2-judge-input.json';
fs.writeFileSync(outPath, JSON.stringify(judgeCompatible, null, 2), 'utf-8');
console.log('转换完成: ' + outPath);
console.log('\n各篇状态:');
for (const r of judgeCompatible) {
  console.log(`  文本 ${r.textId} ${r.textName}: verdict=${r.verdict}, syndromes=${r.syndromes.length}`);
}

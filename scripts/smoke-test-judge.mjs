// LLM-as-Judge 评估脚本
// 读取 AI 诊断结果，用 LLM 裁判评估每条诊断的合理性
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-judge.mjs

import { TEXTS, TEXT_1_WUXIA, TEXT_2_ROMANCE, TEXT_3_MYSTERY, TEXT_4_FANTASY, TEXT_5_URBAN } from './smoke-test-multistyle-texts.mjs';
import * as fs from 'fs';

const API_KEY = process.env.DEEPSEEK_API_KEY;
const API_URL = 'https://api.deepseek.com/v1/chat/completions';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('错误: 请设置 DEEPSEEK_API_KEY 环境变量');
  process.exit(1);
}

const TEXT_MAP = {
  1: TEXT_1_WUXIA,
  2: TEXT_2_ROMANCE,
  3: TEXT_3_MYSTERY,
  4: TEXT_4_FANTASY,
  5: TEXT_5_URBAN,
};

// ============ Judge Prompt ============
const JUDGE_SYSTEM_PROMPT = `你是一名资深写作教练评审，有 20 年小说创作与教学经验。
你的任务是评判 AI 写作教练的诊断质量——不是诊断本身，而是诊断是否合理。

## 评判原则

1. **客观中立**：基于写作专业判断，不偏向 AI 也不挑剔 AI
2. **类型感知**：言情/悬疑/玄幻/都市等类型有不同标准，不能用都市标准衡量言情
3. **区分"问题"与"风格"**：言情的情绪词、悬疑的慢节奏、玄幻的设定交代可能是类型风格
4. **evidence 必须在原文中**：AI 引用的 evidence 如果不在原文中，直接判 invalid
5. **严重度合理性**：L1 轻微/L2 重要/L3 严重，判断 AI 标的严重度是否合理

## 评判标准

对每条 AI 诊断（syndrome），判定为以下之一：

- **valid**：问题确实存在 + evidence 在原文中 + 解释有说服力 + 严重度合理
- **partial**：问题部分成立，但定位/解释/严重度有明显偏差（如把 L1 标成 L3）
- **invalid**：误报——
  - 这是类型合理写法被识别为问题（如言情的"心里一动"判为情绪标签化）
  - 或问题不成立（原文没有这个问题）
  - 或 evidence 不在原文中（AI 编造引用）
  - 或解释逻辑不通`;

function buildJudgeUserPrompt(text, aiDiagnosis) {
  // 只取第一轮结果（非稳定性测试）
  const syndromes = aiDiagnosis.syndromes || [];
  
  // 格式化 AI 诊断
  const aiDiagnosisStr = syndromes.map((s, i) => {
    return `${i + 1}. 症候ID: ${s.syndrome_id}
   名称: ${s.syndrome_name || '(无)'}
   严重度: ${s.severity}
   evidence: "${s.evidence}"
   explanation: ${s.explanation}
   位置: ${s.position_description || '(无)'}`;
  }).join('\n\n');

  return `请评判以下 AI 写作教练的诊断质量。

## 待诊断原文

${text}

## AI 诊断结果（共 ${syndromes.length} 条）

${aiDiagnosisStr}

## 评判任务

### 任务 1：逐条评判

对上述每一条 AI 诊断，输出：
- syndrome_id: 对应的症候 ID
- verdict: valid / partial / invalid
- reason: 评判理由（一句话，说明为什么这样判）

### 任务 2：明显严重问题清单

**独立看原文**（不看 AI 诊断），列出原文中 2-4 个最明显的严重写作问题。
不预设症候 ID，用自然语言描述问题。
然后判断 AI 诊断是否覆盖了这个问题（语义匹配，不要求 ID 完全一致）。

## 输出格式（JSON，包裹在 [YS_JUDGE] 标签内）

[YS_JUDGE]
{
  "evaluations": [
    {
      "syndrome_id": "P0XX",
      "verdict": "valid|partial|invalid",
      "reason": "评判理由"
    }
  ],
  "critical_issues": [
    {
      "description": "明显严重问题的自然语言描述",
      "covered_by_ai": true,
      "ai_syndrome_id": "P0XX（如覆盖）"
    }
  ],
  "overall_assessment": "总体评价（1-2句话）"
}
[/YS_JUDGE]`;
}

// ============ 调用裁判 API ============
async function callJudge(text, aiDiagnosis) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: JUDGE_SYSTEM_PROMPT },
        { role: 'user', content: buildJudgeUserPrompt(text, aiDiagnosis) },
      ],
      temperature: 0.1, // 裁判用低温度保证稳定
      max_tokens: 3000,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Judge API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============ 解析裁判输出 ============
function parseJudge(content) {
  const match = content.match(/\[YS_JUDGE\]([\s\S]*?)\[\/YS_JUDGE\]/);
  if (!match) {
    return { parsed: false, raw: content };
  }

  let jsonStr = match[1].trim();
  // 容错 markdown 代码块
  jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');

  try {
    const json = JSON.parse(jsonStr);
    return { parsed: true, json, raw: content };
  } catch (e) {
    return { parsed: false, error: e.message, raw: content };
  }
}

// ============ 主流程 ============
async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  LLM-as-Judge 评估（新衡量方法）');
  console.log('  模型: ' + MODEL);
  console.log('  评估对象: 第五轮 AI 诊断结果（5 篇）');
  console.log('  主指标: Precision = valid / total');
  console.log('═══════════════════════════════════════════════════\n');

  // 读取 AI 诊断结果（支持通过参数切换数据源）
  const resultFile = process.argv[2] || 'scripts/smoke-test-multistyle-result.json';
  console.log('  评估对象: ' + resultFile);
  const aiResults = JSON.parse(fs.readFileSync(resultFile, 'utf-8'));
  
  // 只取每篇文本的第一轮结果（排除稳定性测试 runIndex）
  const firstRoundResults = aiResults.filter(r => r.runIndex === undefined);
  
  console.log(`读取到 ${firstRoundResults.length} 篇 AI 诊断结果\n`);

  const judgeResults = [];
  let totalValid = 0;
  let totalPartial = 0;
  let totalInvalid = 0;
  let totalSyndromes = 0;
  let totalCriticalIssues = 0;
  let totalCriticalCovered = 0;

  for (const aiResult of firstRoundResults) {
    console.log(`\n▶ 评估 文本 ${aiResult.textId}: ${aiResult.textName}（${aiResult.style}）`);
    
    if (!aiResult.parsed) {
      console.log(`  ✗ AI 诊断未解析，跳过`);
      judgeResults.push({ textId: aiResult.textId, textName: aiResult.textName, skipped: true, reason: 'AI 诊断未解析' });
      continue;
    }

    const text = TEXT_MAP[aiResult.textId];
    const syndromeCount = (aiResult.syndromes || []).length;
    console.log(`  AI 诊断条数: ${syndromeCount}`);
    process.stdout.write('  调用裁判 API...');

    try {
      const t0 = Date.now();
      const judgeContent = await callJudge(text, aiResult);
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(` 完成 (${elapsed}s)\n`);

      const parsed = parseJudge(judgeContent);
      
      if (!parsed.parsed) {
        console.log(`  ✗ 裁判输出解析失败: ${parsed.error || '未知'}`);
        judgeResults.push({ 
          textId: aiResult.textId, 
          textName: aiResult.textName, 
          judgeParsed: false, 
          error: parsed.error || '解析失败',
          raw: parsed.raw?.substring(0, 500)
        });
        continue;
      }

      const evaluations = parsed.json.evaluations || [];
      const criticalIssues = parsed.json.critical_issues || [];

      // 统计
      const valid = evaluations.filter(e => e.verdict === 'valid').length;
      const partial = evaluations.filter(e => e.verdict === 'partial').length;
      const invalid = evaluations.filter(e => e.verdict === 'invalid').length;
      const precision = evaluations.length > 0 ? valid / evaluations.length : 0;
      
      const criticalCovered = criticalIssues.filter(c => c.covered_by_ai).length;
      const criticalCoverage = criticalIssues.length > 0 ? criticalCovered / criticalIssues.length : 0;

      totalValid += valid;
      totalPartial += partial;
      totalInvalid += invalid;
      totalSyndromes += evaluations.length;
      totalCriticalIssues += criticalIssues.length;
      totalCriticalCovered += criticalCovered;

      const result = {
        textId: aiResult.textId,
        textName: aiResult.textName,
        style: aiResult.style,
        judgeParsed: true,
        aiSyndromeCount: syndromeCount,
        evaluations: evaluations,
        criticalIssues: criticalIssues,
        precision: precision,
        valid: valid,
        partial: partial,
        invalid: invalid,
        criticalCoverage: criticalCoverage,
        criticalCovered: criticalCovered,
        criticalTotal: criticalIssues.length,
        overallAssessment: parsed.json.overall_assessment,
      };
      judgeResults.push(result);

      // 输出
      console.log(`  Precision: ${(precision * 100).toFixed(1)}% (${valid}/${evaluations.length})`);
      console.log(`    valid: ${valid} / partial: ${partial} / invalid: ${invalid}`);
      console.log(`  明显问题覆盖: ${criticalCovered}/${criticalIssues.length} (${(criticalCoverage * 100).toFixed(1)}%)`);
      
      // 输出 invalid 详情
      const invalidEvals = evaluations.filter(e => e.verdict === 'invalid');
      if (invalidEvals.length > 0) {
        console.log(`  误报详情:`);
        for (const e of invalidEvals) {
          console.log(`    ${e.syndrome_id}: ${e.reason}`);
        }
      }
      
      // 输出未覆盖的明显问题
      const uncovered = criticalIssues.filter(c => !c.covered_by_ai);
      if (uncovered.length > 0) {
        console.log(`  未覆盖的明显问题:`);
        for (const c of uncovered) {
          console.log(`    - ${c.description}`);
        }
      }
    } catch (e) {
      console.log(` 失败: ${e.message}`);
      judgeResults.push({ 
        textId: aiResult.textId, 
        textName: aiResult.textName, 
        error: e.message 
      });
    }
  }

  // ============ 汇总报告 ============
  console.log('\n\n');
  console.log('═══════════════════════════════════════════════════');
  console.log('  汇总报告（LLM-as-Judge）');
  console.log('═══════════════════════════════════════════════════\n');

  const overallPrecision = totalSyndromes > 0 ? totalValid / totalSyndromes : 0;
  const overallCriticalCoverage = totalCriticalIssues > 0 ? totalCriticalCovered / totalCriticalIssues : 0;

  console.log('【主指标】');
  console.log(`  总体 Precision: ${(overallPrecision * 100).toFixed(1)}% (${totalValid}/${totalSyndromes})`);
  console.log(`    valid: ${totalValid} / partial: ${totalPartial} / invalid: ${totalInvalid}`);
  console.log(`  总体明显问题覆盖: ${(overallCriticalCoverage * 100).toFixed(1)}% (${totalCriticalCovered}/${totalCriticalIssues})`);
  console.log();

  console.log('【各篇详情】');
  for (const r of judgeResults) {
    if (r.judgeParsed) {
      console.log(`  文本 ${r.textId} ${r.textName}（${r.style}）:`);
      console.log(`    Precision: ${(r.precision * 100).toFixed(1)}% (${r.valid}/${r.valid + r.partial + r.invalid})`);
      console.log(`    明显问题覆盖: ${r.criticalCovered}/${r.criticalTotal}`);
    } else if (r.skipped) {
      console.log(`  文本 ${r.textId} ${r.textName}: 跳过（${r.reason}）`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ ${r.error || '评估失败'}`);
    }
  }

  console.log('\n【通过标准判定】');
  // 新的通过标准
  const passPrecision = overallPrecision >= 0.7; // Precision ≥ 70%
  const passCritical = overallCriticalCoverage >= 0.7; // 明显问题覆盖 ≥ 70%
  console.log(`  Precision ≥ 70%: ${passPrecision ? '✓' : '✗'} (${(overallPrecision * 100).toFixed(1)}%)`);
  console.log(`  明显问题覆盖 ≥ 70%: ${passCritical ? '✓' : '✗'} (${(overallCriticalCoverage * 100).toFixed(1)}%)`);
  
  const allPass = passPrecision && passCritical;
  console.log(`\n总体: ${allPass ? '✓ 全部通过' : '✗ 存在不通过项'}`);

  // 保存完整结果（根据输入文件名生成输出文件名）
  const inputBasename = resultFile.replace(/^scripts\//, '').replace(/\.json$/, '').replace(/-result$/, '');
  const reportPath = `scripts/${inputBasename}-judge-result.json`;
  fs.writeFileSync(reportPath, JSON.stringify({
    summary: {
      overallPrecision: overallPrecision,
      overallCriticalCoverage: overallCriticalCoverage,
      totalValid: totalValid,
      totalPartial: totalPartial,
      totalInvalid: totalInvalid,
      totalSyndromes: totalSyndromes,
      totalCriticalIssues: totalCriticalIssues,
      totalCriticalCovered: totalCriticalCovered,
      pass: allPass,
    },
    details: judgeResults,
  }, null, 2), 'utf-8');
  console.log(`\n完整结果已保存: ${reportPath}`);
}

main().catch(e => {
  console.error('主流程异常:', e);
  process.exit(1);
});

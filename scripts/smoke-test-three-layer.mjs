// 三层联动 smoke test：Reviewer → Editor / Diagnosis
// 验证 P4-007 批 1+批 2 接入主流程的三层 Agent 架构
//
// 流程：
//   1. Reviewer LLM 判 PASS/FAIL（chatCompletion，非流式）
//   2. PASS + needs_editor=true → Editor LLM（chatCompletion，输出 [YS_EDITOR]）
//   3. FAIL → Diagnosis LLM（chatCompletion，输出 [YS_DIAGNOSIS]）
//
// 与生产代码的区别：
//   - 生产用 streamChat（流式），本脚本用 chatCompletion（非流式，简化测试）
//   - 生产 prompt 从 skill 文件 import，本脚本内联（便于独立调试）
//   - 生产走 chat-service.ts 路由，本脚本独立调用验证逻辑链
//
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-three-layer.mjs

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

// ============ 第一层：Reviewer prompt（与 reviewer.ts skill 一致） ============
const REVIEWER_SYSTEM_PROMPT = `你是一名小说编辑审稿人。你的职责是判断稿件是否存在**写作技术问题**，**不是单纯看读者体验**。

## 审稿原则

1. **类型感知**：先判断类型，再用该类型标准衡量
   - 言情：情绪词、内心独白、慢节奏日常是类型特征，不是问题
   - 悬疑：慢节奏氛围、排除法推理、伏笔铺垫是类型特征，不是问题
   - 玄幻：开篇设定交代是类型特征，**但纯设定说明无任何角色体验/场景动作才算问题**
   - 都市：现代口语、简洁叙事是类型特征
2. **技术问题也算问题**：即使读者能读完，如果有明显写作技术缺陷，仍判 FAIL
3. **不找具体症候**：你的任务是判断"有无技术问题"，不诊断具体是什么症候

## 写作技术问题信号清单

只要文本出现以下任意信号，就判 FAIL（不用全满足，命中一条即可）：

### 表达层信号
- **连续 3 句以上情绪词无动作/神态/感官支撑**（如"他很愤怒。他很失望。他很困惑。"）
- **连续 3 句以上相同句式结构**（如连续"他+动词"短句）
- **大段修饰词堆砌无有效信息**（环境描写超过 200 字不推进情节/塑造角色）

### 结构层信号
- **开篇前 300 字纯设定说明/背景介绍**，无角色行动/冲突/悬念
- **视角越界**：写了当前视角角色看不到/听不到/不知道的信息（如"老王心里想"但视角不是老王）
- **连续多段无新事件/新冲突/新信息**，故事原地打转
- **角色缺乏明确动机**，重大决定无前置铺垫（如"他决定去京城"但前文没说为什么）

### 类型边界信号（容易误判，需谨慎）
- **开篇设定交代**：玄幻/奇幻类型中，开篇交代境界/世界观是合理的——**只有"纯旁白说明无角色体验"才算问题**。如果设定后跟着角色行动/对话，属合理
- **言情情绪词**：单个情绪词+动作支撑（如"心里一动，抬头看他"）是合理的——**只有"连续多个情绪词无任何动作"才算问题**
- **悬疑慢节奏**：氛围铺垫是合理的——**只有"连续多段无任何推进"才算问题**

## 输出格式（JSON，包裹在 [YS_REVIEW] 标签内）

[YS_REVIEW]
\`\`\`json
{
  "genre": "类型名称",
  "verdict": "PASS | FAIL",
  "matched_signals": ["命中的信号简述1", "信号2"],
  "reason": "判断理由（说明命中了哪些信号，或为什么 PASS）",
  "needs_editor": true
}
\`\`\`
[/YS_REVIEW]

## 判定标准

- **PASS**：文本无上述任何技术问题信号（类型合理写法不算）
- **FAIL**：命中至少 1 个技术问题信号`;

const REVIEWER_USER_TEMPLATE = (text) => `请按审稿步骤审稿以下小说文本，输出 [YS_REVIEW] JSON。

## 待审稿文本

${text}`;

// ============ 第二层 A：Editor prompt（与 editor-observation.ts skill 一致） ============
const EDITOR_SYSTEM_PROMPT = `# SKILL: 编辑观察（Editor Observation）

> 定位: 叙事层"编辑观察"，与症候诊断（P003-P021）正交
> 姿态: 观察者，非诊断器——描述现象，不贴标签，不判决

## 一、核心姿态：编辑，不是诊断器

- **描述现象**，不贴标签（不说"这是 P003"，不说"角色缺乏成长"）
- **说"是什么"和"读者可能如何感受"**，不说"应该改"
- **先推断作者意图**，再观察现象——符合意图的现象是风格特征，不是问题
- **必须看优点**——strengths 必填，编辑不只看问题
- **类型感知**——用文本所属类型的标准观察

## 二、意图层（关键）

先推测作者想做什么（possible_intent），再观察现象。
- aligned（符合意图）→ 观察是"风格特征"，visibility 通常低
- against（违背意图）→ 观察是"真实问题"，visibility 较高
- unclear（不明）→ 观察中性呈现，交给作者判断

**意图优先级规则**（意图不能覆盖一切）：
事实一致性 > 角色行为逻辑 > 作者意图 > 风格偏好

## 三、硬限制（违反则输出无效）

**禁止判决句**（评价/命令）：
- ❌ "角色缺乏成长"（评价）
- ❌ "节奏拖沓"（评价）
- ❌ "应该增加冲突"（命令）

**强制现象句**（描述）：
- ✅ "角色行为变化主要由外部事件推动，主动选择场景较少"（现象）
- ✅ "前半部分事件推进速度较慢，信息变化集中在后段"（现象）

## 四、观察维度（9 个）

1. character_agency 角色主动性
2. character_depth 角色立体度
3. pacing_control 节奏控制
4. conflict_dynamics 冲突动态
5. narrative_turn 转折处理
6. theme_expression 主题表达
7. plot_mechanics 情节机制
8. world_consistency 世界一致性
9. dialogue_dynamics 对话动态

**至少观察 3 个维度**，不强求全覆盖。
**不报告表达层技术问题**（情绪标签/句式单一/描写堆砌等），那些由诊断系统处理。

## 五、观察可见度（不用 L1/L2/L3）

- subtle：微妙——轻微现象，读者可能未察觉
- moderate：中等——明显现象，影响阅读体验
- pronounced：显著——强烈现象，严重影响阅读体验

## 六、输出格式（JSON，包裹在 [YS_EDITOR] 标签内）

[YS_EDITOR]
{
  "possible_intent": "作者可能想做什么（推测，不是确定判断）",
  "intent_confidence": "low|moderate|high",
  "observations": [
    {
      "dimension": "维度ID",
      "dimension_name": "维度中文名",
      "phenomenon": "现象描述（不评判对错，不判决，不命令）",
      "evidence": ["原文片段1（5-20字）", "原文片段2"],
      "reader_impact": "读者可能如何感受",
      "observation_visibility": "subtle|moderate|pronounced",
      "intent_alignment": "aligned|against|unclear"
    }
  ],
  "overall_impression": "整体印象（描述文本特质，不评判好坏）",
  "strengths": ["优点1", "优点2"]
}
[/YS_EDITOR]`;

const EDITOR_USER_TEMPLATE = (text) => `请对以下小说文本做编辑观察，输出 [YS_EDITOR] JSON。

## 待观察文本

${text}`;

// ============ 第二层 B：Diagnosis prompt（复用 V2-方向2） ============
const DIAGNOSIS_SYSTEM_PROMPT = `# SKILL: 写作问题→症候 ID 映射表

> 定位: 你已凭认知锚点识别出写作问题后，用此表为问题标注症候 ID。

## 映射表

| 症候 ID | 问题类型关键词 | 一句话描述 |
|---------|--------------|-----------|
| P003 | 情绪词替代描写 | 用"愤怒/悲伤/害怕"等词直接告知情绪，无具体感官细节 |
| P004 | 设定信息旁白交代 | 世界观/背景以说明书方式直接陈述，非嵌在场景中 |
| P005 | 视角越界 | 写了当前视角角色看不到/听不到/不知道的信息 |
| P006 | 叙事停滞无推进 | 连续多段无新事件/新冲突/新信息，故事原地打转 |
| P007 | 句式结构重复 | 连续多句相同句式结构，缺乏长短/节奏变化 |
| P008 | 描写密度过高 | 修饰词堆砌，有效信息被稀释，读者费力抓核心 |
| P009 | 角色无驱动力 | 角色行为缺乏动机，换角色剧情依然成立 |
| P013 | 开篇无钩子 | 前300字无冲突/悬念/反常，读者3秒内流失 |

## 严重度三维标定

- L1 轻微: 局部/不影响理解/改几句即可
- L2 重要: 整章多处出现/打断阅读节奏/需调整段落
- L3 严重: 贯穿全文/直接导致读不下去/要重写

## 输出格式

[YS_DIAGNOSIS]
{
  "syndromes": [
    {
      "syndrome_id": "P0XX",
      "name": "症候名称",
      "severity": "L1|L2|L3",
      "evidence": "原文片段（5-20字）",
      "explanation": "为什么这是问题（一句话）"
    }
  ],
  "suggested_actions": ["A0XX"],
  "confidence": 0.0-1.0,
  "feedback_summary": "总体诊断摘要"
}
[/YS_DIAGNOSIS]`;

const DIAGNOSIS_USER_TEMPLATE = (text, genre, matchedSignals) => `审稿人已判定此文本"存在写作技术问题"（FAIL）。

**文本类型**: ${genre}
**审稿人命中的信号**: ${matchedSignals ? matchedSignals.join('；') : '未提供'}

请诊断具体问题。

## 待诊断文本

${text}`;

// ============ 通用 API 调用 ============
async function callLLM(systemPrompt, userPrompt, maxTokens = 2000) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: maxTokens,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============ 解析函数 ============
function parseJsonLenient(jsonStr) {
  try {
    return JSON.parse(jsonStr);
  } catch (originalError) {
    const fixed = jsonStr.replace(/[\u201C\u201D]/g, '"');
    if (fixed === jsonStr) {
      throw originalError;
    }
    return JSON.parse(fixed);
  }
}

function parseTagged(content, tag) {
  const startTag = `[YS_${tag}]`;
  const endTag = `[/YS_${tag}]`;
  let match = content.match(new RegExp(`\\${startTag}([\\s\\S]*?)\\${endTag}`));
  if (!match) {
    match = content.match(new RegExp(`\\${startTag}([\\s\\S]*?)$`));
  }
  if (!match) return { parsed: false, raw: content };

  let jsonStr = match[1].trim();
  jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');

  try {
    return { parsed: true, json: parseJsonLenient(jsonStr), raw: content };
  } catch (e) {
    return { parsed: false, error: e.message, raw: content };
  }
}

const parseReview = (content) => parseTagged(content, 'REVIEW');
const parseEditor = (content) => parseTagged(content, 'EDITOR');
const parseDiagnosis = (content) => parseTagged(content, 'DIAGNOSIS');

// ============ 主流程 ============
async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  三层联动 smoke test：Reviewer → Editor / Diagnosis');
  console.log('  模型: ' + MODEL);
  console.log('  流程: Reviewer 判 PASS/FAIL');
  console.log('        PASS+needs_editor=true → Editor');
  console.log('        FAIL → Diagnosis');
  console.log('═══════════════════════════════════════════════════\n');

  const results = [];

  for (const textMeta of TEXTS) {
    console.log(`\n▶ 测试 ${textMeta.id}: ${textMeta.name}（${textMeta.style}/${textMeta.length}/${textMeta.errorDensity}密度）`);

    const result = {
      textId: textMeta.id,
      textName: textMeta.name,
      style: textMeta.style,
      errorDensity: textMeta.errorDensity,
    };

    const text = TEXT_MAP[textMeta.id];

    // ---- 第一层：Reviewer ----
    process.stdout.write('  [层1] Reviewer 评估...');
    const t0 = Date.now();
    try {
      const reviewContent = await callLLM(REVIEWER_SYSTEM_PROMPT, REVIEWER_USER_TEMPLATE(text), 800);
      const elapsed1 = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(` 完成 (${elapsed1}s)\n`);

      const reviewParsed = parseReview(reviewContent);
      result.reviewParsed = reviewParsed.parsed;
      result.reviewRaw = reviewContent;

      if (!reviewParsed.parsed) {
        result.error = 'Reviewer 解析失败: ' + (reviewParsed.error || '未知');
        console.log(`  [层1] ✗ 解析失败: ${result.error}`);
        results.push(result);
        continue;
      }

      const review = reviewParsed.json;
      result.genre = review.genre;
      result.verdict = review.verdict;
      result.matchedSignals = review.matched_signals || [];
      result.needsEditor = review.needs_editor;
      result.reviewReason = review.reason;

      console.log(`  [层1] 类型: ${review.genre} | 判定: ${review.verdict} | needs_editor: ${review.needs_editor}`);
      if (result.matchedSignals.length > 0) {
        console.log(`  [层1] 命中信号: ${result.matchedSignals.length} 条`);
        for (const sig of result.matchedSignals) {
          console.log(`         - ${sig}`);
        }
      }

      // ---- 路由 ----
      if (review.verdict === 'PASS') {
        if (review.needs_editor) {
          // ---- 第二层 A：Editor ----
          process.stdout.write('  [层2] Editor 观察...');
          const t1 = Date.now();
          const editorContent = await callLLM(EDITOR_SYSTEM_PROMPT, EDITOR_USER_TEMPLATE(text), 2500);
          const elapsed2 = ((Date.now() - t1) / 1000).toFixed(1);
          process.stdout.write(` 完成 (${elapsed2}s)\n`);

          const editorParsed = parseEditor(editorContent);
          result.editorParsed = editorParsed.parsed;
          result.editorRaw = editorContent;
          result.route = 'Editor';

          if (!editorParsed.parsed) {
            result.error = 'Editor 解析失败: ' + (editorParsed.error || '未知');
            console.log(`  [层2] ✗ 解析失败: ${result.error}`);
            results.push(result);
            continue;
          }

          const editor = editorParsed.json;
          result.editorObservations = editor.observations?.length || 0;
          result.editorStrengths = editor.strengths?.length || 0;
          result.editorIntent = editor.possible_intent;

          console.log(`  [层2] 解析: ✓`);
          console.log(`  [层2] 观察维度: ${result.editorObservations} 个`);
          console.log(`  [层2] 优点: ${result.editorStrengths} 条`);
          console.log(`  [层2] 意图: ${(editor.possible_intent || '').substring(0, 80)}`);

          // 硬限制检查：检测判决词
          const DANGEROUS_WORDS = ['应该', '必须', '务必', '重写', '糟糕', '拖沓', '平庸', '缺陷'];
          let verdictViolations = 0;
          for (const obs of editor.observations || []) {
            for (const field of ['phenomenon', 'reader_impact']) {
              for (const word of DANGEROUS_WORDS) {
                if ((obs[field] || '').includes(word)) {
                  verdictViolations++;
                  console.log(`  [层2] ⚠ 硬限制违规: ${obs.dimension}.${field} 含 "${word}"`);
                }
              }
            }
          }
          result.editorHardLimitViolations = verdictViolations;
          if (verdictViolations === 0) {
            console.log(`  [层2] 硬限制: ✓ 无违规`);
          }
        } else {
          console.log(`  [层2] 跳过（PASS + needs_editor=false）`);
          result.route = 'Skipped';
        }
      } else {
        // ---- 第二层 B：Diagnosis ----
        process.stdout.write('  [层2] Diagnosis 诊断...');
        const t1 = Date.now();
        const diagContent = await callLLM(
          DIAGNOSIS_SYSTEM_PROMPT,
          DIAGNOSIS_USER_TEMPLATE(text, review.genre || '未知', result.matchedSignals),
          3000,
        );
        const elapsed2 = ((Date.now() - t1) / 1000).toFixed(1);
        process.stdout.write(` 完成 (${elapsed2}s)\n`);

        const diagParsed = parseDiagnosis(diagContent);
        result.diagParsed = diagParsed.parsed;
        result.diagRaw = diagContent;
        result.route = 'Diagnosis';

        if (!diagParsed.parsed) {
          result.error = 'Diagnosis 解析失败: ' + (diagParsed.error || '未知');
          console.log(`  [层2] ✗ 解析失败: ${result.error}`);
          results.push(result);
          continue;
        }

        const syndromes = diagParsed.json.syndromes || [];
        result.syndromes = syndromes;
        result.totalProblems = syndromes.length;
        result.feedbackSummary = diagParsed.json.feedback_summary;
        result.confidence = diagParsed.json.confidence;

        console.log(`  [层2] 解析: ✓`);
        console.log(`  [层2] 问题数: ${result.totalProblems}`);
        if (syndromes.length > 0) {
          const ids = syndromes.map(s => `${s.syndrome_id}(${s.severity})`);
          console.log(`  [层2] ID: ${ids.join(', ')}`);
        }
        console.log(`  [层2] 摘要: ${(result.feedbackSummary || '').substring(0, 100)}`);
      }

    } catch (e) {
      console.log(` 失败: ${e.message}`);
      result.error = e.message;
    }

    results.push(result);
  }

  // ============ 汇总 ============
  console.log('\n\n');
  console.log('═══════════════════════════════════════════════════');
  console.log('  三层联动汇总');
  console.log('═══════════════════════════════════════════════════\n');

  console.log('【路由分布】');
  const routeCount = {};
  for (const r of results) {
    const route = r.route || 'Error';
    routeCount[route] = (routeCount[route] || 0) + 1;
  }
  for (const [route, count] of Object.entries(routeCount)) {
    console.log(`  ${route}: ${count} 篇`);
  }

  console.log('\n【第一层 Reviewer 判定】');
  for (const r of results) {
    if (r.verdict) {
      const sigCount = r.matchedSignals?.length || 0;
      console.log(`  文本 ${r.textId} ${r.textName}（${r.style}）: ${r.verdict}（${sigCount} 信号）→ ${r.route}`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ Reviewer 失败`);
    }
  }

  console.log('\n【第二层结果】');
  for (const r of results) {
    if (r.route === 'Editor') {
      const hardLimit = r.editorHardLimitViolations === 0 ? '✓' : `⚠ ${r.editorHardLimitViolations}违规`;
      console.log(`  文本 ${r.textId} ${r.textName}: Editor ${r.editorObservations}观察 + ${r.editorStrengths}优点（硬限制${hardLimit}）`);
    } else if (r.route === 'Diagnosis') {
      console.log(`  文本 ${r.textId} ${r.textName}: Diagnosis ${r.totalProblems}问题`);
    } else if (r.route === 'Skipped') {
      console.log(`  文本 ${r.textId} ${r.textName}: 跳过（PASS 无 Editor）`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ 失败`);
    }
  }

  // 解析成功率
  const parsed = results.filter(r => r.reviewParsed);
  const parseRate = (parsed.length / results.length * 100).toFixed(1);
  console.log(`\n【解析成功率】Reviewer: ${parsed.length}/${results.length} (${parseRate}%)`);

  // 保存结果
  const resultPath = 'scripts/smoke-test-three-layer-result.json';
  fs.writeFileSync(resultPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n完整结果已保存: ${resultPath}`);
}

main().catch(e => {
  console.error('主流程异常:', e);
  process.exit(1);
});

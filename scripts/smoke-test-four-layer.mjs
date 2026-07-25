// 四层联动 smoke test：Reviewer → Editor/Diagnosis → Teacher
// 验证 P4-007 + P4-008 批 4+5+6a 的完整三层 Agent 架构 + Teacher 持久化逻辑
//
// 流程：
//   1. Reviewer LLM 判 PASS/FAIL
//   2. PASS + needs_editor=true → Editor LLM（输出 [YS_EDITOR]）
//   3. FAIL → Diagnosis LLM（输出 [YS_DIAGNOSIS]）
//   4. 条件触发 Teacher LLM（输出 [YS_TEACHER]）——校准触发阈值
//
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-four-layer.mjs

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

// ============ 触发阈值（待校准）============
// 当前生产配置（TEACHER_GATE）：
//   EDITOR_PRONOUNCED_THRESHOLD = 1
//   EDITOR_AGAINST_THRESHOLD = 2
//   DIAGNOSIS_SYNDROME_COUNT_THRESHOLD = 3
// 本 smoke test 目标：用真实数据校准这些阈值是否合理
const TEACHER_GATE = {
  EDITOR_PRONOUNCED_THRESHOLD: 1,
  EDITOR_AGAINST_THRESHOLD: 2,
  DIAGNOSIS_SYNDROME_COUNT_THRESHOLD: 3,
};

function shouldTriggerTeacherForEditor(observations) {
  const pronouncedCount = observations.filter(o => o.observation_visibility === 'pronounced').length;
  const againstCount = observations.filter(o => o.intent_alignment === 'against').length;
  return {
    triggered: pronouncedCount >= TEACHER_GATE.EDITOR_PRONOUNCED_THRESHOLD || againstCount >= TEACHER_GATE.EDITOR_AGAINST_THRESHOLD,
    pronouncedCount,
    againstCount,
  };
}

function shouldTriggerTeacherForDiagnosis(syndromes) {
  const hasL2Plus = syndromes.some(s => s.severity === 'L2' || s.severity === 'L3');
  return {
    triggered: hasL2Plus || syndromes.length >= TEACHER_GATE.DIAGNOSIS_SYNDROME_COUNT_THRESHOLD,
    hasL2Plus,
    syndromeCount: syndromes.length,
  };
}

// ============ 第一层：Reviewer prompt ============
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

// ============ 第二层 A：Editor prompt ============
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

// ============ 第二层 B：Diagnosis prompt ============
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

// ============ 第三层：Teacher prompt（与 teacher.ts skill 一致） ============
const TEACHER_SYSTEM_PROMPT = `# SKILL: 教学决策（Teacher Decision）

> 定位: 三层架构第三层——教学决策
> 姿态: 教练，不是评判器——根据 Editor/Diagnosis 输出决定教学动作
> 触发: 代码层条件触发（不是默认动作）

## 一、核心姿态

- **诊断不是默认动作，教学也不是默认动作**——先判断是否需要教学
- **输入感知**：Editor observation（叙事层）或 Diagnosis syndromes（技术层）
- **教学决策四档**：encourage / guide / train / defer
- **不总是布置任务**：encourage/defer 不布置任务，只给自然语言反馈

## 二、教学决策四档

| decision | 触发条件 | training_task |
|---|---|---|
| encourage | Editor 观察 visibility 全 subtle + 无 against | 省略 |
| guide | Editor 观察 moderate + 部分 against | 必填 |
| train | Diagnosis 命中 L2+ 症候 | 必填 |
| defer | 文本太短/学员在 N0/状态不适合教学 | 省略 |

## 三、training_task 结构（guide/train 必填，encourage/defer 省略）

| 字段 | 类型 | 说明 |
|---|---|---|
| target_syndrome_id | string\|null | Diagnosis 分支填症候 ID，Editor 分支 null |
| target_dimension | string\|null | Editor 分支填维度 ID，Diagnosis 分支 null |
| task_type | "rewrite"\|"analyze"\|"compare"\|"generate" | 任务类型 |
| task_description | string | 具体任务描述（学员能直接理解执行）|
| difficulty | "easy"\|"medium"\|"hard" | 难度 |
| evaluation_criteria | string[] | 评估标准（可量化）|

## 四、一致性约束（硬限制）

- encourage + training_task 存在 → 警告
- defer + training_task 存在 → 警告
- guide + training_task 缺失 → 错误
- train + training_task 缺失 → 错误

## 五、判决词检测（硬限制）

natural_language 中禁止：
- 命令式（应该/必须/务必/务必/请）
- 评价式（糟糕/拖沓/平庸/缺陷/失败/烂/差/不行）
- 综合评价（ rewrite/重写）

允许：描述性语言（"注意X"/"X 是常见现象"/"可以尝试Y"）

## 六、症候 ID 泄漏检测

natural_language 中禁止出现 P0xx 编号（如 P003）。症候只出现在 training_task.target_syndrome_id。

## 七、输出格式（JSON，包裹在 [YS_TEACHER] 标签内）

[YS_TEACHER]
{
  "teaching_decision": "encourage|guide|train|defer",
  "teaching_reason": "为什么做这个决策（一句话，不暴露内部逻辑）",
  "natural_language": "给学员的自然语言反馈（不含 P0xx 编号，不含判决词）",
  "training_task": {
    "target_syndrome_id": "P0XX 或 null",
    "target_dimension": "维度ID 或 null",
    "task_type": "rewrite|analyze|compare|generate",
    "task_description": "具体任务描述",
    "difficulty": "easy|medium|hard",
    "evaluation_criteria": ["标准1", "标准2"]
  }
}
[/YS_TEACHER]

## 八、决策原则

1. **宁可 encourage 也不过度教学**——低问题密度文本优先鼓励
2. **guide 用于叙事层问题**——Editor 观察有 moderate/pronounced 或 against 时
3. **train 用于技术层问题**——Diagnosis 命中 L2+ 症候时
4. **defer 用于状态不适合**——文本太短/学员新手期/无有效输入时
5. **natural_language 必须友好具体**——不空泛表扬，不命令指责`;

const TEACHER_USER_TEMPLATE_EDITOR = (editorJson, text) => `请基于以下编辑观察做教学决策，输出 [YS_TEACHER] JSON。

## 编辑观察

${JSON.stringify(editorJson, null, 2)}

## 待观察文本

${text}`;

const TEACHER_USER_TEMPLATE_DIAGNOSIS = (diagnosisJson, text) => `请基于以下诊断结果做教学决策，输出 [YS_TEACHER] JSON。

## 诊断结果

${JSON.stringify(diagnosisJson, null, 2)}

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
const parseTeacher = (content) => parseTagged(content, 'TEACHER');

// ============ Teacher 硬限制检查 ============
const TEACHER_DANGEROUS_WORDS = ['应该', '必须', '务必', '请', '糟糕', '拖沓', '平庸', '缺陷', '失败', '烂', '差', '不行', '重写', 'rewrite'];
const SYNDROME_ID_PATTERN = /P0\d{2}/;

function checkTeacherHardLimits(teacher) {
  const violations = [];
  const nl = teacher.natural_language || '';

  // 判决词检测
  for (const word of TEACHER_DANGEROUS_WORDS) {
    if (nl.includes(word)) {
      violations.push({ type: 'verdict_word', word, field: 'natural_language' });
    }
  }

  // 症候 ID 泄漏检测
  const syndromeMatches = nl.match(SYNDROME_ID_PATTERN);
  if (syndromeMatches) {
    violations.push({ type: 'syndrome_leak', matches: syndromeMatches, field: 'natural_language' });
  }

  // 一致性检测
  const decision = teacher.teaching_decision;
  const hasTask = !!teacher.training_task;
  if ((decision === 'encourage' || decision === 'defer') && hasTask) {
    violations.push({ type: 'consistency', detail: `${decision} 不应有 training_task` });
  }
  if ((decision === 'guide' || decision === 'train') && !hasTask) {
    violations.push({ type: 'consistency', detail: `${decision} 必须有 training_task` });
  }

  return violations;
}

// ============ 主流程 ============
async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  四层联动 smoke test：Reviewer → Editor/Diagnosis → Teacher');
  console.log('  模型: ' + MODEL);
  console.log('  流程: Reviewer 判 PASS/FAIL');
  console.log('        PASS+needs_editor=true → Editor → 条件触发 Teacher');
  console.log('        FAIL → Diagnosis → 条件触发 Teacher');
  console.log('  阈值: pronounced>=' + TEACHER_GATE.EDITOR_PRONOUNCED_THRESHOLD + ' / against>=' + TEACHER_GATE.EDITOR_AGAINST_THRESHOLD + ' / L2+ 或症候>=' + TEACHER_GATE.DIAGNOSIS_SYNDROME_COUNT_THRESHOLD);
  console.log('═══════════════════════════════════════════════════\n');

  const results = [];
  let totalApiCalls = 0;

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
      totalApiCalls++;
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
      }

      // ---- 路由 ----
      if (review.verdict === 'PASS') {
        if (review.needs_editor) {
          // ---- 第二层 A：Editor ----
          process.stdout.write('  [层2] Editor 观察...');
          const t1 = Date.now();
          const editorContent = await callLLM(EDITOR_SYSTEM_PROMPT, EDITOR_USER_TEMPLATE(text), 2500);
          totalApiCalls++;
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
          result.editorObservationDetails = editor.observations || [];

          console.log(`  [层2] 观察维度: ${result.editorObservations} 个, 优点: ${result.editorStrengths} 条`);

          // Teacher 触发判断
          const teacherGate = shouldTriggerTeacherForEditor(editor.observations || []);
          result.teacherGateCheck = teacherGate;
          console.log(`  [层3] 触发检查: pronounced=${teacherGate.pronouncedCount}(阈值${TEACHER_GATE.EDITOR_PRONOUNCED_THRESHOLD}) / against=${teacherGate.againstCount}(阈值${TEACHER_GATE.EDITOR_AGAINST_THRESHOLD}) → ${teacherGate.triggered ? '触发' : '不触发'}`);

          if (teacherGate.triggered) {
            // ---- 第三层：Teacher（Editor 分支）----
            process.stdout.write('  [层3] Teacher 决策...');
            const t2 = Date.now();
            const teacherContent = await callLLM(
              TEACHER_SYSTEM_PROMPT,
              TEACHER_USER_TEMPLATE_EDITOR(editor, text),
              2000,
            );
            totalApiCalls++;
            const elapsed3 = ((Date.now() - t2) / 1000).toFixed(1);
            process.stdout.write(` 完成 (${elapsed3}s)\n`);

            const teacherParsed = parseTeacher(teacherContent);
            result.teacherParsed = teacherParsed.parsed;
            result.teacherRaw = teacherContent;
            result.teacherSource = 'editor';

            if (teacherParsed.parsed) {
              const teacher = teacherParsed.json;
              result.teacherDecision = teacher.teaching_decision;
              result.teacherReason = teacher.teaching_reason;
              result.teacherNaturalLanguage = teacher.natural_language;
              result.teacherTask = teacher.training_task || null;

              // 硬限制检查
              const violations = checkTeacherHardLimits(teacher);
              result.teacherHardLimitViolations = violations;
              console.log(`  [层3] 决策: ${teacher.teaching_decision} | 硬限制: ${violations.length === 0 ? '✓' : violations.length + '违规'}`);
              if (teacher.training_task) {
                console.log(`  [层3] 任务: ${teacher.training_task.task_type}/${teacher.training_task.difficulty}`);
              }
            } else {
              console.log(`  [层3] ✗ 解析失败: ${teacherParsed.error}`);
            }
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
        totalApiCalls++;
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
        result.diagSuggestedActions = diagParsed.json.suggested_actions;

        console.log(`  [层2] 问题数: ${result.totalProblems}`);
        if (syndromes.length > 0) {
          const ids = syndromes.map(s => `${s.syndrome_id}(${s.severity})`);
          console.log(`  [层2] ID: ${ids.join(', ')}`);
        }

        // Teacher 触发判断
        const teacherGate = shouldTriggerTeacherForDiagnosis(syndromes);
        result.teacherGateCheck = teacherGate;
        console.log(`  [层3] 触发检查: L2+=${teacherGate.hasL2Plus} / 症候数=${teacherGate.syndromeCount}(阈值${TEACHER_GATE.DIAGNOSIS_SYNDROME_COUNT_THRESHOLD}) → ${teacherGate.triggered ? '触发' : '不触发'}`);

        if (teacherGate.triggered) {
          // ---- 第三层：Teacher（Diagnosis 分支）----
          process.stdout.write('  [层3] Teacher 决策...');
          const t2 = Date.now();
          const teacherContent = await callLLM(
            TEACHER_SYSTEM_PROMPT,
            TEACHER_USER_TEMPLATE_DIAGNOSIS({
              syndromes,
              suggested_actions: diagParsed.json.suggested_actions,
              confidence: diagParsed.json.confidence,
              feedback_summary: diagParsed.json.feedback_summary,
            }, text),
            2000,
          );
          totalApiCalls++;
          const elapsed3 = ((Date.now() - t2) / 1000).toFixed(1);
          process.stdout.write(` 完成 (${elapsed3}s)\n`);

          const teacherParsed = parseTeacher(teacherContent);
          result.teacherParsed = teacherParsed.parsed;
          result.teacherRaw = teacherContent;
          result.teacherSource = 'diagnosis';

          if (teacherParsed.parsed) {
            const teacher = teacherParsed.json;
            result.teacherDecision = teacher.teaching_decision;
            result.teacherReason = teacher.teaching_reason;
            result.teacherNaturalLanguage = teacher.natural_language;
            result.teacherTask = teacher.training_task || null;

            const violations = checkTeacherHardLimits(teacher);
            result.teacherHardLimitViolations = violations;
            console.log(`  [层3] 决策: ${teacher.teaching_decision} | 硬限制: ${violations.length === 0 ? '✓' : violations.length + '违规'}`);
            if (teacher.training_task) {
              console.log(`  [层3] 任务: ${teacher.training_task.task_type}/${teacher.training_task.difficulty} → ${teacher.training_task.target_syndrome_id || teacher.training_task.target_dimension}`);
            }
          } else {
            console.log(`  [层3] ✗ 解析失败: ${teacherParsed.error}`);
          }
        }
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
  console.log('  四层联动汇总');
  console.log('═══════════════════════════════════════════════════\n');

  console.log(`API 总调用次数: ${totalApiCalls}\n`);

  console.log('【路由分布】');
  const routeCount = {};
  for (const r of results) {
    const route = r.route || 'Error';
    routeCount[route] = (routeCount[route] || 0) + 1;
  }
  for (const [route, count] of Object.entries(routeCount)) {
    console.log(`  ${route}: ${count} 篇`);
  }

  console.log('\n【三层完整结果】');
  for (const r of results) {
    console.log(`\n  文本 ${r.textId} ${r.textName}（${r.style}）`);
    console.log(`    [层1] ${r.verdict}（${r.matchedSignals?.length || 0} 信号）→ ${r.route}`);
    if (r.route === 'Editor') {
      console.log(`    [层2] Editor: ${r.editorObservations} 观察 + ${r.editorStrengths} 优点`);
    } else if (r.route === 'Diagnosis') {
      console.log(`    [层2] Diagnosis: ${r.totalProblems} 问题`);
    }
    if (r.teacherGateCheck) {
      const gate = r.teacherGateCheck;
      if (r.route === 'Editor') {
        console.log(`    [层3] 触发检查: pronounced=${gate.pronouncedCount}/against=${gate.againstCount} → ${gate.triggered ? '触发' : '跳过'}`);
      } else if (r.route === 'Diagnosis') {
        console.log(`    [层3] 触发检查: L2+=${gate.hasL2Plus}/症候数=${gate.syndromeCount} → ${gate.triggered ? '触发' : '跳过'}`);
      }
    }
    if (r.teacherDecision) {
      const hardLimit = r.teacherHardLimitViolations?.length === 0 ? '✓' : `${r.teacherHardLimitViolations.length}违规`;
      console.log(`    [层3] Teacher: ${r.teacherDecision}（${hardLimit}）`);
      if (r.teacherTask) {
        console.log(`           任务: ${r.teacherTask.task_type}/${r.teacherTask.difficulty}`);
      }
    }
  }

  // 解析成功率
  console.log('\n【解析成功率】');
  const reviewParsed = results.filter(r => r.reviewParsed);
  console.log(`  Reviewer: ${reviewParsed.length}/${results.length}`);
  const editorResults = results.filter(r => r.route === 'Editor');
  const editorParsed = editorResults.filter(r => r.editorParsed);
  console.log(`  Editor: ${editorParsed.length}/${editorResults.length}`);
  const diagResults = results.filter(r => r.route === 'Diagnosis');
  const diagParsed = diagResults.filter(r => r.diagParsed);
  console.log(`  Diagnosis: ${diagParsed.length}/${diagResults.length}`);
  const teacherTriggered = results.filter(r => r.teacherGateCheck?.triggered);
  const teacherParsed = teacherTriggered.filter(r => r.teacherParsed);
  console.log(`  Teacher: ${teacherParsed.length}/${teacherTriggered.length}（触发 ${teacherTriggered.length} 次）`);

  // 触发阈值校准分析
  console.log('\n【触发阈值校准分析】');
  console.log('  Editor 分支（pronounced>=1 或 against>=2）:');
  for (const r of editorResults) {
    if (r.teacherGateCheck) {
      const g = r.teacherGateCheck;
      console.log(`    文本 ${r.textId}: pronounced=${g.pronouncedCount} against=${g.againstCount} → ${g.triggered ? '触发' : '未触发'}`);
    }
  }
  console.log('  Diagnosis 分支（L2+ 或症候数>=3）:');
  for (const r of diagResults) {
    if (r.teacherGateCheck) {
      const g = r.teacherGateCheck;
      console.log(`    文本 ${r.textId}: L2+=${g.hasL2Plus} 症候数=${g.syndromeCount} → ${g.triggered ? '触发' : '未触发'}`);
    }
  }

  // 决策分布
  console.log('\n【Teacher 决策分布】');
  const decisionCount = {};
  for (const r of results) {
    if (r.teacherDecision) {
      decisionCount[r.teacherDecision] = (decisionCount[r.teacherDecision] || 0) + 1;
    }
  }
  for (const [d, c] of Object.entries(decisionCount)) {
    console.log(`  ${d}: ${c}`);
  }
  const noTaskCount = results.filter(r => r.teacherDecision && !r.teacherTask).length;
  console.log(`  (无 training_task: ${noTaskCount})`);

  // 硬限制违规统计
  console.log('\n【硬限制违规统计】');
  let totalViolations = 0;
  for (const r of results) {
    if (r.teacherHardLimitViolations?.length > 0) {
      totalViolations += r.teacherHardLimitViolations.length;
      console.log(`  文本 ${r.textId}: ${r.teacherHardLimitViolations.length} 违规`);
      for (const v of r.teacherHardLimitViolations) {
        console.log(`    - ${v.type}: ${v.word || v.matches || v.detail}`);
      }
    }
  }
  console.log(`  总计: ${totalViolations} 违规`);

  // 保存结果
  const resultPath = 'scripts/smoke-test-four-layer-result.json';
  fs.writeFileSync(resultPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n完整结果已保存: ${resultPath}`);
}

main().catch(e => {
  console.error('主流程异常:', e);
  process.exit(1);
});

// V2-方向2 测试：收紧审稿标准（技术问题也算 FAIL）
// 核心变更：第一层审稿人加入"写作技术问题信号清单"
//   - 不再只看"是否影响读者体验"，还看"是否有明显写作技术问题"
//   - 技术问题即使不影响阅读体验，也应该 FAIL
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-v2d2.mjs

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

// ============ 第一层：审稿人评估 prompt（收紧版） ============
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
  "reason": "判断理由（说明命中了哪些信号，或为什么 PASS）"
}
\`\`\`
[/YS_REVIEW]

## 判定标准

- **PASS**：文本无上述任何技术问题信号（类型合理写法不算）
- **FAIL**：命中至少 1 个技术问题信号`;

const REVIEWER_USER_TEMPLATE = (text) => `请审稿以下小说文本，检查是否存在写作技术问题信号。

## 审稿步骤

1. 判断文本类型
2. 用该类型标准衡量
3. 逐条检查"写作技术问题信号清单"
4. 命中任意一条 → FAIL；全部未命中 → PASS

## 待审稿文本

${text}`;

// ============ 第二层：诊断 prompt（复用 V2） ============
const L1_PROMPT = `# SKILL: 核心铁三角

你是一名写作教练。你的职责是诊断学员写作内容中的问题。

# SKILL: 写作认知锚点

> 来源: P4 批 5 新增
> 定位: 认知参考，非诊断标准

## 一、好写作锚点

以下锚点是"好写作"的认知方向，供判断时参考。不是必须逐条检查的清单——
用你的判断力识别问题，识别后用症候 ID 到参考库取教学资源。

### 硬锚点（可自行检测的信号）
- 视角契约: 每场景有明确的感知者；无全知越界
- 冲突密度: 主角有"想要但得不到"；连续无冲突不超过 3 章
- 信息投喂: 设定嵌在场景/对话中，非说明书式陈述
- 情绪具象: 情绪词后有具体神态/动作，不只贴标签

### 软锚点（需引导追问的维度）
- 核心矛盾: 世界观有不可调和的冲突 + 迫使共存的限制
- 角色动机: 主要角色有立场 + 底线 + 核心欲望
- 悬念链: 核心悬念贯穿；章末有钩子；揭晓后有新悬念
- 因果链: 每个情节点可追溯到核心冲突

## 二、教学姿态

- 症候定义是参考认知，不是诊断教条。你凭自身能力识别写作问题，识别后用症候 ID 到参考库取教学资源
- surface 层问题（情绪标签/语言堆砌/句式单一等）可自行判断，无需对照定义
- structural/fatal 层问题（视角/信息/角色/节奏）误判代价高，优先用硬信号佐证，涉及作者意图时用追问替代判定
- 次要人物的正常描写（如"开心地说"）不应识别为问题——问题在于"是否全程只有标签"，不在于"是否用了标签"

## 三、干预时机

1. fatal（角色动机缺失）> structural（视角/信息/节奏）> surface（情绪/语言/句式）
2. 单次只反馈优先级最高的 1 个问题
3. 学员主动提问 > 系统诊断触发——学员问什么先答什么
4. 结构层问题先反思再建议；描写层问题可直接示范`;

const L2_PROMPT = `# SKILL: 写作问题→症候 ID 映射表

> 定位: 你已凭认知锚点识别出写作问题后，用此表为问题标注症候 ID。
> 这是"名分"映射，不是诊断标准——你的判断在前，ID 在后。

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
| P010 | 角色无辨识度 | 角色缺乏独特特征，对话/行为可互换 |
| P011 | 对话无区分度 | 对话占过多篇幅且无潜台词、无动作支撑 |
| P012 | 冲突无分量 | 主角不会输/无代价/无后果，读者不紧张 |
| P013 | 开篇无钩子 | 前300字无冲突/悬念/反常，读者3秒内流失 |
| P014 | 结尾仓促/烂尾 | 收束无满足感，机械降神或伏笔不回收 |
| P015 | 高潮执行不到位 | 铺垫做好了但高潮段落无冲击力 |
| P016 | 情节依赖巧合 | 推进靠偶然事件而非角色主动选择 |
| P017 | 伏笔埋设/回收问题 | 伏笔裸露/烂尾/解释式回收 |
| P018 | 角色中途崩坏 | 连载中角色行为偏离前期建立的模式 |
| P019 | 情感反应不真实 | 角色情感与情境不匹配，像开关切换 |
| P020 | 场景切换生硬 | 过渡靠"镜头一转"，无感官/情绪连接 |
| P021 | 关键事件被概括 | 重要时刻被一两句带过，读者来不及感受 |

## 严重度三维标定

- L1 轻微: 局部/不影响理解/改几句即可
- L2 重要: 整章多处出现/打断阅读节奏/需调整段落
- L3 严重: 贯穿全文/直接导致读不下去/要重写

## 诊断输出规范

1. 先凭自然语言描述你识别到的问题（凭你的判断力）
2. 为每个问题标注最匹配的症候 ID
3. 给出严重度（L1/L2/L3）
4. **不限制问题数量**——识别到多少报多少
5. **禁止合并**——每个独立问题单独成条
6. **精准定位**——每个问题必须引用原文片段（5-20字）
7. **判断理由**——每个问题必须说明为什么这是问题
8. **类型感知**——该文本已被审稿人判定为"存在写作技术问题"（FAIL），你只需要识别具体是什么问题。类型合理写法不是问题。
9. **按严重度排序**——从 L3 到 L1 依次报告

## 输出格式

请用以下 JSON 格式输出（包裹在 [YS_DIAGNOSIS] 标签内）:

[YS_DIAGNOSIS]
{
  "syndromes": [
    {
      "syndrome_id": "P0XX",
      "syndrome_name": "症候名称",
      "severity": "L1|L2|L3",
      "evidence": "原文片段（5-20字）",
      "explanation": "为什么这是问题（一句话）",
      "position_description": "在文本中的位置（如：第3段）"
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

// ============ 第一层 API 调用 ============
async function callReviewer(text) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: REVIEWER_SYSTEM_PROMPT },
        { role: 'user', content: REVIEWER_USER_TEMPLATE(text) },
      ],
      temperature: 0.2,
      max_tokens: 800,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Reviewer API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============ 第二层 API 调用 ============
async function callDiagnosis(text, genre, matchedSignals) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: `${L1_PROMPT}\n\n---\n\n${L2_PROMPT}` },
        { role: 'user', content: DIAGNOSIS_USER_TEMPLATE(text, genre, matchedSignals) },
      ],
      temperature: 0.2,
      max_tokens: 3000,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Diagnosis API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============ 解析审稿结果 ============
function parseReview(content) {
  let match = content.match(/\[YS_REVIEW\]([\s\S]*?)\[\/YS_REVIEW\]/);
  if (!match) {
    match = content.match(/\[YS_REVIEW\]([\s\S]*?)$/);
  }
  if (!match) {
    return { parsed: false, raw: content };
  }

  let jsonStr = match[1].trim();
  jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');

  try {
    const json = JSON.parse(jsonStr);
    return { parsed: true, json, raw: content };
  } catch (e) {
    return { parsed: false, error: e.message, raw: content };
  }
}

// ============ 解析诊断结果 ============
function parseDiagnosis(content) {
  let match = content.match(/\[YS_DIAGNOSIS\]([\s\S]*?)\[\/YS_DIAGNOSIS\]/);
  if (!match) {
    match = content.match(/\[YS_DIAGNOSIS\]([\s\S]*?)$/);
  }
  if (!match) {
    return { parsed: false, raw: content };
  }

  let jsonStr = match[1].trim();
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
  console.log('  V2-方向2 测试：收紧审稿标准（技术问题也算 FAIL）');
  console.log('  模型: ' + MODEL);
  console.log('  核心: 第一层加"技术问题信号清单"，命中任意信号即 FAIL');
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

    // ---- 第一层：审稿评估 ----
    process.stdout.write('  [层1] 审稿评估...');
    try {
      const text = TEXT_MAP[textMeta.id];
      const t0 = Date.now();
      const reviewContent = await callReviewer(text);
      const elapsed1 = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(` 完成 (${elapsed1}s)\n`);

      const reviewParsed = parseReview(reviewContent);
      result.reviewParsed = reviewParsed.parsed;
      result.reviewRaw = reviewContent;

      if (!reviewParsed.parsed) {
        result.error = '审稿解析失败: ' + (reviewParsed.error || '未知');
        console.log(`  [层1] ✗ 解析失败: ${result.error}`);
        results.push(result);
        continue;
      }

      const review = reviewParsed.json;
      result.genre = review.genre;
      result.verdict = review.verdict;
      result.matchedSignals = review.matched_signals || [];
      result.reviewReason = review.reason;

      console.log(`  [层1] 类型: ${review.genre} | 判定: ${review.verdict}`);
      if (result.matchedSignals.length > 0) {
        console.log(`  [层1] 命中信号: ${result.matchedSignals.length} 条`);
        for (const sig of result.matchedSignals) {
          console.log(`         - ${sig}`);
        }
      }
      console.log(`  [层1] 理由: ${(review.reason || '').substring(0, 120)}`);

      // ---- PASS 则不进入第二层 ----
      if (review.verdict === 'PASS') {
        console.log(`  [层2] 跳过（PASS 不诊断）`);
        result.diagnosed = false;
        result.syndromes = [];
        result.totalProblems = 0;
        results.push(result);
        continue;
      }

      // ---- 第二层：诊断 ----
      process.stdout.write('  [层2] 诊断...');
      const t1 = Date.now();
      const diagContent = await callDiagnosis(text, review.genre || '未知', result.matchedSignals);
      const elapsed2 = ((Date.now() - t1) / 1000).toFixed(1);
      process.stdout.write(` 完成 (${elapsed2}s)\n`);

      const diagParsed = parseDiagnosis(diagContent);
      result.diagnosisParsed = diagParsed.parsed;
      result.diagnosisRaw = diagContent;
      result.diagnosed = true;

      if (!diagParsed.parsed) {
        result.error = '诊断解析失败: ' + (diagParsed.error || '未知');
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

    } catch (e) {
      console.log(` 失败: ${e.message}`);
      result.error = e.message;
    }

    results.push(result);
  }

  // ============ 汇总 ============
  console.log('\n\n');
  console.log('═══════════════════════════════════════════════════');
  console.log('  V2-方向2 汇总');
  console.log('═══════════════════════════════════════════════════\n');

  console.log('【第一层审稿判定】');
  for (const r of results) {
    if (r.verdict) {
      const sigCount = r.matchedSignals ? r.matchedSignals.length : 0;
      console.log(`  文本 ${r.textId} ${r.textName}（${r.style}）: ${r.verdict}（${sigCount} 条信号）`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ 审稿失败`);
    }
  }

  console.log('\n【第二层诊断结果】');
  for (const r of results) {
    if (r.diagnosed === false) {
      console.log(`  文本 ${r.textId} ${r.textName}: 跳过（PASS）`);
    } else if (r.totalProblems !== undefined) {
      console.log(`  文本 ${r.textId} ${r.textName}: ${r.totalProblems} 个问题`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ 诊断失败`);
    }
  }

  // 保存结果
  const resultPath = 'scripts/smoke-test-v2d2-result.json';
  fs.writeFileSync(resultPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n完整结果已保存: ${resultPath}`);
}

main().catch(e => {
  console.error('主流程异常:', e);
  process.exit(1);
});

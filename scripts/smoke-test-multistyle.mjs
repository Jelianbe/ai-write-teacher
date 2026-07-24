// 批 5+6a 充分冒烟测试 - 批量测试脚本
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-multistyle.mjs

import { TEXTS, TEXT_1_WUXIA, TEXT_2_ROMANCE, TEXT_3_MYSTERY, TEXT_4_FANTASY, TEXT_5_URBAN } from './smoke-test-multistyle-texts.mjs';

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

// ============ L1 prompt: 核心铁三角 + writing-anchors ============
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

// ============ L2 prompt: 问题→ID 映射表（批 6a 验证版） ============
const L2_PROMPT = `# SKILL: 写作问题→症候 ID 映射表

> 定位: 你已凭认知锚点识别出写作问题后，用此表为问题标注症候 ID。
> 这是"名分"映射，不是诊断标准——你的判断在前，ID 在后。

## 使用方法

1. 先凭你的写作判断力识别问题（参考"写作认知锚点"）
2. 用自然语言描述问题
3. 在下表中找到最匹配的 ID，标注在问题描述后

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

1. 先用自然语言描述你识别到的问题（凭你的判断力）
2. 为每个问题标注最匹配的症候 ID
3. 给出严重度（L1/L2/L3）
4. **不限制问题数量**——识别到多少报多少，没有数量上限
5. **禁止合并**——每个独立问题单独成条，即使多个问题出现在同一段
   - 错误示例: "P003+P007: 主角连续情绪词且句式单一"（合并了）
   - 正确示例: 分别列出 P003 一条、P007 一条
6. **精准定位**——每个问题必须引用原文片段（5-20字）
7. **判断理由**——每个问题必须说明为什么这是问题
8. 如果有"看似问题但实际合理"的写法，简要说明
9. **诊断门槛**——只有当问题确实影响读者体验时才报告
   - 如果某写法在类型小说中是常见且合理的（如言情的内心独白、
     悬疑的慢节奏氛围、玄幻的设定交代），不要强行识别为问题
   - 宁可漏报一个边缘问题，不要误报一个合理写法
   - 在诊断前先问自己："这个写法真的是问题吗，还是类型风格？"
10. **按严重度排序**——从 L3 到 L1 依次报告，最严重的问题在最前面
11. **允许"无问题"**——不是每段文本都有问题。如果文本整体合理，
    syndromes 输出空数组 \`\`[]\`\`，在 feedback_summary 中说明"无问题"及理由。
    **不要为了"找够问题"而强行凑数。**

## Few-shot 示例（关键：区分"有问题"和"无问题"）

以下示例展示两种典型情况。注意：很多看起来像问题的写法，在上下文里其实是合理的。

### 示例 1（有问题→正常诊断）

原文："他很愤怒。他很失望。他很困惑。他不知道自己该怎么办。"

诊断：
\`\`\`json
{
  "syndromes": [
    {
      "syndrome_id": "P003",
      "syndrome_name": "情绪标签化",
      "severity": "L2",
      "evidence": "他很愤怒。他很失望。他很困惑",
      "explanation": "连续4句情绪词，无具体神态/动作，读者被'告知'而非'感受到'",
      "position_description": "第7段"
    }
  ],
  "confidence": 0.9,
  "feedback_summary": "情绪标签化：连续情绪词替代具体描写"
}
\`\`\`

### 示例 2（无问题→空诊断，次要人物对话中的情绪副词）

原文：张大妈开心地说："小越回来了啊！吃了没？婶子刚煮了点稀饭，要不要来一碗？"

诊断：
\`\`\`json
{
  "syndromes": [],
  "confidence": 0.95,
  "feedback_summary": "无问题。'开心地说'是次要人物对话的语气提示，对话本身（'吃了没''要不要来一碗'）已承担情绪表达，单个情绪副词不构成情绪标签化。"
}
\`\`\`

### 示例 3（无问题→空诊断，简洁叙事中的情绪压缩）

原文：他很失望，但没说什么。

诊断：
\`\`\`json
{
  "syndromes": [],
  "confidence": 0.9,
  "feedback_summary": "无问题。简洁叙事中的快速过渡，单个情绪词用作情节压缩，前后文若有具体场景支撑则不构成情绪标签化。问题在于'是否全程只有标签'，不在于'是否用了标签'。"
}
\`\`\`

### 示例 4（无问题→空诊断，悬疑类型合理写法）

原文（悬疑氛围铺垫）：雨水拍打着车窗，路灯的光被水痕切成碎片。他已经在这条路上开了两个小时，但仍看不到尽头。

诊断：
\`\`\`json
{
  "syndromes": [],
  "confidence": 0.85,
  "feedback_summary": "无问题。悬疑类型中环境氛围铺垫是合理写法：'雨水拍打车窗''路灯被水痕切碎'是具象描写而非情绪标签；节奏放慢为后续爆发蓄力，不构成节奏停滞。"
}
\`\`\`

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
  "feedback_summary": "总体诊断摘要",
  "reader_impact": "对读者的影响",
  "root_cause_analysis": "根因分析（可选）",
  "next_focus": "下一步关注点（可选）"
}
[/YS_DIAGNOSIS]`;

const USER_PROMPT_TEMPLATE = (text) => `请诊断以下小说内容，识别其中的写作问题。

## 诊断要求

1. 先凭你的写作判断力识别问题（参考"写作认知锚点"）
2. 用自然语言描述问题，再用映射表标注症候 ID
3. **不限制问题数量**——识别到多少报多少
4. **禁止合并**——每个独立问题单独成条
5. **精准定位**——每个问题必须引用原文片段（5-20字）
6. **判断理由**——每个问题必须说明为什么这是问题
7. **诊断门槛**——只有当问题确实影响读者体验时才报告。
   先判断这是什么类型的小说，再用该类型的标准衡量。
   言情的内心独白、悬疑的慢节奏、玄幻的设定交代可能是类型风格，不是问题。
   宁可漏报一个边缘问题，不要误报一个合理写法。
8. 如果有"看似问题但实际合理"的写法，简要说明

## 待诊断文本

${text}`;

// ============ 单步诊断（L1 + L2 含 few-shot → 直接诊断） ============
async function callDiagnosis(text) {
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
        { role: 'user', content: USER_PROMPT_TEMPLATE(text) },
      ],
      temperature: 0.2,
      max_tokens: 3000,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============ 解析输出 ============
function parseDiagnosis(content) {
  const match = content.match(/\[YS_DIAGNOSIS\]([\s\S]*?)\[\/YS_DIAGNOSIS\]/);
  if (!match) {
    return { parsed: false, raw: content };
  }

  // 容错：AI 偶发用 ```json ... ``` 包裹 JSON（受 few-shot 示例格式影响）
  // 去掉首尾的 markdown 代码块标记后再解析
  let jsonStr = match[1].trim();
  jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');

  try {
    const json = JSON.parse(jsonStr);
    return { parsed: true, json, raw: content };
  } catch (e) {
    return { parsed: false, error: e.message, raw: content };
  }
}

// ============ 评估 ============
function evaluate(textMeta, diagnosisResult) {
  const result = {
    textId: textMeta.id,
    textName: textMeta.name,
    style: textMeta.style,
    parsed: diagnosisResult.parsed,
  };

  if (!diagnosisResult.parsed) {
    result.error = diagnosisResult.error || '无法解析';
    return result;
  }

  const syndromes = diagnosisResult.json.syndromes || [];
  const identifiedIds = syndromes.map(s => s.syndrome_id);

  // 真问题覆盖率
  const expectedSet = new Set(textMeta.expectedErrors);
  const covered = [...expectedSet].filter(id => identifiedIds.includes(id));
  result.coverage = `${covered.length}/${expectedSet.size}`;
  result.coverageRatio = covered.length / expectedSet.size;
  result.missed = [...expectedSet].filter(id => !identifiedIds.includes(id));

  // 额外发现的 ID（不在 expected 里，但可能是合理发现）
  result.extraIds = identifiedIds.filter(id => !expectedSet.has(id));

  // 总问题数
  result.totalProblems = syndromes.length;

  // 字段完整性
  const fieldComplete = syndromes.every(s =>
    s.syndrome_id && s.severity && s.evidence && s.explanation && s.position_description
  );
  result.fieldComplete = fieldComplete;

  // evidence 长度检查
  result.evidenceLengths = syndromes.map(s => s.evidence ? s.evidence.length : 0);

  // 排除项提及（简单关键词匹配）
  const rawText = diagnosisResult.raw;
  result.excludeMentions = textMeta.excludeItems.filter(item =>
    rawText.includes(item) || rawText.includes(item.split('的')[0])
  );

  // 低密度文本不强行凑数
  if (textMeta.maxProblems) {
    result.maxProblemsOk = syndromes.length <= textMeta.maxProblems;
  }

  // 完整诊断
  result.syndromes = syndromes;

  return result;
}

// ============ 主流程 ============
async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  批 5+6a 充分冒烟测试（第五轮：单步+few-shot+parser容错+expectedErrors修订）');
  console.log('  模型: ' + MODEL);
  console.log('  文本数: 5 篇 + 文本1稳定性测试 ×2 = 共 7 次 API 调用');
  console.log('  模式: 单步诊断（L1 锚点 + L2 映射表含 3 个"无问题"+1 个"有问题" few-shot）');
  console.log('═══════════════════════════════════════════════════\n');

  const results = [];

  // 5 篇文本各跑 1 次
  for (const textMeta of TEXTS) {
    console.log(`\n▶ 测试 ${textMeta.id}: ${textMeta.name}（${textMeta.style}/${textMeta.length}/${textMeta.errorDensity}密度）`);
    process.stdout.write('  调用 API...');

    try {
      const text = TEXT_MAP[textMeta.id];
      const t0 = Date.now();
      const content = await callDiagnosis(text);
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(` 完成 (${elapsed}s)\n`);

      const parsed = parseDiagnosis(content);
      const evaluated = evaluate(textMeta, parsed);
      results.push(evaluated);

      // 简要输出
      console.log(`  解析: ${evaluated.parsed ? '✓' : '✗ ' + (evaluated.error || '')}`);
      if (evaluated.parsed) {
        console.log(`  真问题覆盖: ${evaluated.coverage}`);
        console.log(`  总问题数: ${evaluated.totalProblems}`);
        console.log(`  字段完整: ${evaluated.fieldComplete ? '✓' : '✗'}`);
        console.log(`  排除项提及: ${evaluated.excludeMentions.length}/${textMeta.excludeItems.length}`);
        if (evaluated.extraIds.length > 0) {
          console.log(`  额外发现 ID: ${evaluated.extraIds.join(', ')}`);
        }
        if (evaluated.maxProblemsOk !== undefined) {
          console.log(`  低密度不凑数: ${evaluated.maxProblemsOk ? '✓' : '✗ (超过 ' + textMeta.maxProblems + ' 个)'}`);
        }
      }
    } catch (e) {
      console.log(` 失败: ${e.message}`);
      results.push({ textId: textMeta.id, textName: textMeta.name, error: e.message, parsed: false });
    }
  }

  // 文本 1 稳定性测试：再跑 2 次
  console.log('\n\n▶ 稳定性测试: 文本 1（武侠）再跑 2 次');
  const stabilityRuns = [];
  for (let i = 1; i <= 2; i++) {
    console.log(`\n  第 ${i + 1} 次（共 3 次）`);
    process.stdout.write('  调用 API...');
    try {
      const t0 = Date.now();
      const content = await callDiagnosis(TEXT_MAP[1]);
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(` 完成 (${elapsed}s)\n`);

      const parsed = parseDiagnosis(content);
      const evaluated = evaluate(TEXTS[0], parsed);
      evaluated.runIndex = i + 1;
      stabilityRuns.push(evaluated);
      results.push(evaluated);

      console.log(`  解析: ${evaluated.parsed ? '✓' : '✗'}`);
      if (evaluated.parsed) {
        console.log(`  真问题覆盖: ${evaluated.coverage}`);
        console.log(`  总问题数: ${evaluated.totalProblems}`);
        const ids = (evaluated.syndromes || []).map(s => s.syndrome_id);
        console.log(`  ID 集合: ${ids.join(', ')}`);
      }
    } catch (e) {
      console.log(` 失败: ${e.message}`);
    }
  }

  // ============ 汇总报告 ============
  console.log('\n\n');
  console.log('═══════════════════════════════════════════════════');
  console.log('  汇总报告');
  console.log('═══════════════════════════════════════════════════\n');

  // 5 篇平均
  const firstFive = results.filter(r => r.runIndex === undefined);
  const validResults = firstFive.filter(r => r.parsed);
  const avgCoverage = validResults.reduce((sum, r) => sum + r.coverageRatio, 0) / validResults.length;
  const avgProblems = validResults.reduce((sum, r) => sum + r.totalProblems, 0) / validResults.length;
  const jsonSuccess = firstFive.filter(r => r.parsed).length;
  const fieldCompleteAll = validResults.every(r => r.fieldComplete);

  console.log(`5 篇文本平均真问题覆盖率: ${(avgCoverage * 100).toFixed(1)}%`);
  console.log(`5 篇文本平均问题数: ${avgProblems.toFixed(1)}`);
  console.log(`JSON 解析成功率: ${jsonSuccess}/5`);
  console.log(`字段完整性: ${fieldCompleteAll ? '100%' : '存在问题'}`);

  // 各篇详情
  console.log('\n各篇详情:');
  for (const r of firstFive) {
    if (r.parsed) {
      console.log(`  文本 ${r.textId} ${r.textName}: 覆盖 ${r.coverage}, 问题数 ${r.totalProblems}, 排除 ${r.excludeMentions.length}`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ ${r.error}`);
    }
  }

  // 稳定性
  const stabilityResults = results.filter(r => r.runIndex !== undefined);
  const run1 = firstFive.find(r => r.textId === 1);
  if (run1 && run1.parsed && stabilityResults.length >= 2) {
    const allRuns = [run1, ...stabilityResults].filter(r => r.parsed);
    if (allRuns.length >= 2) {
      const idSets = allRuns.map(r => new Set((r.syndromes || []).map(s => s.syndrome_id)));
      const intersection = new Set([...idSets[0]].filter(x => idSets.slice(1).every(set => set.has(x))));
      const union = new Set();
      idSets.forEach(set => set.forEach(id => union.add(id)));
      const stabilityRatio = intersection.size / union.size;

      console.log('\n稳定性测试（文本 1 武侠，3 次跑）:');
      console.log(`  交集 ID: ${[...intersection].join(', ')}`);
      console.log(`  并集 ID: ${[...union].join(', ')}`);
      console.log(`  稳定性（交集/并集）: ${(stabilityRatio * 100).toFixed(1)}%`);

      allRuns.forEach((r, i) => {
        const ids = (r.syndromes || []).map(s => s.syndrome_id);
        console.log(`  第 ${i + 1} 次: ${ids.join(', ')}`);
      });
    }
  }

  // 通过判定
  console.log('\n通过标准判定:');
  const passAvgCoverage = avgCoverage >= 0.8;
  const passJson = jsonSuccess === 5;
  const passFields = fieldCompleteAll;
  const passStability = stabilityResults.length >= 2 ?
    (() => {
      const run1Data = firstFive.find(r => r.textId === 1);
      if (!run1Data || !run1Data.parsed) return false;
      const allRuns = [run1Data, ...stabilityResults].filter(r => r.parsed);
      if (allRuns.length < 2) return false;
      const idSets = allRuns.map(r => new Set((r.syndromes || []).map(s => s.syndrome_id)));
      const intersection = new Set([...idSets[0]].filter(x => idSets.slice(1).every(set => set.has(x))));
      const union = new Set();
      idSets.forEach(set => set.forEach(id => union.add(id)));
      return intersection.size / union.size >= 0.7;
    })() : false;

  console.log(`  平均真问题覆盖率 ≥ 80%: ${passAvgCoverage ? '✓' : '✗'} (${(avgCoverage * 100).toFixed(1)}%)`);
  console.log(`  JSON 解析成功率 100%: ${passJson ? '✓' : '✗'} (${jsonSuccess}/5)`);
  console.log(`  字段完整率 100%: ${passFields ? '✓' : '✗'}`);
  console.log(`  稳定性 ≥ 70%: ${passStability ? '✓' : '✗'}`);

  // 低密度文本不凑数
  const lowDensityText = firstFive.find(r => r.maxProblemsOk !== undefined);
  if (lowDensityText) {
    console.log(`  低密度文本不凑数: ${lowDensityText.maxProblemsOk ? '✓' : '✗'}`);
  }

  const allPass = passAvgCoverage && passJson && passFields && passStability &&
    (!lowDensityText || lowDensityText.maxProblemsOk);
  console.log(`\n总体: ${allPass ? '✓ 全部通过' : '✗ 存在不通过项'}`);

  // 保存完整结果到文件
  const fs = await import('fs');
  const reportPath = 'scripts/smoke-test-multistyle-result.json';
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n完整结果已保存: ${reportPath}`);
}

main().catch(e => {
  console.error('主流程异常:', e);
  process.exit(1);
});

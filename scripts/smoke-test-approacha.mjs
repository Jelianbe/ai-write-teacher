// 方案 A 测试脚本：改变任务框架（质量评级替代"找问题"）
// 核心假设：从"找问题"任务转为"质量评级"任务，AI 不再默认"必须找够问题"
// 复用 L1 锚点 + L2 映射表（数据契约不动），只改 user prompt 和 few-shot
//
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-approacha.mjs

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

// ============ L1 prompt: 核心铁三角 + writing-anchors（同主脚本） ============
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

// ============ L2 prompt: 问题→ID 映射表（保留数据契约） ============
const L2_PROMPT = `# SKILL: 写作问题→症候 ID 映射表

> 定位: 你已识别出写作问题后，用此表为问题标注症候 ID。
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
8. **按严重度排序**——从 L3 到 L1 依次报告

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

// ============ 方案 A2 核心：质量评级 + B级也输出 syndromes ============
const USER_PROMPT_TEMPLATE = (text) => `你的任务是评估以下小说文本的写作质量等级，**不是单纯找问题**。

## 任务

1. 先判断文本属于什么类型（言情/悬疑/玄幻/都市/武侠等）
2. **用该类型的标准**评估文本质量等级（A/B/C/D）
3. B/C/D 级都要输出 syndromes 数组（B 级报 L1，C 级报 L2/L3，D 级报全部）；**只有 A 级输出空数组**

## 质量等级定义

- **A级（专业水准）**：无影响读者体验的问题 → syndromes 输出 \`\`[]\`\`
- **B级（可读但有瑕疵）**：存在 L1 轻微问题，整体可读 → syndromes 输出 L1 问题
- **C级（有明显问题）**：存在 L2 重要问题，打断阅读节奏 → syndromes 输出 L2/L3 问题
- **D级（严重问题）**：存在 L3 严重问题，读不下去 → syndromes 输出全部问题

## 关键原则

1. **类型感知**：用文本所属类型的标准衡量，不用纯文学标准衡量类型小说
   - 言情的"心里一动""心跳加速"是约定俗成表达，不应识别为 P003 情绪标签化
   - 悬疑的慢节奏氛围铺垫、排除法推理是类型合理写法，不应识别为 P006/P012
   - 玄幻的设定交代在开篇是可接受的，只有"纯设定说明无任何角色体验"才算 P004
2. **不强行找问题**：类型合理写法不是问题；如果文本整体可读只有约定俗成表达，判 A 级
3. **evidence 必须在原文中**：引用原文片段（5-20字），不能编造
4. **每个独立问题单独成条**：禁止合并

## Few-shot 示例

### 示例 1（D 级→报 L3 问题）

原文："他很愤怒。他很失望。他很困惑。他不知道自己该怎么办。他很痛苦。"

评估：
- 类型：通用
- 等级：D 级（连续 5 句情绪词无任何具体描写，严重影响读者体验）

[YS_DIAGNOSIS]
\`\`\`json
{
  "syndromes": [
    {
      "syndrome_id": "P003",
      "syndrome_name": "情绪标签化",
      "severity": "L3",
      "evidence": "他很愤怒。他很失望。他很困惑",
      "explanation": "连续5句情绪词，完全无具体神态/动作，读者被'告知'而非'感受到'",
      "position_description": "第1段"
    }
  ],
  "confidence": 0.95,
  "feedback_summary": "D级：情绪标签化严重，连续情绪词替代具体描写，影响读者体验"
}
\`\`\`
[/YS_DIAGNOSIS]

### 示例 2（A 级→无问题，言情约定俗成表达）

原文：她心里一动，抬起头，正对上他温柔的目光。"这个词从你嘴里说出来，显得格外郑重。"

评估：
- 类型：言情
- 等级：A级（"心里一动"是言情约定俗成表达，且原文有"抬起头""正对上目光"的具体动作支撑，情绪传达完整）

[YS_DIAGNOSIS]
\`\`\`json
{
  "syndromes": [],
  "confidence": 0.95,
  "feedback_summary": "A级：'心里一动'是言情约定俗成表达，配合具体动作和对话，情绪传达完整，无影响读者体验的问题"
}
\`\`\`
[/YS_DIAGNOSIS]

### 示例 3（B 级→报 L1 问题，不是空诊断）

原文：林小满坐在咖啡馆里，手指无意识地敲着杯沿。她抬起头，正对上他温柔的目光。"这个词从你嘴里说出来，显得格外郑重。"她心里很复杂，但还是点了点头。

评估：
- 类型：言情
- 等级：B级（"心里很复杂"是单个情绪标签，但上下文有动作和对话支撑，属 L1 轻微瑕疵）

[YS_DIAGNOSIS]
\`\`\`json
{
  "syndromes": [
    {
      "syndrome_id": "P003",
      "syndrome_name": "情绪标签化",
      "severity": "L1",
      "evidence": "她心里很复杂",
      "explanation": "单个情绪标签'很复杂'未展开描写，但上下文有'敲杯沿''抬头''点头'等动作支撑，属轻微瑕疵不影响阅读",
      "position_description": "第1段末"
    }
  ],
  "confidence": 0.85,
  "feedback_summary": "B级：'心里很复杂'是单个情绪标签，但上下文有动作和对话支撑，整体可读，属L1轻微瑕疵"
}
\`\`\`
[/YS_DIAGNOSIS]

### 示例 4（A 级→无问题，悬疑类型合理写法）

原文（悬疑氛围铺垫）：雨水拍打着车窗，路灯的光被水痕切成碎片。他已经在这条路上开了两个小时，但仍看不到尽头。

评估：
- 类型：悬疑
- 等级：A级（环境氛围铺垫是悬疑类型合理写法，"雨水拍打""路灯被水痕切碎"是具象描写，节奏放慢为后续爆发蓄力）

[YS_DIAGNOSIS]
\`\`\`json
{
  "syndromes": [],
  "confidence": 0.9,
  "feedback_summary": "A级：悬疑类型环境氛围铺垫是合理写法，具象描写为后续爆发蓄力，无影响读者体验的问题"
}
\`\`\`
[/YS_DIAGNOSIS]

## 待评估文本

${text}`;

// ============ 单步诊断 ============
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

// ============ 解析输出（复用主脚本容错逻辑） ============
function parseDiagnosis(content) {
  // 优先匹配带结束标签的
  let match = content.match(/\[YS_DIAGNOSIS\]([\s\S]*?)\[\/YS_DIAGNOSIS\]/);
  // 容错：AI 偶发漏输出结束标签，取 [YS_DIAGNOSIS] 后到末尾
  if (!match) {
    match = content.match(/\[YS_DIAGNOSIS\]([\s\S]*?)$/);
  }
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
  console.log('  方案 A2 测试：质量评级 + B级也输出 syndromes');
  console.log('  模型: ' + MODEL);
  console.log('  核心变更: 质量评级(A/B/C/D), B级报L1, C级报L2/L3, D级报全部, A级空诊断');
  console.log('  假设: B级也报问题解决漏报, 同时保留类型感知避免过度诊断');
  console.log('═══════════════════════════════════════════════════\n');

  const results = [];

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
      
      const result = {
        textId: textMeta.id,
        textName: textMeta.name,
        style: textMeta.style,
        parsed: parsed.parsed,
        raw: content,
      };

      if (parsed.parsed) {
        const syndromes = parsed.json.syndromes || [];
        result.syndromes = syndromes;
        result.totalProblems = syndromes.length;
        result.feedbackSummary = parsed.json.feedback_summary;
        result.confidence = parsed.json.confidence;
        
        // 提取质量等级（从 feedback_summary 或 raw）
        const gradeMatch = content.match(/([ABCD])\s*级/);
        result.grade = gradeMatch ? gradeMatch[1] : '?';
        
        console.log(`  解析: ✓`);
        console.log(`  质量等级: ${result.grade} 级`);
        console.log(`  总问题数: ${result.totalProblems}`);
        console.log(`  摘要: ${(result.feedbackSummary || '').substring(0, 100)}`);
        if (syndromes.length > 0) {
          const ids = syndromes.map(s => `${s.syndrome_id}(${s.severity})`);
          console.log(`  ID: ${ids.join(', ')}`);
        }
      } else {
        result.error = parsed.error || '无法解析';
        console.log(`  解析: ✗ ${result.error}`);
        console.log(`  原始输出前 300 字: ${content.substring(0, 300)}`);
      }
      
      results.push(result);
    } catch (e) {
      console.log(` 失败: ${e.message}`);
      results.push({ 
        textId: textMeta.id, 
        textName: textMeta.name, 
        error: e.message, 
        parsed: false 
      });
    }
  }

  // ============ 汇总 ============
  console.log('\n\n');
  console.log('═══════════════════════════════════════════════════');
  console.log('  方案 A2 汇总');
  console.log('═══════════════════════════════════════════════════\n');

  console.log('【各篇等级与问题数】');
  for (const r of results) {
    if (r.parsed) {
      console.log(`  文本 ${r.textId} ${r.textName}（${r.style}）: ${r.grade}级, ${r.totalProblems} 个问题`);
    } else {
      console.log(`  文本 ${r.textId} ${r.textName}: ✗ 解析失败`);
    }
  }

  // 保存结果供 judge 评估
  const resultPath = 'scripts/smoke-test-approacha2-result.json';
  fs.writeFileSync(resultPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n完整结果已保存: ${resultPath}`);
  console.log('\n下一步: 用 judge 脚本评估此结果（需修改 judge 脚本读取路径）');
}

main().catch(e => {
  console.error('主流程异常:', e);
  process.exit(1);
});

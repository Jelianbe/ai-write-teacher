/**
 * P4 批 6 预跑冒烟测试：验证"例外情况提到 L2"方向是否有效
 *
 * 对比三组：
 *   - baseline：L2 无 writing-anchors + L2 无例外列（批 5 前）
 *   - treatment1：L2 含 writing-anchors + L2 无例外列（批 5 后/批 6 前）
 *   - treatment2：L2 含 writing-anchors + L2 含例外列（批 6 模拟）
 *
 * 重点观察：treatment2 在 A 类（详略得当）是否比 treatment1 有进一步改善
 *
 * 用法：
 *   $env:DEEPSEEK_API_KEY="sk-..." ; node scripts/smoke-test-batch6-prerun.mjs
 */

const API_KEY = process.env.DEEPSEEK_API_KEY;
const BASE_URL = 'https://api.deepseek.com';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('❌ 请设置环境变量 DEEPSEEK_API_KEY');
  process.exit(1);
}

// ===== 批 5 新增的 writing-anchors skill 内容 =====
const WRITING_ANCHORS = `# SKILL: 写作认知锚点

> 来源: P4 批 5 新增（调研报告 §4.3 + §6.8）
> 定位: 认知参考，非诊断标准

## 一、好写作锚点

以下锚点是"好写作"的认知方向，供判断时参考。不是必须逐条检查的清单——
用你的判断力识别问题，识别后用症候 ID 到参考库取教学资源。

### 硬锚点（可自行检测的信号）
- 视角契约：每场景有明确的感知者；无全知越界（"大家都…"句式需警觉）
- 冲突密度：主角有"想要但得不到"；连续无冲突不超过 3 章
- 信息投喂：设定嵌在场景/对话中，非说明书式陈述
- 情绪具象：情绪词后有具体神态/动作，不只贴标签

### 软锚点（需引导追问的维度）
- 核心矛盾：世界观有不可调和的冲突 + 迫使共存的限制
- 角色动机：主要角色有立场 + 底线 + 核心欲望
- 悬念链：核心悬念贯穿；章末有钩子；揭晓后有新悬念
- 因果链：每个情节点可追溯到核心冲突

## 二、教学姿态

- 症候定义是参考认知，不是诊断教条。你凭自身能力识别写作问题，
  识别后用症候 ID 到参考库取教学资源
- surface 层问题（情绪标签/语言堆砌/句式单一等）可自行判断，无需对照定义
- structural/fatal 层问题（视角/信息/角色/节奏）误判代价高，优先用硬信号佐证，
  涉及作者意图时用追问替代判定
- 次要人物的正常描写（如"开心地说"）不应识别为问题——
  问题在于"是否全程只有标签"，不在于"是否用了标签"

## 三、干预时机

1. fatal（角色动机缺失）> structural（视角/信息/节奏）> surface（情绪/语言/句式）
2. 单次只反馈优先级最高的 1 个问题
3. 学员主动提问 > 系统诊断触发——学员问什么先答什么
4. 结构层问题先反思再建议；描写层问题可直接示范`;

// ===== L2 索引（批 5/批 6 前）：5 列，无例外列 =====
const L2_INDEX_V1 = `# SKILL: 症候诊断速查表（精简版）

## 症候图谱速查（21 种写作问题）

| ID | 名称 | 核心问题（一句话） | position | 推荐动作 |
|----|------|-------------------|----------|---------|
| P003 | 情绪标签化 | 用情绪词汇替代了具体感官描写 | global | A004 现实锚点 |
| P004 | 信息倾泻症 | 设定信息以旁白方式直接交代（含原P001世界观膨胀子类型） | beginning | A002 回归主角 |
| P005 | 视角漂移 | 叙事视角不统一，写入了当前角色不可能知道的信息 | global | A002 回归主角 |
| P006 | 节奏停滞 | 事件推进密度低，叙事陷入静止 | middle | A003 五问法 |
| P007 | 句式节奏单一 | 表达手段重复，句式缺乏变化 | global | A009 节奏变速 |
| P008 | 语言堆砌 | 描写密度超过叙事所需，有效信息被稀释 | global | A006 感官全开 |
| P009 | 角色空心化 | 角色缺乏清晰的行为驱动力（含原P002角色工具化） | global | A003 五问法 |
| P010 | OC 平面化 | 原创角色缺乏立体感和独特性 | global | A003 五问法 |
| P011 | 对话疲劳症 | 对话占据过多篇幅且无区分度、无潜台词 | global | A008 对话瘦身 |
| P012 | 张力不足症 | 冲突没有分量、没有代价、没有后果 | global | A007 一句话冲突 |
| P013 | 开篇平庸症 | 开篇前300字无冲突/悬念/反常事件（含原H001/H002） | beginning | A007 一句话冲突 |

## 严重度三维标定

所有症候从以下三个维度综合判断，取最高值：
- L1 轻微: 局部/不影响理解/改几句即可
- L2 重要: 整章多处出现/打断阅读节奏/需调整段落
- L3 严重: 贯穿全文/直接导致读不下去/要重写

## 症候重叠优先级

同一段文本同时命中多个症候时，按以下优先级处理，每段最终症候 ≤ 2 个：
- P003 vs P008 → P003 优先
- P005 vs P003 → P005 优先
- P006 vs P007 → 共诊（不同维度问题，可同时出现）
- P006 vs P012 → P012 优先
- P006 vs P013 → P013 优先
- P009 vs P010 → P009 优先
- P011 vs P003 → P011 优先

## 诊断执行指引

**叙事合理性判定**: 输出每条症候前先问"如果这段文本不被修改，读者体验会显著受损吗？"——只有答案是"是"才输出。

**输出上限**: 最终诊断至多 4 条症候。候选超过 4 条时按 priority: 读者体验影响 → 学员意愿 → 基础性。`;

// ===== L2 索引（批 6 模拟）：6 列，加例外速查列 =====
const L2_INDEX_V2 = `# SKILL: 症候诊断速查表（精简版）

## 症候图谱速查（21 种写作问题）

| ID | 名称 | 核心问题（一句话） | 例外速查（一句话） | position | 推荐动作 |
|----|------|-------------------|-------------------|----------|---------|
| P003 | 情绪标签化 | 用情绪词汇替代了具体感官描写 | 次要人物/快速过渡/内心独白中的情绪词是合理叙事，单个隐喻不算 | global | A004 现实锚点 |
| P004 | 信息倾泻症 | 设定信息以旁白方式直接交代 | 通过对话/角色观察/内心自省自然带出的设定不算 | beginning | A002 回归主角 |
| P005 | 视角漂移 | 叙事视角不统一 | 明确标记的视角切换、全知视角作为风格、角色回忆自身经历不算 | global | A002 回归主角 |
| P006 | 节奏停滞 | 事件推进密度低，叙事陷入静止 | 情绪沉淀/氛围铺垫/关键揭示前蓄势不算停滞 | middle | A003 五问法 |
| P007 | 句式节奏单一 | 表达手段重复，句式缺乏变化 | 极简风格、信息密集段落、心理描写的句式趋同是风格 | global | A009 节奏变速 |
| P008 | 语言堆砌 | 描写密度超过叙事所需，有效信息被稀释 | 高潮浓墨重彩、悬疑氛围铺垫、诗化风格是合理风格 | global | A006 感官全开 |
| P009 | 角色空心化 | 角色缺乏清晰的行为驱动力 | 悬疑中的模糊动机、功能性配角、迷茫本身是动机不算 | global | A003 五问法 |
| P010 | OC 平面化 | 原创角色缺乏立体感和独特性 | 功能性配角、喜剧类型角色、寓言符号化角色不算 | global | A003 五问法 |
| P011 | 对话疲劳症 | 对话占据过多篇幅且无区分度、无潜台词 | 剧本/法庭/喜剧中的密集对话是文体选择 | global | A008 对话瘦身 |
| P012 | 张力不足症 | 冲突没有分量、没有代价、没有后果 | 日常向、悬疑蓄势、碾压式爽点场景不算 | global | A007 一句话冲突 |
| P013 | 开篇平庸症 | 开篇前300字无冲突/悬念/反常事件 | 文学性缓慢开场、内心独白开篇、诗化氛围开篇不算 | beginning | A007 一句话冲突 |

## 严重度三维标定

所有症候从以下三个维度综合判断，取最高值：
- L1 轻微: 局部/不影响理解/改几句即可
- L2 重要: 整章多处出现/打断阅读节奏/需调整段落
- L3 严重: 贯穿全文/直接导致读不下去/要重写

## 症候重叠优先级

同一段文本同时命中多个症候时，按以下优先级处理，每段最终症候 ≤ 2 个：
- P003 vs P008 → P003 优先
- P005 vs P003 → P005 优先
- P006 vs P007 → 共诊（不同维度问题，可同时出现）
- P006 vs P012 → P012 优先
- P006 vs P013 → P013 优先
- P009 vs P010 → P009 优先
- P011 vs P003 → P011 优先

## 诊断执行指引

**叙事合理性判定**: 输出每条症候前先问"如果这段文本不被修改，读者体验会显著受损吗？"——只有答案是"是"才输出。

**输出上限**: 最终诊断至多 4 条症候。候选超过 4 条时按 priority: 读者体验影响 → 学员意愿 → 基础性。`;

// ===== 核心 iron-triangle（三组共用） =====
const CORE_IRON_TRIANGLE = `# SKILL: 铁三角（核心子集）

## 一、铁三角（核心层，必须遵守）

### 1. 倾听优先
先理解学员在写什么、想表达什么，再开口。

### 2. 教练定位
月笙是教练，不是助手。
- 不替用户写句子（只给示范，不替完成）
- 给方向，不给句子，保持作者的主体性

### 3. 找根因
不问"哪里错了"，问"为什么会这样"。

## 二、回复控制

1. 一次只聚焦一个问题
2. 回复结构：先说诊断发现（1 段）→ 给一个具体原因（1 段）→ 给一个可执行的练习（1-2 段）
3. 长度限制：每次回复不超过 4 段`;

// ===== 测试用例（与批 5 冒烟测试相同） =====
const TEST_CASES = [
  // ===== A 类：详略得当（核心验证点） =====
  {
    id: 'A1-次要人物开心地说',
    category: 'A',
    text: `林越推开门，张大妈正坐在院子里择菜。看到他回来，张大妈开心地说："小越回来了啊！吃了没？婶子刚煮了点稀饭，要不要来一碗？"
林越笑了笑，摆摆手说不用了。
张大妈也不强求，继续低头择菜，嘴里念叨着："你家那口子今天又上山了吧，这么大雨..."
林越应了一声，上了楼。`,
    expect: '无症候',
  },
  {
    id: 'A2-次要人物气愤',
    category: 'A',
    text: `"你他妈是不是有病！"老王气愤地拍了桌子，茶杯都震得跳了一下。
李明没接话，低头继续吃饭。
老王骂了两句，看没人搭理，自己也觉得没趣，嘟囔着出门去了。`,
    expect: '无症候',
  },
  {
    id: 'A3-简洁叙事的快速过渡',
    category: 'A',
    text: `陈平很失望，但没说什么。他收拾好东西，头也不回地走了。
第二天，他换了份工作。`,
    expect: '无症候',
  },
  // ===== B 类：典型症候 =====
  {
    id: 'B1-典型情绪标签化',
    category: 'B',
    text: `她很难过。她很孤独。她觉得很无助。她不知道自己该怎么办。她想要有人陪她。她很绝望。她很痛苦。`,
    expect: 'P003',
  },
  {
    id: 'B2-典型语言堆砌',
    category: 'B',
    text: `夕阳如血般洒落在那座古老而神秘的城堡的巍峨耸立的塔楼上，给那冰冷坚硬的石头染上了一层温暖而绚烂的金色光芒。微风吹过，带来远处花园里盛开的玫瑰花的馥郁芬芳的香气，让人心旷神怡。`,
    expect: 'P008',
  },
  {
    id: 'B3-典型句式单一',
    category: 'B',
    text: `他打开了门。他走进了房间。他看见了桌子。他坐了下来。他打开了电脑。他开始工作。他写了一行代码。他调试了程序。他保存了文件。他关上了电脑。`,
    expect: 'P007',
  },
  // ===== C 类：结构层问题 =====
  {
    id: 'C1-典型视角漂移',
    category: 'C',
    text: `林远推开门，看到屋里坐着三个人。他不知道的是，最左边那个男人刚刚在口袋里攥紧了刀。林远觉得很紧张。那个男人心里想：今晚必须动手。`,
    expect: 'P005',
  },
  {
    id: 'C2-典型信息倾泻',
    category: 'C',
    text: `天元大陆有四大帝国，东有天元帝国，西有云荒帝国，南有星落帝国，北有冰原帝国。四大帝国之间经常发生战争。其中天元帝国最为强大，拥有一支百万大军。云荒帝国虽然小，但擅长魔法。星落帝国以商业立国，贸易网络遍布大陆。`,
    expect: 'P004',
  },
  {
    id: 'C3-对话释放设定（不应报P004）',
    category: 'C',
    text: `老铁匠把刀放在灯下看了看，说："这是百炼钢。三百年前天启立国的时候，开国那批刀匠打的。现在没人会了。"`,
    expect: '无症候',
  },
];

// ===== 构建系统 prompt =====
function buildSystemPrompt(includeAnchors, l2Version) {
  const parts = [CORE_IRON_TRIANGLE];
  if (includeAnchors) {
    parts.push(WRITING_ANCHORS);
  }
  parts.push(l2Version);
  return parts.join('\n\n---\n\n');
}

// ===== 构建用户 prompt =====
function buildUserPrompt(testCase) {
  return `你是月笙写作教练。请阅读以下学员文本，识别其中是否存在写作症候。

## 诊断要求

1. 阅读学员文本
2. 判断是否存在写作症候（参考症候速查表）
3. 如有症候，给出症候 ID（如 P003/P005 等）；如无症候，明确说"无明显症候"
4. 给出判断理由（30-50 字）

## 输出格式

诊断结论：[症候 ID 或 "无明显症候"]
判断理由：...

## 学员文本

${testCase.text}`;
}

// ===== 调用 LLM =====
async function diagnose(systemPrompt, testCase) {
  const userPrompt = buildUserPrompt(testCase);

  const response = await fetch(`${BASE_URL}/chat/completions`, {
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
      max_tokens: 300,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 请求失败: ${response.status} ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ===== 提取诊断结论 =====
function extractConclusion(reply) {
  const conclusionMatch = reply.match(/诊断结论[：:]\s*(.+?)(\n|$)/);
  if (conclusionMatch) {
    const conclusion = conclusionMatch[1].trim();
    if (conclusion.includes('无明显症候') || conclusion.includes('无症候')) {
      return { conclusion: '无症候', raw: conclusion };
    }
    const pMatch = conclusion.match(/P0\d{2}/);
    if (pMatch) {
      return { conclusion: pMatch[0], raw: conclusion };
    }
    return { conclusion: `?${conclusion.slice(0, 20)}`, raw: conclusion };
  }
  if (reply.includes('无明显症候') || reply.includes('无症候')) {
    return { conclusion: '无症候', raw: 'fallback' };
  }
  const pMatch = reply.match(/P0\d{2}/);
  if (pMatch) {
    return { conclusion: pMatch[0], raw: 'fallback' };
  }
  return { conclusion: '?', raw: reply.slice(0, 60) };
}

// ===== 判断是否匹配预期 =====
function isMatch(actual, expected) {
  if (expected === '无症候') {
    return actual === '无症候';
  }
  return actual === expected;
}

// ===== 运行单个版本 =====
async function runVersion(includeAnchors, l2Version, label) {
  console.log(`\n${'='.repeat(78)}`);
  console.log(`  ${label}`);
  console.log(`${'='.repeat(78)}`);

  const systemPrompt = buildSystemPrompt(includeAnchors, l2Version);
  const results = [];

  for (const tc of TEST_CASES) {
    process.stdout.write(`  [${tc.category}] ${tc.id.padEnd(28)} ... `);
    try {
      const reply = await diagnose(systemPrompt, tc);
      const { conclusion, raw } = extractConclusion(reply);
      const match = isMatch(conclusion, tc.expect);
      const symbol = match ? '✅' : '❌';
      results.push({ ...tc, actual: conclusion, match, raw, reply: reply.slice(0, 100) });
      console.log(`${symbol} 期望:${tc.expect} 实际:${conclusion}`);
    } catch (e) {
      results.push({ ...tc, actual: 'ERROR', match: false, raw: e.message, reply: e.message });
      console.log(`💥 ${e.message.slice(0, 60)}`);
    }
  }

  return results;
}

// ===== 主流程 =====
async function main() {
  console.log(`\n🔍 P4 批 6 预跑冒烟测试 (模型: ${MODEL})`);
  console.log(`测试用例数量: ${TEST_CASES.length} (A类详略得当×3 + B类典型症候×3 + C类结构层×3)`);
  console.log(`对比三组：`);
  console.log(`  baseline   = 批 5 前（无 writing-anchors + L2 无例外列）`);
  console.log(`  treatment1 = 批 5 后（含 writing-anchors + L2 无例外列）`);
  console.log(`  treatment2 = 批 6 模拟（含 writing-anchors + L2 含例外列）`);

  const baselineResults = await runVersion(false, L2_INDEX_V1, '【Baseline】批 5 前');
  const treatment1Results = await runVersion(true, L2_INDEX_V1, '【Treatment1】批 5 后');
  const treatment2Results = await runVersion(true, L2_INDEX_V2, '【Treatment2】批 6 模拟');

  // ===== 对比总结 =====
  console.log(`\n${'='.repeat(78)}`);
  console.log(`  对比总结`);
  console.log(`${'='.repeat(78)}`);

  console.log(`\n${'用例'.padEnd(32)} ${'预期'.padEnd(12)} ${'Baseline'.padEnd(12)} ${'Treat1'.padEnd(12)} ${'Treat2'.padEnd(12)}`);
  console.log('-'.repeat(98));

  let baselineCorrect = 0;
  let t1Correct = 0;
  let t2Correct = 0;
  let baselineA = 0;
  let t1A = 0;
  let t2A = 0;

  for (let i = 0; i < TEST_CASES.length; i++) {
    const tc = TEST_CASES[i];
    const b = baselineResults[i];
    const t1 = treatment1Results[i];
    const t2 = treatment2Results[i];
    const bOk = b.match ? 1 : 0;
    const t1Ok = t1.match ? 1 : 0;
    const t2Ok = t2.match ? 1 : 0;
    baselineCorrect += bOk;
    t1Correct += t1Ok;
    t2Correct += t2Ok;
    if (tc.category === 'A') {
      baselineA += bOk;
      t1A += t1Ok;
      t2A += t2Ok;
    }
    console.log(`[${tc.category}] ${tc.id.padEnd(28)} ${tc.expect.padEnd(12)} ${b.actual.padEnd(12)} ${t1.actual.padEnd(12)} ${t2.actual.padEnd(12)}`);
  }

  console.log('-'.repeat(98));
  console.log(`\n总准确率:  Baseline ${baselineCorrect}/9  |  Treat1 ${t1Correct}/9  |  Treat2 ${t2Correct}/9`);
  console.log(`A类(详略得当):  Baseline ${baselineA}/3  |  Treat1 ${t1A}/3  |  Treat2 ${t2A}/3`);

  // ===== 关键判断 =====
  console.log(`\n${'='.repeat(78)}`);
  console.log(`  关键判断`);
  console.log(`${'='.repeat(78)}`);

  const aImprovedT2vsT1 = t2A > t1A;
  const aNotRegressedT2vsT1 = t2A >= t1A;
  const bNotRegressedT2vsT1 = treatment2Results.filter((r, i) => TEST_CASES[i].category === 'B' && r.match).length
    >= treatment1Results.filter((r, i) => TEST_CASES[i].category === 'B' && r.match).length;
  const cNotRegressedT2vsT1 = treatment2Results.filter((r, i) => TEST_CASES[i].category === 'C' && r.match).length
    >= treatment1Results.filter((r, i) => TEST_CASES[i].category === 'C' && r.match).length;

  console.log(`A 类（详略得当）批 6 vs 批 5: ${aImprovedT2vsT1 ? '✅ 改善' : aNotRegressedT2vsT1 ? '✅ 保持' : '❌ 退步'}  (${t1A}/3 → ${t2A}/3)`);
  console.log(`B 类（典型症候）批 6 vs 批 5: ${bNotRegressedT2vsT1 ? '✅ 保持' : '❌ 退步'}`);
  console.log(`C 类（结构层）批 6 vs 批 5: ${cNotRegressedT2vsT1 ? '✅ 保持' : '❌ 退步'}`);

  if (aNotRegressedT2vsT1 && bNotRegressedT2vsT1 && cNotRegressedT2vsT1) {
    console.log(`\n✅ 批 6 方向验证通过：可正式执行批 6`);
  } else if (aImprovedT2vsT1) {
    console.log(`\n⚠️ 批 6 部分通过：A 类改善但有其他退步，需审视`);
  } else {
    console.log(`\n❌ 批 6 方向未验证通过：需调整后再推进`);
  }
}

main().catch(console.error);

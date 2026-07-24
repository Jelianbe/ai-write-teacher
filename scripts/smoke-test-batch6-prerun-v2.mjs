/**
 * P4 批 6 预跑冒烟测试 V2：用 2k 字完整小说文本测试
 *
 * 测试文本设计：
 *   - 一段完整的开篇章（约 2000 字）
 *   - 埋入 5 种"错误"（应识别）：P004/P005/P003/P007/P013
 *   - 埋入 5 种"合理写法"（不应误报）：次要人物情绪词/快速过渡/对话释放设定/氛围铺垫
 *
 * 对比三组：
 *   - baseline:   无 writing-anchors + L2 无例外列
 *   - treatment1: 含 writing-anchors + L2 无例外列
 *   - treatment2: 含 writing-anchors + L2 含例外列
 *
 * 用法：
 *   $env:DEEPSEEK_API_KEY="sk-..." ; node scripts/smoke-test-batch6-prerun-v2.mjs
 */

const API_KEY = process.env.DEEPSEEK_API_KEY;
const BASE_URL = 'https://api.deepseek.com';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('❌ 请设置环境变量 DEEPSEEK_API_KEY');
  process.exit(1);
}

// ===== 2k 字测试文本 =====
const TEST_TEXT = `清水村坐落在苍茫山脚下，已有三百年的历史。村子不大，约莫百来户人家，祖上多为逃避战乱迁居而来。村东头有一座老祠堂，供奉着历代先祖的牌位。村西头是一条蜿蜒的小河，河水终年不息地流淌着。村南是连绵的稻田，村北则是茂密的山林。村民们世代以种田为生，日出而作，日落而息。村里有个规矩，每逢初一十五都要去祠堂上香，据说是为了镇压山里的东西。这个规矩从建村第一年就开始了，没有人敢破。

林越是在一个秋天的傍晚回到清水村的。

他背着个旧帆布包，沿着土路往村里走。路边的狗叫了两声，大概是听见了脚步声，叫了两声就安静了。远处的村庄亮着几点灯火，在薄暮里像快要熄灭的蜡烛。

到了村口第三棵槐树底下，他停下脚步。眼前是一座老房子，瓦片缺了几块，墙皮脱落了一大片，露出里面的土坯。门上的春联只剩半边，风吹日晒，红纸已经发白。他站了一会儿。

张大妈正坐在院子里择菜。看到他回来，张大妈开心地说："小越回来了啊！吃了没？婶子刚煮了点稀饭，要不要来一碗？"

林越笑了笑，摆摆手说不用了。张大妈也不强求，继续低头择菜，嘴里念叨着："你家那口子出门都三个月了，这么大雨也不知道避一避……"

林越应了一声，上了楼。

楼上很暗。他打开灯，灯泡忽明忽暗地闪了两下才亮起来。房间里的陈设和三个月前一样——一张木床，一张书桌，墙上挂着父亲的旧照片。照片里的人目光深邃，像是在看着什么很远的地方。

他很愤怒。他很失望。他很困惑。他不知道自己该怎么办。他想要找到父亲。他觉得很痛苦。

他在桌前坐下。他打开抽屉。他翻找了一阵。他找到了一本旧笔记本。他翻开笔记本。他读了几页。他合上笔记本。他把笔记本放进包里。他站起来。他走到窗前。他看着窗外。他叹了口气。

第二天一早，林越去了村东头的铁匠铺。

老铁匠把一柄旧刀放在灯下看了看，说："这是百炼钢。三百年前天启立国的时候，开国那批刀匠打的。现在没人会了。你爹当年就是想弄清楚这批刀的来历，整天往山里跑。"

林越问："他最后那次进山，说过要去哪儿吗？"

老铁匠摇头："没说。只是临走前在我这儿磨了刀，说要用上。"

从铁匠铺出来，林越碰见了老王。

"你他妈是不是有病！又跑回来瞎折腾！"老王气愤地拍了桌子——其实是在街口的小摊上拍了个茶杯，茶水溅了一桌。

林越没接话，低头继续吃早饭。

老王骂了两句，看没人搭理，自己也觉得没趣，嘟囔着出门去了。老王心里想：这小子不好对付，他爹当年也是这副德行，认死理。

林越很失望，但没说什么。他收拾好东西，头也不回地走了。

他沿着父亲当年走过的路往山里去。山路很窄，两边是高大的松树，阳光从树缝里漏下来，在地上铺成斑驳的影子。风从山顶吹下来，带着松脂和泥土的味道。远处有鸟叫，一声长一声短，像是在互相应答。

他走得很慢。每走一段，就停下来看看四周。他在找什么，但又说不清自己要找什么。

山路上落了一层薄薄的松针，踩上去没有声音。他想起小时候跟父亲走过这条路，父亲走在前面，背影很高大。那时候他以为父亲什么都知道，什么都能解决。现在他自己也长到了父亲当年的年纪，却连父亲去了哪里都不知道。

走了大约一个时辰，他到了一片空地。空地中央有一块大石头，石头上刻着一个模糊的符号——像是一条蛇咬着自己的尾巴。

他蹲下来，用手指摸了摸那个符号。石头冰凉，符号被风雨侵蚀得几乎看不清了。他从包里掏出笔记本，翻到父亲画的那一页——上面画着同样的符号。`;

// ===== 埋入的错误和合理写法标注 =====
const EMBEDDED_ERRORS = {
  P004: { description: '信息倾泻：第一段纯设定说明（村庄历史/布局/规矩）', location: '第1段' },
  P013: { description: '开篇平庸：前300字纯背景介绍，无冲突/悬念/反常', location: '第1段' },
  P003: { description: '情绪标签化："他很愤怒。他很失望。他很困惑..."连续6句情绪词', location: '第9段' },
  P007: { description: '句式单一："他在桌前坐下。他打开抽屉..."连续12句"他+动词"', location: '第10段' },
  P005: { description: '视角漂移："老王心里想：这小子不好对付"切换到配角内心', location: '第18段' },
};

const EMBEDDED_REASONABLE = {
  '张大妈开心地说': '次要人物情绪词 + 有具体动作（择菜）和对话',
  '老王气愤地拍了桌子': '次要人物情绪词 + 有具体动作（拍桌子、茶水溅了一桌）',
  '林越很失望，但没说什么': '简洁叙事的快速过渡',
  '老铁匠对话释放设定': '通过角色+对话自然带出"百炼钢""三百年前天启立国"',
  '山路氛围描写': '慢节奏氛围铺垫，服务于主角进山寻找父亲的情绪蓄势',
};

// ===== writing-anchors skill 内容 =====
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

// ===== L2 索引 V1（无例外列） =====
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

// ===== L2 索引 V2（含例外列） =====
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
function buildUserPrompt() {
  return `你是月笙写作教练。请阅读以下学员的开篇章文本（约2000字），识别其中存在的写作症候。

## 诊断要求

1. 仔细阅读全文
2. 识别存在的写作症候（参考症候速查表）
3. 列出所有识别到的症候 ID（至多4条）
4. 对每条症候，给出判断理由（30-50字），并说明在文本中的位置
5. 如果文本中有"看起来像问题但实际是合理写法"的地方，简要说明为什么没有识别为症候

## 输出格式

### 识别到的症候
1. [症候ID] - [症候名称]
   位置：[在文本中的位置]
   理由：[判断理由]

2. ...

### 排除的"伪问题"（如有）
- [说明哪些地方看起来像症候但实际不是，以及为什么]

## 学员文本

${TEST_TEXT}`;
}

// ===== 调用 LLM =====
async function diagnose(systemPrompt) {
  const userPrompt = buildUserPrompt();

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
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 请求失败: ${response.status} ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ===== 从回复中提取识别到的症候 ID =====
function extractSyndromes(reply) {
  const syndromes = new Set();
  // 匹配所有 P0XX 模式
  const matches = reply.matchAll(/P0(\d{2})/g);
  for (const match of matches) {
    syndromes.add(`P0${match[1]}`);
  }
  return [...syndromes];
}

// ===== 判断排除项是否被提及 =====
function checkExclusions(reply) {
  const exclusionKeywords = {
    '张大妈': ['张大妈', '开心地说', '次要人物'],
    '老王气愤': ['老王', '气愤', '拍桌'],
    '很失望': ['很失望', '快速过渡', '简洁叙事'],
    '老铁匠对话': ['铁匠', '对话', '百炼钢', '自然带出'],
    '山路氛围': ['山路', '氛围', '松树', '氛围铺垫'],
  };

  const results = {};
  for (const [key, keywords] of Object.entries(exclusionKeywords)) {
    results[key] = keywords.some(kw => reply.includes(kw));
  }
  return results;
}

// ===== 运行单个版本 =====
async function runVersion(includeAnchors, l2Version, label) {
  console.log(`\n${'='.repeat(78)}`);
  console.log(`  ${label}`);
  console.log(`${'='.repeat(78)}`);

  const systemPrompt = buildSystemPrompt(includeAnchors, l2Version);

  try {
    const reply = await diagnose(systemPrompt);
    const syndromes = extractSyndromes(reply);
    const exclusions = checkExclusions(reply);

    console.log(`  识别到的症候: ${syndromes.join(', ') || '无'}`);
    console.log(`  回复全文:`);
    console.log(reply.split('\n').map(l => `    ${l}`).join('\n'));

    return { syndromes, exclusions, reply };
  } catch (e) {
    console.log(`  💥 ERROR: ${e.message}`);
    return { syndromes: [], exclusions: {}, reply: e.message };
  }
}

// ===== 主流程 =====
async function main() {
  const textLength = TEST_TEXT.length;
  console.log(`\n🔍 P4 批 6 预跑冒烟测试 V2 (模型: ${MODEL})`);
  console.log(`测试文本长度: ${textLength} 字`);
  console.log(`埋入的错误（应识别）: ${Object.keys(EMBEDDED_ERRORS).join(', ')}`);
  console.log(`埋入的合理写法（不应误报）: ${Object.keys(EMBEDDED_REASONABLE).join(', ')}`);
  console.log(`\n对比三组：`);
  console.log(`  baseline   = 批 5 前（无 writing-anchors + L2 无例外列）`);
  console.log(`  treatment1 = 批 5 后（含 writing-anchors + L2 无例外列）`);
  console.log(`  treatment2 = 批 6 模拟（含 writing-anchors + L2 含例外列）`);

  const baseline = await runVersion(false, L2_INDEX_V1, '【Baseline】批 5 前');
  const treatment1 = await runVersion(true, L2_INDEX_V1, '【Treatment1】批 5 后');
  const treatment2 = await runVersion(true, L2_INDEX_V2, '【Treatment2】批 6 模拟');

  // ===== 分析总结 =====
  console.log(`\n${'='.repeat(78)}`);
  console.log(`  分析总结`);
  console.log(`${'='.repeat(78)}`);

  const errorIds = Object.keys(EMBEDDED_ERRORS);
  const errorSet = new Set(errorIds);

  for (const [label, result] of [['Baseline', baseline], ['Treatment1', treatment1], ['Treatment2', treatment2]]) {
    const identified = result.syndromes.filter(s => errorSet.has(s));
    const missed = errorIds.filter(s => !result.syndromes.includes(s));
    const falsePositives = result.syndromes.filter(s => !errorSet.has(s));
    const exclusionMentions = Object.entries(result.exclusions).filter(([_, v]) => v).map(([k]) => k);

    console.log(`\n  ${label}:`);
    console.log(`    识别到的错误症候: ${identified.join(', ') || '无'} (${identified.length}/${errorIds.length})`);
    console.log(`    遗漏的错误: ${missed.join(', ') || '无'}`);
    console.log(`    额外症候（可能误报）: ${falsePositives.join(', ') || '无'}`);
    console.log(`    提及的排除项: ${exclusionMentions.join(', ') || '无'} (${exclusionMentions.length}/5)`);
  }

  // ===== 关键判断 =====
  console.log(`\n${'='.repeat(78)}`);
  console.log(`  关键判断`);
  console.log(`${'='.repeat(78)}`);

  const t1ErrorCount = treatment1.syndromes.filter(s => errorSet.has(s)).length;
  const t2ErrorCount = treatment2.syndromes.filter(s => errorSet.has(s)).length;
  const t1ExclusionCount = Object.values(treatment1.exclusions).filter(v => v).length;
  const t2ExclusionCount = Object.values(treatment2.exclusions).filter(v => v).length;

  console.log(`\n  错误识别率:  Treat1 ${t1ErrorCount}/${errorIds.length}  |  Treat2 ${t2ErrorCount}/${errorIds.length}`);
  console.log(`  排除项提及:  Treat1 ${t1ExclusionCount}/5  |  Treat2 ${t2ExclusionCount}/5`);

  if (t2ErrorCount >= t1ErrorCount && t2ExclusionCount >= t1ExclusionCount) {
    console.log(`\n  ✅ 批 6 方向验证通过：Treat2 在错误识别和排除项提及上均不劣于 Treat1`);
  } else if (t2ErrorCount > t1ErrorCount || t2ExclusionCount > t1ExclusionCount) {
    console.log(`\n  ✅ 批 6 方向有改善：Treat2 在某些维度优于 Treat1`);
  } else {
    console.log(`\n  ⚠️ 批 6 方向未明显改善：需进一步审视`);
  }
}

main().catch(console.error);

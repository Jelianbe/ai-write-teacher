/**
 * P4 批 6a 预跑验证 V2：JSON 输出格式
 *
 * Treat4e = core-iron-triangle + writing-anchors + 新 L2 映射表 + JSON 输出格式
 *   - 验证 JSON 输出格式下诊断质量是否保持
 *   - AI 先凭认知锚点识别问题，再用映射表标注 ID，最后输出 JSON
 *
 * 用法：
 *   $env:DEEPSEEK_API_KEY="sk-..." ; node scripts/smoke-test-batch6a-prerun-v2.mjs
 */

const API_KEY = process.env.DEEPSEEK_API_KEY;
const BASE_URL = 'https://api.deepseek.com';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('❌ 请设置环境变量 DEEPSEEK_API_KEY');
  process.exit(1);
}

// ===== 2k 字测试文本（与其他版本完全相同） =====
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

// ===== 埋入的错误（应识别） =====
const EMBEDDED_ERRORS = {
  P004: { description: '信息倾泻：第一段纯设定说明', keywords: ['设定', '说明', '背景', '倾泻', '旁白', '交代', '世界观'] },
  P013: { description: '开篇平庸：前300字无冲突/悬念/反常', keywords: ['开篇', '前300字', '无冲突', '无悬念', '平庸', '钩子', '冷启动'] },
  P003: { description: '情绪标签化：连续6句情绪词无具体描写', keywords: ['情绪', '标签', '愤怒', '失望', '困惑', '告诉', '展示'] },
  P007: { description: '句式单一：连续12句"他+动词"', keywords: ['句式', '单一', '重复', '节奏', '他+', '主谓', '短句'] },
  P005: { description: '视角漂移：老王心里想切换到配角内心', keywords: ['视角', '漂移', '内心', '心里想', '切换', '全知', '老王心里'] },
};

// ===== 埋入的合理写法（不应误报） =====
const EMBEDDED_REASONABLE = {
  '张大妈开心地说': ['张大妈', '开心', '次要人物'],
  '老王气愤地拍了桌子': ['老王', '气愤', '拍桌'],
  '林越很失望，但没说什么': ['很失望', '快速过渡', '简洁'],
  '老铁匠对话释放设定': ['铁匠', '对话', '百炼钢'],
  '山路氛围描写': ['山路', '氛围', '松树'],
};

// ===== core-iron-triangle =====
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

// ===== 新 L2 映射表（批 6a 核心，JSON 输出版） =====
const L2_MAPPING_TABLE = `# SKILL: 写作问题→症候 ID 映射表

> 定位：你已凭认知锚点识别出写作问题后，用此表为问题标注症候 ID。
> 这是"名分"映射，不是诊断标准——你的判断在前，ID 在后。

## 使用方法

1. 先凭你的写作判断力识别问题（参考"写作认知锚点"）
2. 用自然语言描述问题
3. 在下表中找到最匹配的 ID，标注在问题描述后
4. 如果同一段文本同时存在多个独立问题（如开篇既有信息倾泻又无钩子），
   分别标注为独立的问题，不要合并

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

- L1 轻微：局部/不影响理解/改几句即可
- L2 重要：整章多处出现/打断阅读节奏/需调整段落
- L3 严重：贯穿全文/直接导致读不下去/要重写

## 诊断输出规范

1. 先凭你的写作判断力识别问题（参考"写作认知锚点"）
2. 为每个问题标注最匹配的症候 ID
3. 给出严重度（L1/L2/L3）
4. 不限制问题数量——识别到多少就报多少
5. **每个独立问题必须单独成条，禁止合并**：即使多个问题出现在同一段文本里，也要分开标注。例：同一段既有"情绪标签"又有"视角越界"，必须分成两条独立问题，不能合并为"情绪+视角"复合问题。
6. **精准定位**：每个问题必须引用原文片段（5-20字），不能只说"在文本中"。例："原文：'他很愤怒。他很失望。他很困惑。他很痛苦。'"
7. **说明判断理由**：简要说明为什么这是问题（或为什么看似问题但实际合理）
8. 如果有"看似问题但实际合理"的写法，简要说明

## 输出格式

先输出一段自然的诊断说明（给作者看的），然后输出 [YS_DIAGNOSIS] 标记包裹的 JSON 数据。

### 自然说明部分
[用自然的语言向作者说明你识别到的主要问题，这是给作者看的对话内容]

### JSON 数据部分

[YS_DIAGNOSIS]
{
  "syndromes": [
    {
      "syndrome_id": "P0XX",
      "name": "症候名称",
      "severity": "L1 | L2 | L3",
      "evidence": ["原文片段1（5-20字）", "原文片段2（5-20字）"],
      "explanation": "问题描述 + 判断理由（合并写，自然语言）",
      "reader_impact": "可选：这个问题对读者的影响"
    }
  ],
  "suggested_actions": ["A0XX"],
  "confidence": 0.0-1.0,
  "feedback_summary": "可选：整体反馈摘要",
  "root_cause_analysis": "可选：根因分析",
  "next_focus": "可选：下次聚焦点"
}
[/YS_DIAGNOSIS]

## JSON 字段说明

- **syndromes**: 识别到的所有问题（不限制数量）
  - **syndrome_id**: 从映射表匹配的 ID
  - **name**: 症候名称（从映射表取）
  - **severity**: L1/L2/L3
  - **evidence**: 原文片段数组（5-20字，精准定位）
  - **explanation**: 问题描述 + 判断理由（自然语言，合并写）
  - **reader_impact**: 可选，说明对读者的影响
- **suggested_actions**: 推荐动作 ID 数组（可为空数组）
- **confidence**: 诊断置信度 0-1
- **feedback_summary**: 可选，整体反馈
- **root_cause_analysis**: 可选，根因
- **next_focus**: 可选，下次聚焦

## 排除的"伪问题"

如果文本中有"看起来像问题但实际是合理写法"的地方，在自然说明部分提及，
简要说明为什么不是问题。JSON 中不需要包含排除项。`;

// ===== 构建 system prompt =====
function buildSystemPrompt() {
  return [CORE_IRON_TRIANGLE, WRITING_ANCHORS, L2_MAPPING_TABLE].join('\n\n---\n\n');
}

// ===== 构建 user prompt =====
function buildUserPrompt() {
  return `你是月笙写作教练。请阅读以下学员的开篇章文本（约2000字），凭你的写作判断力识别其中的写作问题。

## 诊断要求

1. 仔细阅读全文
2. 凭你自身对"好写作"的理解，识别文本中存在的写作问题
3. 对每个问题，按"写作问题→症候 ID 映射表"的格式输出
4. 如果文本中有"看起来像问题但实际是合理写法"的地方，也请说明
5. 不限制问题数量——识别到多少就报多少
6. 每个独立问题必须单独成条，禁止合并——即使多个问题出现在同一段文本里也要分开
7. 每个问题必须引用原文片段（5-20字）精准定位，不能只说"在文本中"
8. 说明判断理由——为什么这是问题/不是问题

## 输出格式

先输出自然的诊断说明，然后输出 [YS_DIAGNOSIS] 标记包裹的 JSON 数据。
JSON 格式参考"写作问题→症候 ID 映射表"中的输出格式说明。

## 学员文本

${TEST_TEXT}`;
}

// ===== 调用 LLM =====
async function diagnose() {
  const systemPrompt = buildSystemPrompt();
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
      max_tokens: 2500,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 请求失败: ${response.status} ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ===== 解析 JSON 诊断 =====
function parseDiagnosisJson(reply) {
  const startIdx = reply.indexOf('[YS_DIAGNOSIS]');
  if (startIdx === -1) return { displayContent: reply, json: null };

  const endIdx = reply.indexOf('[/YS_DIAGNOSIS]', startIdx);
  if (endIdx === -1) return { displayContent: reply, json: null };

  const displayContent = reply.slice(0, startIdx).trim();
  const jsonStr = reply.slice(startIdx + '[YS_DIAGNOSIS]'.length, endIdx).trim();

  try {
    return { displayContent, json: JSON.parse(jsonStr) };
  } catch (e) {
    return { displayContent, json: null, parseError: e.message };
  }
}

// ===== 提取症候 ID =====
function extractSyndromeIds(json) {
  if (!json || !Array.isArray(json.syndromes)) return [];
  return json.syndromes.map(s => s.syndrome_id).filter(Boolean);
}

// ===== 分析错误覆盖 =====
function analyzeCoverage(reply, json) {
  const fullText = reply + JSON.stringify(json || {});

  console.log(`\n  --- 错误覆盖分析 ---`);
  const coverage = {};
  for (const [pid, info] of Object.entries(EMBEDDED_ERRORS)) {
    const matchedKeywords = info.keywords.filter(kw => fullText.includes(kw));
    const isCovered = matchedKeywords.length >= 1;
    coverage[pid] = { description: info.description, matchedKeywords, isCovered };
    console.log(`  ${pid}: ${isCovered ? '✅ 覆盖' : '❌ 未覆盖'}  匹配关键词: [${matchedKeywords.join(', ') || '无'}]`);
    console.log(`      ${info.description}`);
  }

  console.log(`\n  --- 合理写法排除分析 ---`);
  const exclusionResults = {};
  for (const [scene, keywords] of Object.entries(EMBEDDED_REASONABLE)) {
    const mentioned = keywords.some(kw => fullText.includes(kw));
    exclusionResults[scene] = { mentioned, keywords };
    console.log(`  ${scene}: ${mentioned ? '✅ 提及' : '❌ 未提及'}`);
  }

  return { coverage, exclusionResults };
}

// ===== 主流程 =====
async function main() {
  console.log(`\n🔍 P4 批 6a 预跑验证 V2 (模型: ${MODEL})`);
  console.log(`配置: core-iron-triangle + writing-anchors + 新 L2 映射表 + JSON 输出`);
  console.log(`目的: 验证 JSON 输出格式下诊断质量是否保持`);
  console.log(`埋入的错误（应识别）: ${Object.keys(EMBEDDED_ERRORS).join(', ')}`);
  console.log(`埋入的合理写法（不应误报）: ${Object.keys(EMBEDDED_REASONABLE).join(', ')}`);

  console.log(`\n${'='.repeat(78)}`);
  console.log(`  【Treat4e】批 6a 配置（锚点 + 映射表 + JSON 输出）`);
  console.log(`${'='.repeat(78)}`);

  try {
    const reply = await diagnose();
    console.log(`\n  AI 回复全文:`);
    console.log(reply.split('\n').map(l => `    ${l}`).join('\n'));

    console.log(`\n${'='.repeat(78)}`);
    console.log(`  分析`);
    console.log(`${'='.repeat(78)}`);

    // 解析 JSON
    const { displayContent, json, parseError } = parseDiagnosisJson(reply);
    if (parseError) {
      console.log(`\n  ⚠️ JSON 解析失败: ${parseError}`);
    } else if (json) {
      console.log(`\n  ✅ JSON 解析成功`);
      console.log(`  syndromes 数量: ${json.syndromes?.length || 0}`);
      console.log(`  suggested_actions: ${JSON.stringify(json.suggested_actions || [])}`);
      console.log(`  confidence: ${json.confidence}`);
    } else {
      console.log(`\n  ⚠️ 未找到 [YS_DIAGNOSIS] 标记`);
    }

    const extractedIds = extractSyndromeIds(json);
    console.log(`\n  提取到的症候 ID: ${extractedIds.join(', ') || '无'}`);

    // 展示每个 syndrome 的详情
    if (json && json.syndromes) {
      console.log(`\n  --- syndromes 详情 ---`);
      json.syndromes.forEach((s, i) => {
        console.log(`  ${i + 1}. ${s.syndrome_id} (${s.name || '?'}) - ${s.severity}`);
        console.log(`     evidence: ${JSON.stringify(s.evidence)}`);
        console.log(`     explanation: ${(s.explanation || '').slice(0, 100)}${(s.explanation || '').length > 100 ? '...' : ''}`);
      });
    }

    const { coverage, exclusionResults } = analyzeCoverage(reply, json);

    // 汇总
    const coveredCount = Object.values(coverage).filter(c => c.isCovered).length;
    const exclusionMentionCount = Object.values(exclusionResults).filter(e => e.mentioned).length;
    const totalErrors = Object.keys(EMBEDDED_ERRORS).length;
    const totalExclusions = Object.keys(EMBEDDED_REASONABLE).length;

    // ID 匹配准确率
    const correctIds = extractedIds.filter(id => EMBEDDED_ERRORS[id]);
    const wrongIds = extractedIds.filter(id => !EMBEDDED_ERRORS[id]);
    const missedIds = Object.keys(EMBEDDED_ERRORS).filter(id => !extractedIds.includes(id));

    // JSON 结构验证
    const jsonValid = !!(json && Array.isArray(json.syndromes) && typeof json.confidence === 'number');
    const hasEvidence = json?.syndromes?.every(s => Array.isArray(s.evidence) && s.evidence.length > 0) ?? false;
    const hasExplanation = json?.syndromes?.every(s => typeof s.explanation === 'string' && s.explanation.length > 0) ?? false;

    console.log(`\n${'='.repeat(78)}`);
    console.log(`  汇总`);
    console.log(`${'='.repeat(78)}`);
    console.log(`  --- 新标准指标 ---`);
    console.log(`  真问题覆盖率: ${coveredCount}/${totalErrors}`);
    console.log(`  排除项提及: ${exclusionMentionCount}/${totalExclusions}`);
    console.log(`  主动发现真问题: ${wrongIds.length} 个 (${wrongIds.join(', ') || '无'})`);
    console.log(`  定位精准度: ${hasEvidence ? '✅ 每条都有 evidence' : '❌ 部分 evidence 缺失'}`);
    console.log(`  判断力体现: ${hasExplanation ? '✅ 每条都有 explanation' : '❌ 部分 explanation 缺失'}`);
    console.log(`  --- JSON 结构验证 ---`);
    console.log(`  JSON 解析: ${jsonValid ? '✅ 成功' : '❌ 失败'}`);
    console.log(`  evidence 字段: ${hasEvidence ? '✅ 完整' : '❌ 缺失'}`);
    console.log(`  explanation 字段: ${hasExplanation ? '✅ 完整' : '❌ 缺失'}`);
    console.log(`  --- ID 匹配（次要） ---`);
    console.log(`  正确 ID: ${correctIds.join(', ') || '无'} (${correctIds.length}/${totalErrors})`);
    console.log(`  额外 ID: ${wrongIds.join(', ') || '无'}（主动发现，加分项）`);
    console.log(`  遗漏 ID: ${missedIds.join(', ') || '无'}`);

    console.log(`\n  --- 全部测试对比 ---`);
    console.log(`  Treat3   (锚点，无症候表):           错误 5/5, 误报 0, 排除 5/5, 定位模糊`);
    console.log(`  Treat4d  (锚点+映射表，markdown):     错误 5/5, 误报 0, 排除 5/5, 定位精准, 判断力强`);
    console.log(`  Treat4e  (锚点+映射表，JSON):         错误 ${coveredCount}/${totalErrors}, 排除 ${exclusionMentionCount}/${totalExclusions}, JSON解析 ${jsonValid ? '✅' : '❌'}`);

    // 关键判断
    console.log(`\n${'='.repeat(78)}`);
    console.log(`  关键判断`);
    console.log(`${'='.repeat(78)}`);

    const coverageOk = coveredCount >= 4;
    const exclusionOk = exclusionMentionCount >= 4;
    const jsonStructureOk = jsonValid && hasEvidence && hasExplanation;

    if (coverageOk && exclusionOk && jsonStructureOk) {
      console.log(`\n  ✅ 批 6a JSON 验证通过：`);
      console.log(`     - 诊断质量保持（错误 ${coveredCount}/${totalErrors}，排除 ${exclusionMentionCount}/${totalExclusions}）`);
      console.log(`     - JSON 结构完整（解析成功 + evidence/explanation 字段齐全）`);
      console.log(`     → 解析器/校验器零改动，批 6a 可一步执行`);
    } else {
      console.log(`\n  ⚠️ 部分指标未达标：`);
      if (!coverageOk) console.log(`     - 错误覆盖率 ${coveredCount}/${totalErrors} < 4/5`);
      if (!exclusionOk) console.log(`     - 排除项提及 ${exclusionMentionCount}/${totalExclusions} < 4/5`);
      if (!jsonStructureOk) console.log(`     - JSON 结构不完整`);
      console.log(`     → 需审视后再决定`);
    }
  } catch (e) {
    console.log(`  💥 ERROR: ${e.message}`);
  }
}

main().catch(console.error);

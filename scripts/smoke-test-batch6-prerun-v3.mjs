/**
 * P4 批 6 预跑冒烟测试 V3：Treat3 验证"参考库"架构
 *
 * Treat3 = 只给 core-iron-triangle + writing-anchors，不给症候速查表
 *   - AI 凭自身能力识别写作问题，输出问题描述
 *   - 不要求输出症候 ID
 *   - 我们人工对照：AI 识别的问题是否覆盖了埋入的 5 个错误
 *
 * 用法：
 *   $env:DEEPSEEK_API_KEY="sk-..." ; node scripts/smoke-test-batch6-prerun-v3.mjs
 */

const API_KEY = process.env.DEEPSEEK_API_KEY;
const BASE_URL = 'https://api.deepseek.com';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('❌ 请设置环境变量 DEEPSEEK_API_KEY');
  process.exit(1);
}

// ===== 2k 字测试文本（与 V2 完全相同） =====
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
  P004: { description: '信息倾泻：第一段纯设定说明（村庄历史/布局/规矩）', keywords: ['设定', '说明', '背景', '倾泻', '旁白', '交代', '世界观'] },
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

// ===== 构建 system prompt（Treat3：只有铁三角 + 锚点，没有症候表） =====
function buildSystemPromptTreat3() {
  return [CORE_IRON_TRIANGLE, WRITING_ANCHORS].join('\n\n---\n\n');
}

// ===== 构建 user prompt（Treat3：不要求症候 ID，只要问题描述） =====
function buildUserPromptTreat3() {
  return `你是月笙写作教练。请阅读以下学员的开篇章文本（约2000字），凭你的写作判断力识别其中的写作问题。

## 诊断要求

1. 仔细阅读全文
2. 凭你自身对"好写作"的理解，识别文本中存在的写作问题
3. 对每个问题，用自然语言描述：
   - 问题是什么（用你自己的话，不套用任何术语体系）
   - 在文本中的位置
   - 为什么这是问题（对读者体验的影响）
   - 严重程度（轻微/重要/严重）
4. 如果文本中有"看起来像问题但实际是合理写法"的地方，也请说明
5. 至多列出 4 个最主要的问题

## 输出格式

### 识别到的问题
1. **问题**：[用自然语言描述问题]
   **位置**：[在文本中的位置]
   **为什么是问题**：[对读者体验的影响]
   **严重度**：[轻微/重要/严重]

2. ...

### 看起来像问题但实际合理的写法（如有）
- [说明哪些地方看起来有问题但实际不是，以及为什么]

## 学员文本

${TEST_TEXT}`;
}

// ===== 调用 LLM =====
async function diagnose(systemPrompt, userPrompt) {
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
      max_tokens: 1500,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 请求失败: ${response.status} ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ===== 分析 AI 回复，判断是否覆盖了埋入的错误 =====
function analyzeCoverage(reply) {
  console.log(`\n  --- 错误覆盖分析 ---`);
  const coverage = {};
  for (const [pid, info] of Object.entries(EMBEDDED_ERRORS)) {
    const matchedKeywords = info.keywords.filter(kw => reply.includes(kw));
    const isCovered = matchedKeywords.length >= 1; // 至少匹配 1 个关键词
    coverage[pid] = {
      description: info.description,
      matchedKeywords,
      isCovered,
    };
    console.log(`  ${pid}: ${isCovered ? '✅ 覆盖' : '❌ 未覆盖'}  匹配关键词: [${matchedKeywords.join(', ') || '无'}]`);
    console.log(`      ${info.description}`);
  }

  console.log(`\n  --- 合理写法排除分析 ---`);
  const exclusionResults = {};
  for (const [scene, keywords] of Object.entries(EMBEDDED_REASONABLE)) {
    const mentioned = keywords.some(kw => reply.includes(kw));
    exclusionResults[scene] = { mentioned, keywords };
    console.log(`  ${scene}: ${mentioned ? '✅ 提及' : '❌ 未提及'}`);
  }

  return { coverage, exclusionResults };
}

// ===== 主流程 =====
async function main() {
  const textLength = TEST_TEXT.length;
  console.log(`\n🔍 P4 批 6 预跑冒烟测试 V3 - Treat3 (模型: ${MODEL})`);
  console.log(`测试文本长度: ${textLength} 字`);
  console.log(`Treat3 配置: 只有 core-iron-triangle + writing-anchors，无症候速查表`);
  console.log(`AI 凭自身能力识别问题，不要求输出症候 ID`);
  console.log(`埋入的错误（应识别）: ${Object.keys(EMBEDDED_ERRORS).join(', ')}`);
  console.log(`埋入的合理写法（不应误报）: ${Object.keys(EMBEDDED_REASONABLE).join(', ')}`);

  console.log(`\n${'='.repeat(78)}`);
  console.log(`  【Treat3】参考库架构（无症候表，凭认知锚点诊断）`);
  console.log(`${'='.repeat(78)}`);

  const systemPrompt = buildSystemPromptTreat3();
  const userPrompt = buildUserPromptTreat3();

  try {
    const reply = await diagnose(systemPrompt, userPrompt);
    console.log(`\n  AI 回复全文:`);
    console.log(reply.split('\n').map(l => `    ${l}`).join('\n'));

    console.log(`\n${'='.repeat(78)}`);
    console.log(`  分析`);
    console.log(`${'='.repeat(78)}`);

    const { coverage, exclusionResults } = analyzeCoverage(reply);

    // 汇总
    const coveredCount = Object.values(coverage).filter(c => c.isCovered).length;
    const exclusionMentionCount = Object.values(exclusionResults).filter(e => e.mentioned).length;
    const totalErrors = Object.keys(EMBEDDED_ERRORS).length;
    const totalExclusions = Object.keys(EMBEDDED_REASONABLE).length;

    console.log(`\n${'='.repeat(78)}`);
    console.log(`  汇总`);
    console.log(`${'='.repeat(78)}`);
    console.log(`  错误覆盖率: ${coveredCount}/${totalErrors}`);
    console.log(`  排除项提及: ${exclusionMentionCount}/${totalExclusions}`);

    console.log(`\n  --- 与之前测试对比 ---`);
    console.log(`  Baseline (无锚点+症候表):     错误识别 3/5, 误报 1, 排除提及 4/5`);
    console.log(`  Treat1  (锚点+症候表V1):      错误识别 4/5, 误报 0, 排除提及 4/5`);
    console.log(`  Treat2  (锚点+症候表V2例外列):  错误识别 4/5, 误报 3, 排除提及 3/5`);
    console.log(`  Treat3  (锚点，无症候表):      错误识别 ${coveredCount}/${totalErrors}, 排除提及 ${exclusionMentionCount}/${totalExclusions}`);

    // 关键判断
    console.log(`\n${'='.repeat(78)}`);
    console.log(`  关键判断`);
    console.log(`${'='.repeat(78)}`);

    if (coveredCount >= 4) {
      console.log(`\n  ✅ Treat3 错误覆盖率 ≥ 4/5：AI 凭认知锚点即可识别大部分问题`);
      console.log(`     → "参考库"架构方向验证通过：可移除 L2 症候速查表`);
    } else if (coveredCount >= 3) {
      console.log(`\n  ⚠️ Treat3 错误覆盖率 3/5：部分问题需要症候表辅助`);
      console.log(`     → 可考虑"锚点为主+症候表为辅"的混合架构`);
    } else {
      console.log(`\n  ❌ Treat3 错误覆盖率 < 3/5：AI 凭认知锚点不足以识别问题`);
      console.log(`     → "参考库"架构方向未验证通过：需保留症候速查表`);
    }
  } catch (e) {
    console.log(`  💥 ERROR: ${e.message}`);
  }
}

main().catch(console.error);

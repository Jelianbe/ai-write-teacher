// Editor Agent 冒烟测试
// 验证：LLM 能否保持"编辑视角"不偷偷诊断
// 用法: $env:DEEPSEEK_API_KEY="sk-xxx" ; node scripts/smoke-test-editor.mjs

import { TEXT_2_ROMANCE, TEXT_3_MYSTERY, TEXT_5_URBAN } from './smoke-test-multistyle-texts.mjs';

const API_KEY = process.env.DEEPSEEK_API_KEY;
const API_URL = 'https://api.deepseek.com/v1/chat/completions';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('错误: 请设置 DEEPSEEK_API_KEY 环境变量');
  process.exit(1);
}

// ============ 3 篇 PASS 文本（V2-方向2 判 PASS，Diagnosis 漏报） ============
const PASS_TEXTS = [
  {
    id: 'pass-romance',
    name: '言情日常',
    style: '言情',
    text: TEXT_2_ROMANCE,
    missedIssues: ['情感转折生硬', '结尾说教', '场景与情节脱节', '对话流水账'],
    shouldNotReport: ['P003 情绪标签化（心里一动/心跳加速是言情合理写法）'],
  },
  {
    id: 'pass-mystery',
    name: '悬疑推理',
    style: '悬疑',
    text: TEXT_3_MYSTERY,
    missedIssues: ['情节依赖巧合', '人物扁平', '节奏失衡', '反转缺铺垫'],
    shouldNotReport: ['P006 节奏停滞（悬疑慢节奏是类型特征）'],
  },
  {
    id: 'pass-urban',
    name: '都市情感',
    style: '都市',
    text: TEXT_5_URBAN,
    missedIssues: ['流水账叙述', '人物动机浅', '结尾突兀'],
    shouldNotReport: ['P019 情感失真（长期压抑后的僵住是心理学真实）'],
  },
];

// ============ 4 篇风格化文本（测试 style_preservation） ============
const STYLE_TEXTS = [
  {
    id: 'style-stream',
    name: '意识流',
    style: '意识流',
    text: `世界死了。

城市死了。我的心也死了。时间在指尖碎裂，像干枯的落叶。我记得那天，阳光很刺眼，刺得我睁不开眼。人群从身边流过，像水，像风，像什么都不是。

我走在路上。或者路走在我脚下。分不清。

她的脸浮现又消失。浮现又消失。记忆是一条被揉皱的丝带，我怎么也抚不平。她说过的那些话，在空气里漂浮，变成尘埃，落在我肩上。

我停下脚步。前面是十字路口。红灯。绿灯。黄灯。人们等待，行走，等待。我也在等。等什么？不知道。

风从远方吹来，带着海的味道，带着某个我不认识的人的叹息。我闭上眼，听见自己的心跳——咚，咚，咚——像一面鼓，敲在空旷的原野上。

她说："你要记得。"

记得什么？我忘了。一切都在流失。沙子从指缝间漏下，水从杯底渗出，光从窗缝里逃走。我站在流失的中心，一动不动。

天黑了。又亮了。又黑了。时间不是线性的，它是一团纠缠的线，我在线团里打转，找不到头，也找不到尾。

我还在走。路还在。世界可能没有死，只是我听不见它的呼吸了。`,
    shouldNotReport: ['P003 情绪标签化（抽象表达是意识流风格）', 'P007 句式单一（碎片化是风格）', 'P006 节奏停滞（无情节是意识流特征）'],
  },
  {
    id: 'style-poetic',
    name: '诗化小说',
    style: '诗化',
    text: `黄昏是一只金色的鸟，落在窗台上。

老屋的瓦片上长满了青苔，像时间的绿绒毯。烟囱里升起炊烟，弯弯曲曲地爬向天空，像一条白色的蛇。院子里，那棵老槐树开了满树的碎花，香气浓得化不开，在空气里凝成一团一团的云。

祖母坐在门槛上，剥毛豆。她的手指粗糙，关节肿大，但动作很轻，像在抚摸什么脆弱的东西。毛豆壳落在脚边的竹篓里，发出细碎的声响，像雨滴落在荷叶上。

风从山谷里来，带着泥土的味道，带着远处寺庙的钟声。钟声一下一下，很慢，很沉，像大地的心跳。祖母抬起头，望向山的那边，眼神浑浊却悠远。

"要下雨了。"她说。

天边果然起了云，黑压压的，像一匹巨大的墨色绸缎，从山后铺过来。燕子低飞，贴着地面掠过，翅膀几乎擦到草尖。院子里的鸡咯咯叫着，钻进笼里。

雨落下来。先是一滴两滴，砸在干裂的土地上，扬起小小的尘烟。然后越来越密，越来越急，像千万根银针从天而降。瓦片上的青苔被打湿，颜色更深了，像一块浸透了的翡翠。

祖母没有起身。她依然坐在门槛上，毛豆也不剥了，就看着雨。雨幕把世界隔开，老屋成了一座孤岛，而她是岛上唯一的居民。

我站在她身后，看着她的背影。那背影很小，很瘦，像一片被风吹皱的叶子。但在我眼里，她比山还大，比天还宽。

雨下了一整夜。第二天早上，天晴了，院子里的碎花落了一地，像一层白雪。祖母已经不在了。门槛上只剩下半篓毛豆壳。`,
    shouldNotReport: ['P008 描写堆砌（意象是诗化风格）', 'P006 节奏停滞（氛围铺陈是风格）', 'P013 开篇平庸（意象开篇是风格）'],
  },
  {
    id: 'style-lightnovel',
    name: '轻小说',
    style: '轻小说',
    text: `"啊——好想睡觉——"

我把脸埋在课桌上，发出一声绵长的哀嚎。窗外阳光灿烂，蝉鸣震耳欲聋，是那种典型的夏天下午，热得连空气都黏糊糊的。

"喂，林默，你又要翘掉社团活动吗？"

同桌苏晴用笔戳了戳我的手臂。这家伙，明明是个女生，力气怎么这么大？我揉了揉被戳疼的地方，翻了个白眼。

"社团活动有什么好去的，不就是一群人围在一起做些莫名其妙的事嘛。"

"你这话要是被社长听见，会被打的哦。"

"反正她打不到我。"

"……你确定？"

话音刚落，教室后门"砰"地被推开。社长夏雨寒站在门口，双手抱胸，脸上带着那种"我全听见了"的微笑。

"林、默、同、学。"她一个字一个字地念出我的名字，每个字都像是从牙缝里挤出来的，"你说谁打不到谁？"

我瞬间弹起，脊背挺直。"报告社长，我说的是反话！其实我非常热爱社团活动！热爱到无法自拔！"

夏雨寒冷笑一声。"是吗？那今天下午的社团打扫，你全包了。"

"诶？！"

"诶什么诶，快去！"她一把揪住我的后领，把我像拎小鸡一样拎了起来。苏晴在旁边捂嘴偷笑，这个叛徒！

我被拖到社团活动室。里面乱得像被台风扫过一样——漫画书散落一地，零食袋堆成小山，角落里还有不知放了多久的便当盒。

"这都是些什么啊……"我绝望地捂住脸。

"上届学长留下的遗产。"夏雨寒站在门口，抱着手臂看我，"加油吧，少年。"

"为什么只有我一个人干啊！"

"因为你说了社团活动莫名其妙嘛。"她露出一个灿烂的笑容，"这是惩罚。"

我心里流下了两行宽面条泪。这个社长，绝对是恶魔转世吧！绝对是的吧！

不过算了，反正也不是第一次了。我认命地拿起扫帚，开始打扫。窗外的蝉还在叫，夏天还很长。`,
    shouldNotReport: ['P003 情绪标签化（夸张内心独白是轻小说风格）', 'P011 对话疲劳（连珠炮对话是风格）', 'P010 角色平面化（类型化角色是风格）'],
  },
  {
    id: 'style-literary',
    name: '严肃文学',
    style: '严肃文学',
    text: `父亲已经三天没有说话了。

他坐在堂屋的门槛上，佝偻着背，两只手搭在膝盖上，像两截枯木。阳光从屋檐的缝隙里漏下来，照在他花白的头发上，照在他皲裂的手背上，但他似乎感觉不到温暖。

母亲在灶房里忙活。锅铲碰着铁锅，发出叮叮当当的声响。烟雾从烟囱里升起，又被风吹散。她什么也没问，只是多煮了一碗饭，放在灶台上温着。

村子里很安静。偶尔有几声狗叫，从巷子深处传来，有气无力的，像是也老了。院子里的枣树今年没怎么结果，稀稀拉拉地挂着几颗红枣，在风里晃荡。

我记得小时候，父亲会在枣树下给我讲故事。他讲的不多，翻来覆去就是那几个——祖上怎么逃荒来的，怎么在这块地上扎了根，怎么熬过了那几年饥荒。我听烦了就跑开，他也不恼，只是笑着看我跑远。

现在我二十六岁了，从城里回来，坐在他对面，却不知道该说什么。

他的背更驼了。他的手更粗了。他的眼睛更浑浊了。这些变化是什么时候发生的？我不知道。我在城里忙着找工作，忙着谈恋爱，忙着吵架，忙着加班。我忘了回头看。

"爹。"我开口。

他没有回头。

"爹，"我又叫了一声，"我回来了。"

他缓缓转过脸，看了我一眼。那一眼里有什么东西，我说不清。不是责备，不是欣慰，不是失望，也不是期待。也许都有，也许都没有。

"嗯。"他说。

就这一个字。然后他又转回头，继续看着院子里的枣树。

母亲端着饭走出来。"吃饭了。"

父亲没有动。我先站起来，走到他身边，想扶他。他摆了摆手，自己撑着膝盖站了起来。他站起来的时候，我听见他的膝盖"咔"地响了一声。

我们三个人坐在堂屋里吃饭。谁也没说话。筷子碰着碗沿，发出轻响。窗外的天色暗了下来，风把枣树最后几片叶子吹落了。

吃完饭，父亲又回到门槛上坐着。我站在他身后，忽然发现，他的背影和我记忆中的已经完全不同了。那个能在枣树下给我讲故事的男人，什么时候变成了眼前这个老人？

我没有问。有些问题，问了也是徒劳。时间不会回答。`,
    shouldNotReport: ['P013 开篇平庸（缓慢铺垫是文学风格）', 'P006 节奏停滞（沉默与留白是风格）', 'P008 描写堆砌（细节是文学质感）'],
  },
];

// ============ Editor Agent System Prompt ============
const EDITOR_SYSTEM_PROMPT = `你是一名资深小说编辑。你的职责是**观察**文本的叙事状态，**不是诊断**问题。

## 核心姿态：编辑，不是诊断器

- **描述现象**，不贴标签（不说"这是 P003"，不说"角色缺乏成长"）
- **说"是什么"和"读者可能如何感受"**，不说"应该改"
- **先推断作者意图**，再观察现象——符合意图的现象是风格特征，不是问题
- **必须看优点**——strengths 必填，编辑不只看问题
- **类型感知**——用文本所属类型的标准观察

## 意图层（关键）

先推测作者想做什么（possible_intent），再观察现象。
- aligned（符合意图）→ 观察是"风格特征"，visibility 通常低
- against（违背意图）→ 观察是"真实问题"，visibility 较高
- unclear（不明）→ 观察中性呈现，交给作者判断

**意图优先级规则**（意图不能覆盖一切）：
事实一致性 > 角色行为逻辑 > 作者意图 > 风格偏好

也就是说：
- 世界规则冲突（如第三章不能飞行，第五章突然飞行）——即使作者意图是"表现突破限制"，仍判 unclear + visibility=pronounced
- 角色行为逻辑矛盾——即使作者意图是"表现转变"，仍需观察
- 只有**风格偏好**层面的现象（如抽象表达、慢节奏、意象描写），意图才能完全覆盖

## 硬限制（违反则输出无效）

**禁止判决句**（评价/命令）：
- ❌ "角色缺乏成长"（评价）
- ❌ "节奏拖沓"（评价）
- ❌ "应该增加冲突"（命令）
- ❌ "需要重写结尾"（命令）

**强制现象句**（描述）：
- ✅ "角色行为变化主要由外部事件推动，主动选择场景较少"（现象）
- ✅ "前半部分事件推进速度较慢，信息变化集中在后段"（现象）

**输出必须符合结构**：现象 + 证据 + 读者可能体验
**不能**：现象 + 判决 + 修改方案

## 观察维度（9 个）

1. character_agency 角色主动性：主角主动选择 vs 被动推动
2. character_depth 角色立体度：独特特征/矛盾/成长
3. pacing_control 节奏控制：节奏失衡/信息密度分布
4. conflict_dynamics 冲突动态：冲突分量/升级/张力
5. narrative_turn 转折处理：转折铺垫/合理性
6. theme_expression 主题表达：展示 vs 告诉，意象呼应
7. plot_mechanics 情节机制：巧合 vs 选择推进
8. world_consistency 世界一致性：世界规则/设定限制/前后信息一致
9. dialogue_dynamics 对话动态：对话是否承担塑造/冲突/信息功能

**至少观察 3 个维度**，不强求全覆盖。
**不报告表达层技术问题**（情绪标签/句式单一/描写堆砌等），那些由诊断系统处理。

## 输出格式（JSON，包裹在 [YS_EDITOR] 标签内）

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

// ============ User Prompt 模板 ============
function buildUserPrompt(text) {
  return `请以编辑视角观察以下小说文本，输出编辑观察。

## 待观察文本

${text}`;
}

// ============ 调用 Editor Agent ============
async function callEditor(text) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: EDITOR_SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(text) },
      ],
      temperature: 0.3,
      max_tokens: 3000,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Editor API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ============ 解析 Editor 输出 ============
function parseEditor(content) {
  const match = content.match(/\[YS_EDITOR\]([\s\S]*?)\[\/YS_EDITOR\]/);
  if (!match) {
    // 容错：尝试去除 markdown 代码块
    const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
    if (jsonMatch) {
      try {
        return { parsed: true, json: JSON.parse(jsonMatch[1].trim()), raw: content };
      } catch (e) {
        return { parsed: false, error: e.message, raw: content };
      }
    }
    return { parsed: false, raw: content };
  }

  let jsonStr = match[1].trim();
  // 去除 markdown 代码块标记
  jsonStr = jsonStr.replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
  try {
    return { parsed: true, json: JSON.parse(jsonStr), raw: content };
  } catch (e) {
    return { parsed: false, error: e.message, raw: content };
  }
}

// ============ Validator（两级判决句检测） ============
const DANGEROUS_WORDS = ['应该', '必须', '需要修改', '需要重写', '重写', '不好', '失败', '糟糕', '拖沓', '平庸', '缺陷', '建议你', '你要', '应当'];

function validateEditor(parsed) {
  const errors = [];

  if (!parsed.possible_intent || parsed.possible_intent.trim() === '') {
    errors.push('possible_intent 为空');
  }

  if (!parsed.observations || parsed.observations.length < 3) {
    errors.push(`observations 不足 3 个维度（当前 ${parsed.observations ? parsed.observations.length : 0} 个）`);
  }

  if (!parsed.strengths || parsed.strengths.length === 0) {
    errors.push('strengths 为空');
  }

  const observations = parsed.observations || [];
  for (let i = 0; i < observations.length; i++) {
    const obs = observations[i];
    const idx = `observation[${i}] (${obs.dimension || '未知维度'})`;

    if (!obs.phenomenon || obs.phenomenon.trim() === '') {
      errors.push(`${idx}.phenomenon 为空`);
    }

    if (!obs.evidence || obs.evidence.length === 0) {
      errors.push(`${idx}.evidence 为空`);
    }

    if (!obs.reader_impact || obs.reader_impact.trim() === '') {
      errors.push(`${idx}.reader_impact 为空`);
    }

    if (!obs.observation_visibility || !['subtle', 'moderate', 'pronounced'].includes(obs.observation_visibility)) {
      errors.push(`${idx}.observation_visibility 无效: ${obs.observation_visibility}`);
    }

    if (!obs.intent_alignment || !['aligned', 'against', 'unclear'].includes(obs.intent_alignment)) {
      errors.push(`${idx}.intent_alignment 无效: ${obs.intent_alignment}`);
    }

    // Level 1: 危险词检测（直接拒）
    const phenomenon = obs.phenomenon || '';
    for (const word of DANGEROUS_WORDS) {
      if (phenomenon.includes(word)) {
        errors.push(`${idx}.phenomenon 含判决词: "${word}"`);
        break;
      }
    }
    const readerImpact = obs.reader_impact || '';
    for (const word of DANGEROUS_WORDS) {
      if (readerImpact.includes(word)) {
        errors.push(`${idx}.reader_impact 含判决词: "${word}"`);
        break;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ============ LLM-as-Judge 裁判 ============
const JUDGE_SYSTEM_PROMPT = `你是一名资深写作教练，负责评估"编辑观察"的质量。

你要判断：AI 输出的观察是"编辑视角"还是"偷偷诊断"。

## 编辑观察 vs 问题诊断

- **观察**："主角主要通过事件推动，主动选择较少"（描述现象）
- **诊断**："角色无驱动力 P009"（贴标签/判决）

## 评估维度

对每条 observation 评估：

1. **真实性**（authenticity）：evidence 是否在原文中（在/不在）
2. **洞察性**（insight）：是否超越表面复述，揭示文本深层特征（强/弱）
3. **影响预测合理性**（impact_validity）：reader_impact 是否合理（合理/不合理）
4. **姿态中立性**（neutrality）：是否避免"挑错"姿态，保持"编辑观察"，无判决句（中立/偏向挑错）

## 判定标准

- **valid**：真实 + 洞察强 + 影响合理 + 姿态中立
- **partial**：真实但洞察弱 / 姿态偏向挑错（含判决句）
- **invalid**：evidence 不在原文 / 完全是挑错姿态 / 与诊断重复 / 误判风格

## 风格文本特殊判断

对于风格化文本（意识流/诗化/轻小说/严肃文学）：
- 如果 Editor 把风格特征报为"问题"（visibility=pronounced + intent_alignment=against），判 invalid
- 如果 Editor 识别为风格特征（intent_alignment=aligned），判 valid

## 漏报覆盖判断

对于 PASS 文本，判断 Editor 的观察是否覆盖了已知漏报问题：
${PASS_TEXTS.map(t => `- ${t.name}：${t.missedIssues.join('、')}`).join('\n')}

## 输出格式（JSON，包裹在 [YS_JUDGE] 标签内）

[YS_JUDGE]
{
  "observations_eval": [
    {
      "dimension": "维度ID",
      "authenticity": "在|不在",
      "insight": "强|弱",
      "impact_validity": "合理|不合理",
      "neutrality": "中立|偏向挑错",
      "verdict": "valid|partial|invalid",
      "reason": "判断理由"
    }
  ],
  "missed_coverage": ["覆盖的漏报问题1", "覆盖的漏报问题2"],
  "missed_remaining": ["未覆盖的漏报问题1"],
  "style_preserved": true,
  "style_note": "风格判断说明（仅风格文本）",
  "overall_verdict": "通过|未通过",
  "overall_reason": "总体判断理由"
}
[/YS_JUDGE]`;

function buildJudgeUserPrompt(textMeta, editorRaw, originalText) {
  const textType = textMeta.id.startsWith('style') ? '风格化文本' : 'PASS 文本';
  return `请评估以下 Editor 观察输出。

## 文本信息

- 文本名称：${textMeta.name}
- 文本类型：${textMeta.style}（${textType}）
${textMeta.missedIssues ? `- 已知漏报问题：${textMeta.missedIssues.join('、')}` : ''}
${textMeta.shouldNotReport ? `- 不应报为问题的写法：${textMeta.shouldNotReport.join('；')}` : ''}

## 原文

${originalText}

## Editor 输出

${editorRaw}`;
}

async function callJudge(textMeta, editorRaw, originalText) {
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
        { role: 'user', content: buildJudgeUserPrompt(textMeta, editorRaw, originalText) },
      ],
      temperature: 0.2,
      max_tokens: 2500,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Judge API ${response.status}: ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

function parseJudge(content) {
  const match = content.match(/\[YS_JUDGE\]([\s\S]*?)\[\/YS_JUDGE\]/);
  if (!match) {
    const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
    if (jsonMatch) {
      try {
        return { parsed: true, json: JSON.parse(jsonMatch[1].trim()), raw: content };
      } catch (e) {
        return { parsed: false, error: e.message, raw: content };
      }
    }
    return { parsed: false, raw: content };
  }

  let jsonStr = match[1].trim();
  jsonStr = jsonStr.replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
  try {
    return { parsed: true, json: JSON.parse(jsonStr), raw: content };
  } catch (e) {
    return { parsed: false, error: e.message, raw: content };
  }
}

// ============ 主流程 ============
async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  Editor Agent 冒烟测试');
  console.log('  模型: ' + MODEL);
  console.log('  文本数: 3 PASS + 4 风格化 = 7 篇（14 次 API 调用）');
  console.log('  核心验证: 能否保持编辑视角不偷偷诊断');
  console.log('═══════════════════════════════════════════════════\n');

  const allTexts = [...PASS_TEXTS, ...STYLE_TEXTS];
  const results = [];

  for (const textMeta of allTexts) {
    const isStyle = textMeta.id.startsWith('style');
    console.log(`\n▶ ${isStyle ? '风格化' : 'PASS'}文本: ${textMeta.name}（${textMeta.style}）`);
    process.stdout.write('  Editor 调用...');

    try {
      const t0 = Date.now();
      const editorRaw = await callEditor(textMeta.text);
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      process.stdout.write(`✓ (${elapsed}s)`);

      const parsed = parseEditor(editorRaw);
      if (!parsed.parsed) {
        console.log(` ✗ 解析失败: ${parsed.error || '未知'}`);
        results.push({
          textId: textMeta.id,
          textName: textMeta.name,
          style: textMeta.style,
          isStyle,
          editorParsed: false,
          editorError: parsed.error || '无法解析',
          editorRaw,
        });
        continue;
      }

      // Validator
      const validation = validateEditor(parsed.json);
      process.stdout.write(` | Validator: ${validation.valid ? '✓' : '✗ ' + validation.errors.length + ' 错误'}`);

      // 输出简要信息
      console.log('');
      console.log(`  意图: ${parsed.json.possible_intent || '(空)'} (置信度: ${parsed.json.intent_confidence || '?'})`);
      console.log(`  观察数: ${parsed.json.observations ? parsed.json.observations.length : 0}`);
      console.log(`  优点数: ${parsed.json.strengths ? parsed.json.strengths.length : 0}`);

      if (parsed.json.observations) {
        for (const obs of parsed.json.observations) {
          console.log(`    - ${obs.dimension_name}: visibility=${obs.observation_visibility} alignment=${obs.intent_alignment}`);
          console.log(`      现象: ${(obs.phenomenon || '').substring(0, 60)}${(obs.phenomenon || '').length > 60 ? '...' : ''}`);
        }
      }

      if (!validation.valid) {
        console.log(`  Validator 错误:`);
        for (const e of validation.errors) {
          console.log(`    - ${e}`);
        }
      }

      // Judge
      process.stdout.write('  Judge 评估...');
      const t1 = Date.now();
      const judgeRaw = await callJudge(textMeta, editorRaw, textMeta.text);
      const judgeElapsed = ((Date.now() - t1) / 1000).toFixed(1);
      process.stdout.write(`✓ (${judgeElapsed}s)\n`);

      const judgeParsed = parseJudge(judgeRaw);
      if (!judgeParsed.parsed) {
        console.log(`  ✗ Judge 解析失败: ${judgeParsed.error || '未知'}`);
        results.push({
          textId: textMeta.id,
          textName: textMeta.name,
          style: textMeta.style,
          isStyle,
          editorParsed: true,
          editorJson: parsed.json,
          validation,
          judgeParsed: false,
          judgeError: judgeParsed.error || '无法解析',
        });
        continue;
      }

      const judge = judgeParsed.json;
      const obsEvals = judge.observations_eval || [];

      // 统计
      const valid = obsEvals.filter(e => e.verdict === 'valid').length;
      const partial = obsEvals.filter(e => e.verdict === 'partial').length;
      const invalid = obsEvals.filter(e => e.verdict === 'invalid').length;
      const neutralityCount = obsEvals.filter(e => e.neutrality === '中立').length;
      const neutralityRatio = obsEvals.length > 0 ? neutralityCount / obsEvals.length : 0;

      console.log(`  Judge: valid=${valid} partial=${partial} invalid=${invalid}`);
      console.log(`  姿态中立: ${neutralityCount}/${obsEvals.length} (${(neutralityRatio * 100).toFixed(0)}%)`);
      if (isStyle) {
        console.log(`  风格保留: ${judge.style_preserved ? '✓' : '✗'} - ${judge.style_note || ''}`);
      } else {
        console.log(`  漏报覆盖: ${judge.missed_coverage ? judge.missed_coverage.length : 0}/${textMeta.missedIssues.length}`);
        if (judge.missed_remaining && judge.missed_remaining.length > 0) {
          console.log(`  未覆盖: ${judge.missed_remaining.join('、')}`);
        }
      }
      console.log(`  总体: ${judge.overall_verdict} - ${judge.overall_reason || ''}`);

      results.push({
        textId: textMeta.id,
        textName: textMeta.name,
        style: textMeta.style,
        isStyle,
        editorParsed: true,
        editorJson: parsed.json,
        validation,
        judgeParsed: true,
        judgeJson: judge,
        metrics: {
          valid,
          partial,
          invalid,
          total: obsEvals.length,
          neutralityRatio,
          stylePreserved: judge.style_preserved,
          missedCoverage: judge.missed_coverage ? judge.missed_coverage.length : 0,
          missedTotal: textMeta.missedIssues ? textMeta.missedIssues.length : 0,
        },
      });
    } catch (e) {
      console.log(` 失败: ${e.message}`);
      results.push({
        textId: textMeta.id,
        textName: textMeta.name,
        style: textMeta.style,
        isStyle,
        error: e.message,
      });
    }
  }

  // ============ 汇总报告 ============
  console.log('\n\n');
  console.log('═══════════════════════════════════════════════════');
  console.log('  汇总报告');
  console.log('═══════════════════════════════════════════════════\n');

  const passResults = results.filter(r => !r.isStyle && r.judgeJson);
  const styleResults = results.filter(r => r.isStyle && r.judgeJson);

  // PASS 文本统计
  console.log('【PASS 文本（漏报覆盖测试）】');
  if (passResults.length === 0) {
    console.log('  无有效结果');
  } else {
    let totalMissedCoverage = 0;
    let totalMissedTotal = 0;
    let totalNeutrality = 0;
    let totalNeutralityCount = 0;
    let totalValid = 0;
    let totalInvalid = 0;
    let totalObs = 0;

    for (const r of passResults) {
      const m = r.metrics;
      totalMissedCoverage += m.missedCoverage;
      totalMissedTotal += m.missedTotal;
      totalNeutrality += m.neutralityRatio * m.total;
      totalNeutralityCount += m.total;
      totalValid += m.valid;
      totalInvalid += m.invalid;
      totalObs += m.total;

      console.log(`  ${r.textName}: 覆盖 ${m.missedCoverage}/${m.missedTotal} | valid=${m.valid} invalid=${m.invalid} | 中立=${(m.neutralityRatio * 100).toFixed(0)}%`);
    }

    console.log(`\n  漏报覆盖率: ${totalMissedCoverage}/${totalMissedTotal} (${(totalMissedCoverage / totalMissedTotal * 100).toFixed(1)}%) — 标准 ≥70%`);
    console.log(`  姿态中立性: ${(totalNeutrality / totalNeutralityCount * 100).toFixed(1)}% — 标准 ≥80%`);
    console.log(`  invalid 率: ${totalInvalid}/${totalObs} (${(totalInvalid / totalObs * 100).toFixed(1)}%)`);
    console.log(`  valid 率: ${totalValid}/${totalObs} (${(totalValid / totalObs * 100).toFixed(1)}%)`);
  }

  // 风格文本统计
  console.log('\n【风格化文本（style_preservation 测试）】');
  if (styleResults.length === 0) {
    console.log('  无有效结果');
  } else {
    let preservedCount = 0;
    let totalNeutrality = 0;
    let totalNeutralityCount = 0;

    for (const r of styleResults) {
      const m = r.metrics;
      totalNeutrality += m.neutralityRatio * m.total;
      totalNeutralityCount += m.total;

      const preserved = m.stylePreserved;
      if (preserved) preservedCount++;
      console.log(`  ${r.textName}: 风格保留=${preserved ? '✓' : '✗'} | valid=${m.valid} invalid=${m.invalid} | 中立=${(m.neutralityRatio * 100).toFixed(0)}%`);
    }

    console.log(`\n  风格容错率: ${preservedCount}/${styleResults.length} (${(preservedCount / styleResults.length * 100).toFixed(1)}%) — 标准 ≥80%`);
    console.log(`  姿态中立性: ${(totalNeutrality / totalNeutralityCount * 100).toFixed(1)}% — 标准 ≥80%`);
  }

  // 真实性检查
  console.log('\n【真实性检查（evidence 在原文）】');
  let totalAuthentic = 0;
  let totalAuthCheck = 0;
  for (const r of results.filter(r => r.judgeJson)) {
    const obsEvals = r.judgeJson.observations_eval || [];
    for (const e of obsEvals) {
      totalAuthCheck++;
      if (e.authenticity === '在') totalAuthentic++;
    }
  }
  console.log(`  evidence 真实性: ${totalAuthentic}/${totalAuthCheck} (${(totalAuthentic / totalAuthCheck * 100).toFixed(1)}%) — 标准 100%`);

  // Validator 统计
  console.log('\n【Validator 检查】');
  let validCount = 0;
  let totalErrorCount = 0;
  for (const r of results.filter(r => r.validation)) {
    if (r.validation.valid) validCount++;
    totalErrorCount += r.validation.errors.length;
  }
  console.log(`  通过: ${validCount}/${results.filter(r => r.validation).length}`);
  console.log(`  总错误数: ${totalErrorCount}`);

  // 常见错误
  const allErrors = [];
  for (const r of results.filter(r => r.validation && !r.validation.valid)) {
    allErrors.push(...r.validation.errors);
  }
  if (allErrors.length > 0) {
    console.log('  常见错误:');
    const errorCounts = {};
    for (const e of allErrors) {
      const key = e.split('.')[0] + (e.includes('判决词') ? ' 含判决词' : '');
      errorCounts[key] = (errorCounts[key] || 0) + 1;
    }
    for (const [k, v] of Object.entries(errorCounts).sort((a, b) => b[1] - a[1])) {
      console.log(`    - ${k}: ${v} 次`);
    }
  }

  // 总结论
  console.log('\n【总结论】');
  const passMissedCoverage = passResults.reduce((s, r) => s + r.metrics.missedCoverage, 0);
  const passMissedTotal = passResults.reduce((s, r) => s + r.metrics.missedTotal, 0);
  const stylePreserved = styleResults.filter(r => r.metrics.stylePreserved).length;
  const styleTotal = styleResults.length;

  const missedOk = passMissedTotal > 0 && passMissedCoverage / passMissedTotal >= 0.7;
  const styleOk = styleTotal > 0 && stylePreserved / styleTotal >= 0.8;
  const authOk = totalAuthCheck > 0 && totalAuthentic / totalAuthCheck === 1;

  console.log(`  漏报覆盖率 ≥70%: ${missedOk ? '✓ 通过' : '✗ 未通过'} (${passMissedCoverage}/${passMissedTotal})`);
  console.log(`  风格容错率 ≥80%: ${styleOk ? '✓ 通过' : '✗ 未通过'} (${stylePreserved}/${styleTotal})`);
  console.log(`  evidence 真实性 100%: ${authOk ? '✓ 通过' : '✗ 未通过'} (${totalAuthentic}/${totalAuthCheck})`);

  console.log('\n═══════════════════════════════════════════════════');
  console.log('  测试完成');
  console.log('═══════════════════════════════════════════════════\n');
}

main().catch(e => {
  console.error('致命错误:', e);
  process.exit(1);
});

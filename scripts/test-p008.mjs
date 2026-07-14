/**
 * P008 语言堆砌 测试脚本
 *
 * 用法：
 *   $env:DEEPSEEK_API_KEY="sk-..." ; node scripts/test-p008.mjs
 *
 * 输出：
 *   - 旧版 P008 对 8 个测试场景的诊断结果
 *   - 新版 P008 对 8 个测试场景的诊断结果
 *   - 对比表格
 */

const API_KEY = process.env.DEEPSEEK_API_KEY;
const BASE_URL = 'https://api.deepseek.com';
const MODEL = 'deepseek-chat';

if (!API_KEY) {
  console.error('❌ 请设置环境变量 DEEPSEEK_API_KEY');
  console.error('用法: $env:DEEPSEEK_API_KEY="sk-..." ; node scripts/test-p008.mjs');
  process.exit(1);
}

// ===== 测试用例 =====
const TEST_CASES = [
  {
    id: '场景1-典型堆砌',
    text: `夕阳如血般洒落在那座古老而神秘的城堡的巍峨耸立的塔楼上，给那冰冷坚硬的石头染上了一层温暖而绚烂的金色光芒。微风吹过，带来远处花园里盛开的玫瑰花的馥郁芬芳的香气，让人心旷神怡。天空中的云朵被染成了绚丽多彩的颜色，像一幅美丽的画卷。`,
    expect: 'P008',
  },
  {
    id: '场景2-高潮浓墨重彩',
    text: `李明的拳头砸在他脸上。血从嘴角涌出来，不是流出来的，是涌出来的。他听见了什么东西碎裂的声音——不是骨头，是他最后一点理智。第二拳砸下去的时候，他的指节裂开了，血溅到对方白色的衬衫上，溅到墙上，溅到他自己脸上。

他又砸了一拳。又一拳。又一拳。

有人喊他，他没听见。有人拉他，他感觉不到。世界变成了一个狭窄的隧道，隧道尽头是那张脸——那张骗了他三年的脸。`,
    expect: '非P008',
  },
  {
    id: '场景3-悬疑氛围铺垫',
    text: `走廊很长，长到她看不到尽头。头顶的日光灯管有一根在闪，发出细微的电流声。她的脚步声在空旷的走廊里回荡，一下，两下，三下。墙上的消防栓箱玻璃上有一道裂纹，像一条干涸的河流。空气里有消毒水的味道，混杂着某种说不清的甜腻气味。

她停下来，回头看了一眼。来路和她前面一样长。

走廊尽头的那扇门，关着。`,
    expect: '非P008',
  },
  {
    id: '场景4-高级信息密度低',
    text: `我们要深入了解这次事件所蕴含的深层意义和内在逻辑，通过对各个维度进行全面而系统地分析和梳理，从而为后续的战略决策提供具有参考价值的理论依据和数据支撑。在这个过程中，我们必须要充分考虑到各种可能的变量因素以及它们之间存在的复杂的相互关系与作用机制。`,
    expect: 'P008',
  },
  {
    id: '场景5-诗化风格',
    text: `时间停在水面上。湖是一面碎掉的镜子，把天空剪成千万片。他的影子沉在水底，和云的影子纠缠在一起，分不清哪个是真的，哪个是倒影。

风来的时候，所有的碎片都活了。湖水动了，天空动了，他的影子也动了。它们一起碎，一起聚，一起流向湖心那棵倒下的老柳树。

柳树的枝桠垂在水里，像一个人弯下腰，不知道在找什么。`,
    expect: '非P008',
  },
  {
    id: '场景6-详略得当',
    text: `车停了。

林越推开车门，秋风吹过来，带着稻谷和泥土的味道。远处的村庄亮着几点灯火，在薄暮里像快要熄灭的蜡烛。路边的狗叫了两声，大概是听见了车声，叫了两声就安静了。

他站了一会儿。

"走吧。"他说。

两个人沿着土路往村里走。路不好走，白天下了雨，泥还软着，踩下去就陷一个坑。他们的脚步声在安静的傍晚里格外清楚——啪嗒，啪嗒，啪嗒。

到了村口第三棵槐树底下，他停下。

"就这儿。"

眼前是一座老房子，瓦片缺了几块，墙皮脱落了一大片，露出里面的土坯。门上的春联只剩半边，风吹日晒，红纸已经发白。`,
    expect: '非P008',
  },
  {
    id: '场景7-修辞过度',
    text: `那一刻，她的眼泪如同断了线的珍珠一般一颗一颗无声无息地滚落下来，滑过她那白皙细腻如羊脂玉一般的脸颊。她的睫毛微微颤抖着，像蝴蝶那脆弱的翅膀在风中轻轻地扇动。她紧紧地咬着下唇，仿佛要把所有说不出的委屈都咬碎在嘴里。窗外的月光是那么地苍白而凄凉，照在她的身上，把她的影子拉得很长很长，像一个无声的叹息。`,
    expect: 'P008',
  },
  {
    id: '场景8-极度简洁',
    text: `林越从兜里掏出钥匙，插进锁孔，转了两下。锁没开。

他又转了两下。还是没开。

他退后一步，看了看门牌号。302。没错。

钥匙又试了一次。这次他用力了些，锁芯卡了一下，然后"咔"一声开了。门推开的时候，有一股灰尘的味道扑出来。`,
    expect: '非P008',
  },
];

// ===== 旧版 P008 定义（备份还原） =====
const OLD_P008 = `### P008 语言堆砌

**定义**：使用大量华丽辞藻和长句，内容空洞，信息密度低。

**识别信号**：
- 形容词堆叠，一个名词前面有多个修饰词
- 句子长度普遍超过 30 字
- 去掉形容词后句子意思基本不变

**严重度判断**：
- L1：偶尔出现华丽描写
- L2：描写被形容词淹没，信息被稀释
- L3：全文堆砌，无法快速获取核心信息

**诊断话术**：
> "你的描写很华丽，但读者要很长时间才能找到核心信息。如果我们去掉一半的形容词，句子会变得怎么样？

**反面示例**：
> "夕阳如血般洒落在那座古老而神秘的城堡的巍峨耸立的塔楼上，给那冰冷坚硬的石头染上了一层温暖而绚烂的金色光芒。"

**正面示例**：
> "夕阳染红了城堡的塔楼。"`;

// ===== 新版 P008 定义（校准型） =====
const NEW_P008 = `### P008 语言堆砌

**核心问题**：描写的密度超过了叙事所需，信息被华丽辞藻稀释，读者需要费力才能抓到核心内容。

**判断原则**（基于上下文，非硬性标准）：
- 这段描写的"投入产出比"是否合理？如果删掉一半修饰，核心信息是否不变？
- 这段描写在故事中的功能是什么？高潮场景的浓墨重彩，还是过渡段落的无意义铺陈？
- 描写是否服务于叙事目的？（推进情节/塑造角色/营造氛围/埋设伏笔）
- 读者读这段的经验是什么？是被画面感染，还是被文字淹没？

**严重度判断**：
- L1：个别段落用词偏华丽，但整体不影响阅读节奏
- L2：描写明显超过叙事所需，读者开始感到阅读疲劳
- L3：全文依赖堆砌维持文本量，几乎无有效信息传递

**例外情况**（以下场景通常不是堆砌）：
- 关键情感爆发点或高潮场景，适当的浓墨重彩是合理的叙事手段
- 作者刻意营造的特定风格（如诗化小说、意识流）
- 悬疑氛围铺垫——环境描写的冗余有时是故意制造的压迫感`;

// ===== 系统 Prompt 模板 =====
function buildSystemPrompt(p008Content, testCase) {
  return `你是一位专业写作教练。请阅读以下学生的文本，判断是否存在 P008"语言堆砌"的写作症候。

## P008 定义

${p008Content}

## 你的任务

1. 阅读学生的文本
2. 判断是否存在 P008 语言堆砌的问题
3. 给出判断理由（50字以内）
4. 给出最终结论：P008（存在堆砌）或 非P008（不存在堆砌）

## 学生文本

${testCase.text}

## 输出格式

判断理由：...
最终结论：P008 或 非P008`;
}

// ===== 调用 LLM API =====
async function diagnose(p008Content, testCase) {
  const prompt = buildSystemPrompt(p008Content, testCase);

  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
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

// ===== 从回复中提取结论 =====
function extractConclusion(reply) {
  if (reply.includes('P008') && !reply.includes('非P008')) return 'P008';
  if (reply.includes('非P008')) return '非P008';
  if (reply.includes('不存在') || reply.includes('不是堆砌') || reply.includes('不属于')) return '非P008';
  return `? ${reply.slice(0, 30)}...`;
}

// ===== 运行测试 =====
async function runTest(p008Content, label) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  ${label}`);
  console.log(`${'='.repeat(60)}`);

  const results = [];

  for (const tc of TEST_CASES) {
    process.stdout.write(`  ${tc.id.padEnd(20)} ... `);
    try {
      const reply = await diagnose(p008Content, tc);
      const conclusion = extractConclusion(reply);
      const match = conclusion === tc.expect ? '✅' : '❌';
      results.push({ id: tc.id, conclusion, expect: tc.expect, match, reply: reply.slice(0, 80) });
      console.log(`${match} ${conclusion}`);
    } catch (e) {
      results.push({ id: tc.id, conclusion: 'ERROR', expect: tc.expect, match: '💥', reply: e.message });
      console.log(`💥 ${e.message}`);
    }
  }

  return results;
}

// ===== 输出对比表 =====
async function main() {
  console.log(`\n🔍 P008 诊断测试 (模型: ${MODEL})`);
  console.log(`测试用例数量: ${TEST_CASES.length}`);

  const oldResults = await runTest(OLD_P008, '【旧版】检测型 P008 定义');
  const newResults = await runTest(NEW_P008, '【新版】校准型 P008 定义');

  // 对比表
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  对比总结`);
  console.log(`${'='.repeat(60)}`);
  console.log(`\n场景`.padEnd(22) + `预期`.padEnd(10) + `旧版`.padEnd(10) + `新版`.padEnd(10) + `状态`);
  console.log(`-`.repeat(60));

  let oldCorrect = 0;
  let newCorrect = 0;

  for (let i = 0; i < TEST_CASES.length; i++) {
    const tc = TEST_CASES[i];
    const old = oldResults[i];
    const nov = newResults[i];
    const oldOk = old.match === '✅' ? 1 : 0;
    const newOk = nov.match === '✅' ? 1 : 0;
    oldCorrect += oldOk;
    newCorrect += newOk;
    const verdict = oldOk === 0 && newOk === 1 ? '✅ 改善' : oldOk === 1 && newOk === 0 ? '⚠️ 退步' : '—';
    console.log(`${tc.id.padEnd(22)} ${tc.expect.padEnd(10)} ${old.conclusion.padEnd(10)} ${nov.conclusion.padEnd(10)} ${verdict}`);
  }

  console.log(`-`.repeat(60));
  console.log(`准确率`.padEnd(22) + ``.padEnd(10) + `${oldCorrect}/8`.padEnd(10) + `${newCorrect}/8`.padEnd(10));
}

main().catch(console.error);

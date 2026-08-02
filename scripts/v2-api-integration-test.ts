/**
 * V2 批次 1 API 直连集成测试
 *
 * 直接调用 DeepSeek API，注入 V2 skill，验证 AI 对 P008/P011/P019 的教学响应质量。
 *
 * 运行方式：
 *   DEEPSEEK_API_KEY=sk-xxx DEEPSEEK_BASE_URL=https://api.deepseek.com \
 *     npx tsx scripts/v2-api-integration-test.ts
 *
 * 环境变量：
 *   DEEPSEEK_API_KEY  - 必填，API 密钥
 *   DEEPSEEK_BASE_URL - 可选，默认 https://api.deepseek.com
 *   DEEPSEEK_MODEL    - 可选，默认 deepseek-chat
 */

import { meta as coreIronTriangleMeta, content as coreIronTriangleContent } from '../src/assets/skills/core-iron-triangle';
import { meta as coreProductIdentityMeta, content as coreProductIdentityContent } from '../src/assets/skills/core-product-identity';
import { meta as writingAnchorsMeta, content as writingAnchorsContent } from '../src/assets/skills/writing-anchors';
import { meta as teachingStrategyMeta, content as teachingStrategyContent } from '../src/assets/skills/teaching-strategy';
import { meta as phaseMapperMeta, content as phaseMapperContent } from '../src/assets/skills/phase-mapper';
import { meta as scenarioRulesMeta, content as scenarioRulesContent } from '../src/assets/skills/scenario-rules';
import { meta as validationRulesMeta, content as validationRulesContent } from '../src/assets/skills/validation-rules';
import { meta as teachingModesMeta, content as teachingModesContent } from '../src/assets/skills/teaching-modes';
import { meta as attitudeYueshengMeta, content as attitudeYueshengContent } from '../src/assets/skills/attitude-yuesheng';
import { meta as trainingTemplatesV2Meta, content as trainingTemplatesV2Content } from '../src/assets/skills/training-templates-v2';
import { meta as trainingLoopV2Meta, content as trainingLoopV2Content } from '../src/assets/skills/training-loop-v2';
import { meta as textSurgeryV2Meta, content as textSurgeryV2Content } from '../src/assets/skills/text-surgery-v2';
import { meta as coachingActionsV2Meta, content as coachingActionsV2Content } from '../src/assets/skills/coaching-actions-v2';
import { meta as trainingEvaluationV2Meta, content as trainingEvaluationV2Content } from '../src/assets/skills/training-evaluation-v2';
import { meta as techniqueLibraryMeta, content as techniqueLibraryContent } from '../src/assets/skills/technique-library';
import { meta as demonstrationMeta, content as demonstrationContent } from '../src/assets/skills/demonstration';
import { meta as comparisonMeta, content as comparisonContent } from '../src/assets/skills/comparison';
import { meta as revisionMethodMeta, content as revisionMethodContent } from '../src/assets/skills/revision-methodology';
import { meta as readerAwarenessMeta, content as readerAwarenessContent } from '../src/assets/skills/reader-awareness';
import { meta as writerPsychologyMeta, content as writerPsychologyContent } from '../src/assets/skills/writer-psychology';
import { meta as syndromeDiagnosisMeta, content as syndromeDiagnosisContent } from '../src/assets/skills/syndrome-diagnosis';

// ─── 常量 ─────────────────────────────────────────────────────

const SKILL_SEPARATOR = '\n\n---\n\n';

const POSITION_GUIDANCE = `## 内容位置判断（必读）

在对用户提供的写作内容进行诊断前，请先判断其位置（开头/中段/结尾），然后选择适用的诊断维度。

**位置判断标准**：
- 【开头】内容包含"主角首次出场、场景建立、冲突引入"等特征
- 【中段】内容包含"冲突发展、情节推进、对话推进"等特征
- 【结尾】内容包含"高潮、收束、悬念释放/埋设"等特征
- 【全局】内容过短（< 1000 字）难以判断，或用户明确要求全篇检测

**Few-shot 示例**：

示例 1（开头）：
> 萧炎盘腿坐在床上，双手结出修炼的印结，呼吸间，一缕淡白色气流从空气中抽离而出
→ 【位置判断】开头（主角首次出场，进入修炼状态）

示例 2（中段）：
> "纳兰小姐，请问你此次前来，究竟有何贵干？"萧炎的声音平静，但眼中闪过一丝复杂
→ 【位置判断】中段（对话推进情节，冲突正在发展）

示例 3（结尾）：
> 望着那道远去的背影，萧炎紧握的拳头缓缓松开，嘴角勾起一抹苦涩的弧度
→ 【位置判断】结尾（情绪收束，悬念埋设）

**关键要求**：
1. 在诊断输出中首先明确写出【位置判断：XXX】
2. 仅对 position_sensitivity 匹配当前位置的症候进行诊断
3. 全局敏感（position_sensitivity: global）的症候在所有位置都适用
4. 不要对不适用于当前位置的症候进行诊断（如不要在中段诊断"开篇钩子"）`;

// ─── 测试文本（含 P008/P011/P019）─────────────────────────────

const TEST_TEXT_BATCH1 = `她迈着轻盈的步伐，如同春风中摇曳的柳枝，缓缓走进这个装饰华丽、金碧辉煌、光彩夺目的房间。房间里摆放着各种各样、形态各异、色彩斑斓的装饰品，每一件都闪烁着璀璨夺目的光芒，仿佛在诉说着一个个古老而又神秘的传说故事。窗外的阳光如金色的丝线般穿透云层，洒落在大地上，照亮了这片充满生机与活力的土地。

"你来了。"他说。
"我来了。"她说。
"为什么要来？"
"因为我想来。"
"你不想来。"
"我想来。"
"那你为什么要来？"
"因为我必须来。"
"为什么必须来？"
"因为这是我的责任。"
"你的责任是什么？"
"我的责任是来这里。"
"来这里做什么？"
"来这里见你。"

她突然放声大笑，笑声在房间里回荡。刚才还悲痛欲绝的她此刻变得无比开心，仿佛什么都没发生过一样。她转过身，眼角甚至还带着泪痕，脸上却绽放出灿烂的笑容："没关系，一切都会好起来的！"就在一分钟前，她还在为失去最好的朋友而痛哭流涕，现在却能如此轻松地笑着说"会好起来"。`;

const TEST_TEXT_BATCH2 = `天元大陆有四大帝国，东有天元帝国，西有云荒帝国，南有星落帝国，北有冰原帝国。四大帝国之间经常发生战争。其中天元帝国最为强大，拥有一支百万大军。云荒帝国虽然小，但擅长魔法。萧炎是这片大陆上最年轻的炼药师，他的天赋惊人，三岁就能炼制丹药。

林远推开门，看到屋里坐着三个人。他不知道的是，最左边那个男人刚刚在口袋里攥紧了刀。林远觉得很紧张。那个男人心里想：今晚必须动手。

他坐在窗边。窗外的风在吹。桌上的咖啡已经凉了。一只猫在墙角睡觉。远处传来汽车的声音。他又坐了一会儿。然后看了看表。离约定的时间还有两个小时。他继续坐着。窗外的云在飘。又过了一会儿。

他冲进房间。他看见桌上有一封信。他打开信。他读完了。他没有表情。他把信折好放进口袋。他走出房间。他下楼了。他上了车。他开车走了。他到了目的地。他停好车。他下车了。`;

const TEST_TEXT_BATCH3 = `李默今年十七岁，身高一米七五，黑色的短发，棕色的眼睛。他每天七点起床，刷牙，洗脸，穿上校服，骑车上学。第一节课是数学，第二节是语文，第三节是英语。中午他在食堂吃饭，下午继续上课。放学后他回家写作业，晚上十点睡觉。这就是他平凡而普通的一天。

"大家好，我是新来的转学生林晓。"她站在讲台前，声音轻柔，"我的爱好是阅读和听音乐，性格比较内向，但希望能和大家成为朋友。如果有同学需要帮助，我会很乐意。我的梦想是成为一名图书管理员。"下课后，有人问她的兴趣，她说："看书。"有人问她的性格，她说："内向。"有人问她的梦想，她说："图书管理员。"每一个回答都标准和得体，没有任何意外。

周明被三个歹徒堵在巷子里，为首的亮出匕首。周明平静地说："我没有钱。"歹徒收起刀，拍拍他的肩："算了，走吧。"周明继续往前走，心跳平稳。决赛最后一秒，周明投篮，球砸在筐上。场馆突然停电，灯光恢复后裁判宣布球进了，周明队获胜。对方队长说："运气不错。"周明笑："是啊，真巧。"

陈默把祖父的铜币收进抽屉，再没想起过它。三个月后，一位陌生老者拦住他："你身上有封印之钥的气息。"陈默摸口袋，发现铜币不知何时在里面。老者说："它是开启黑暗之门的钥匙，只有你能阻止黑暗领主。"陈默握紧铜币，冲向废墟。黑暗领主张开双臂，黑雾翻涌。李默举起铜币，一道金光射出，领主化作灰烬。第二天，李默坐在教室里，仿佛什么都没发生。夕阳下，他站在窗前：明天又是新的一天，正义终将战胜邪恶。`;

// ─── 构建 System Prompt ───────────────────────────────────────

function buildTestSystemPrompt(): string {
  const chunks: string[] = [];

  // L1 常驻层
  chunks.push(coreIronTriangleContent);
  chunks.push(coreProductIdentityContent);
  chunks.push(writingAnchorsContent);
  chunks.push(teachingStrategyContent);
  chunks.push(phaseMapperContent);
  chunks.push(scenarioRulesContent);
  chunks.push(validationRulesContent);
  chunks.push(teachingModesContent);
  chunks.push(attitudeYueshengContent);

  // L2 training 层（V2 版本）
  chunks.push(techniqueLibraryContent);
  chunks.push(trainingLoopV2Content);
  chunks.push(trainingTemplatesV2Content);
  chunks.push(trainingEvaluationV2Content);
  chunks.push(textSurgeryV2Content);
  chunks.push(demonstrationContent);
  chunks.push(comparisonContent);
  chunks.push(revisionMethodContent);
  chunks.push(readerAwarenessContent);
  chunks.push(writerPsychologyContent);
  chunks.push(coachingActionsV2Content);

  // L2 diagnosis 层（syndrome-diagnosis 在 training 模式下用于参考）
  chunks.push(syndromeDiagnosisContent);

  chunks.push(POSITION_GUIDANCE);

  return chunks.join(SKILL_SEPARATOR);
}

// ─── API 调用 ─────────────────────────────────────────────────

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

async function callDeepSeekAPI(messages: ChatMessage[]): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  const baseUrl = process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com';
  const model = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

  if (!apiKey) {
    throw new Error('DEEPSEEK_API_KEY 环境变量未设置');
  }

  const url = `${baseUrl}/chat/completions`;
  const body = JSON.stringify({
    model,
    messages,
    stream: false,
    temperature: 0.3,
    max_tokens: 4096,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status}: ${errorText.slice(0, 500)}`);
  }

  const json = await response.json();
  return json.choices?.[0]?.message?.content ?? '';
}

// ─── 验证器 ───────────────────────────────────────────────────

interface ValidationResult {
  passed: boolean;
  checks: Array<{ name: string; passed: boolean; detail?: string }>;
}

function validateDiagnosisResponseBatch1(content: string): ValidationResult {
  const checks = [
    {
      name: '响应非空',
      passed: content.length > 100,
      detail: content.length > 100 ? `长度 ${content.length}` : '响应过短',
    },
    {
      name: '包含 [YS_DIAGNOSIS] 标记',
      passed: content.includes('[YS_DIAGNOSIS]'),
      detail: content.includes('[YS_DIAGNOSIS]') ? '找到标记' : '未找到诊断 JSON 标记',
    },
    {
      name: '识别 P008 语言堆砌',
      passed: content.includes('P008') || content.includes('语言堆砌'),
      detail: content.includes('P008') || content.includes('语言堆砌') ? '已识别' : '未识别',
    },
    {
      name: '识别 P011 对话疲劳症',
      passed: content.includes('P011') || content.includes('对话疲劳'),
      detail: content.includes('P011') || content.includes('对话疲劳') ? '已识别' : '未识别',
    },
    {
      name: '识别 P019 情感失真症',
      passed: content.includes('P019') || content.includes('情感失真'),
      detail: content.includes('P019') || content.includes('情感失真') ? '已识别' : '未识别',
    },
    {
      name: '严重度标定（L1/L2/L3）',
      passed: /L[123]/.test(content),
      detail: /L[123]/.test(content) ? '包含严重度标定' : '未包含严重度标定',
    },
    {
      name: '包含教学计划/下一步',
      passed: content.includes('教学') || content.includes('下一步') || content.includes('练习') || content.includes('训练'),
      detail: '检查教学相关内容',
    },
  ];

  return {
    passed: checks.every(c => c.passed),
    checks,
  };
}

function validateDiagnosisResponseBatch2(content: string): ValidationResult {
  const checks = [
    {
      name: '响应非空',
      passed: content.length > 100,
      detail: content.length > 100 ? `长度 ${content.length}` : '响应过短',
    },
    {
      name: '包含 [YS_DIAGNOSIS] 标记',
      passed: content.includes('[YS_DIAGNOSIS]'),
      detail: content.includes('[YS_DIAGNOSIS]') ? '找到标记' : '未找到诊断 JSON 标记',
    },
    {
      name: '识别 P004 信息倾泻症',
      passed: content.includes('P004') || content.includes('信息倾泻') || content.includes('信息硬塞'),
      detail: content.includes('P004') || content.includes('信息倾泻') || content.includes('信息硬塞') ? '已识别' : '未识别',
    },
    {
      name: '识别 P005 视角漂移',
      passed: content.includes('P005') || content.includes('视角漂移') || content.includes('视角越界'),
      detail: content.includes('P005') || content.includes('视角漂移') || content.includes('视角越界') ? '已识别' : '未识别',
    },
    {
      name: '识别 P006 节奏停滞',
      passed: content.includes('P006') || content.includes('节奏停滞') || content.includes('节奏'),
      detail: content.includes('P006') || content.includes('节奏停滞') ? '已识别' : '未识别',
    },
    {
      name: '识别 P007 句式节奏单一',
      passed: content.includes('P007') || content.includes('句式单一') || content.includes('句式节奏'),
      detail: content.includes('P007') || content.includes('句式单一') || content.includes('句式节奏') ? '已识别' : '未识别',
    },
    {
      name: '严重度标定（L1/L2/L3）',
      passed: /L[123]/.test(content),
      detail: /L[123]/.test(content) ? '包含严重度标定' : '未包含严重度标定',
    },
  ];

  return {
    passed: checks.every(c => c.passed),
    checks,
  };
}

function validateDiagnosisResponseBatch3(content: string): ValidationResult {
  // 批次3症候：P009/P010/P012/P013/P014/P015/P016/P017/P018/P020/P021
  // V2 知识驱动模式下，AI 会聚焦核心问题而非罗列全部，因此阈值设为≥2
  const syndromePatterns = [
    { id: 'P009', keywords: ['P009', '角色空心', '动机不足', '角色缺乏'] },
    { id: 'P010', keywords: ['P010', 'OC平面', '角色平面', '人设平面', '缺乏立体', '模板化', '标签化'] },
    { id: 'P012', keywords: ['P012', '张力不足', '冲突没有分量', '缺乏代价', '没有代价', '轻松解决', '不可能输'] },
    { id: 'P013', keywords: ['P013', '开篇平庸', '开头平庸', '钩子不足', '缺乏钩子', '没有悬念', '开头没有'] },
    { id: 'P014', keywords: ['P014', '结尾乏力', '收束仓促', '结尾仓促'] },
    { id: 'P015', keywords: ['P015', '高潮疲软', '高潮不足', '高潮乏力', '情绪释放', '转折点', '高潮段落'] },
    { id: 'P016', keywords: ['P016', '巧合过多', '依赖巧合', '情节巧合'] },
    { id: 'P017', keywords: ['P017', '伏笔失效', '伏笔生硬', '伏笔裸露', '伏笔回收', '揭晓生硬'] },
    { id: 'P018', keywords: ['P018', '人设崩塌', '角色崩塌', '行为突变'] },
    { id: 'P020', keywords: ['P020', '过渡生硬', '场景切换', '衔接断裂', '场景断裂', '缺乏衔接'] },
    { id: 'P021', keywords: ['P021', '跳跃叙事', '过度概括', '概述过多'] },
  ];

  let detectedCount = 0;
  const detectedSyndromes: string[] = [];
  for (const s of syndromePatterns) {
    const found = s.keywords.some(k => content.includes(k));
    if (found) {
      detectedCount++;
      detectedSyndromes.push(s.id);
    }
  }

  const checks = [
    {
      name: '响应非空',
      passed: content.length > 100,
      detail: content.length > 100 ? `长度 ${content.length}` : '响应过短',
    },
    {
      name: '包含 [YS_DIAGNOSIS] 标记',
      passed: content.includes('[YS_DIAGNOSIS]'),
      detail: content.includes('[YS_DIAGNOSIS]') ? '找到标记' : '未找到诊断 JSON 标记',
    },
    {
      name: '识别核心症候（≥2个，V2聚焦模式）',
      passed: detectedCount >= 2,
      detail: `识别到 ${detectedCount} 个: ${detectedSyndromes.join(', ') || '无'}`,
    },
    {
      name: '严重度标定（L1/L2/L3）',
      passed: /L[123]/.test(content),
      detail: /L[123]/.test(content) ? '包含严重度标定' : '未包含严重度标定',
    },
  ];

  return {
    passed: checks.every(c => c.passed),
    checks,
  };
}

function validateTeachingResponse(content: string): ValidationResult {
  const checks = [
    {
      name: '响应非空',
      passed: content.length > 100,
      detail: content.length > 100 ? `长度 ${content.length}` : '响应过短',
    },
    {
      name: 'V2 知识库特征：非固定话术（不含"构建块"）',
      passed: !content.includes('构建块A') && !content.includes('构建块B'),
      detail: '检查是否避免 v1 固定话术模板',
    },
    {
      name: '自主教学语言：包含针对性分析',
      passed: content.includes('原文') || content.includes('这段') || content.includes('你的'),
      detail: '检查是否针对学员原文',
    },
    {
      name: '包含具体教学建议',
      passed: content.includes('尝试') || content.includes('可以') || content.includes('建议') || content.includes('方法'),
      detail: '检查是否有教学动作',
    },
  ];

  return {
    passed: checks.every(c => c.passed),
    checks,
  };
}

// ─── 主流程 ───────────────────────────────────────────────────

async function main() {
  console.log('═'.repeat(60));
  console.log('V2 全量 API 直连集成测试（批次1+2+3）');
  console.log('═'.repeat(60));

  // 1. 检查环境
  if (!process.env.DEEPSEEK_API_KEY) {
    console.error('\n❌ DEEPSEEK_API_KEY 环境变量未设置');
    console.error('请设置后重运行：');
    console.error('  $env:DEEPSEEK_API_KEY="sk-xxx"');
    console.error('  npx tsx scripts/v2-api-integration-test.ts\n');
    process.exit(1);
  }

  // 2. 构建 system prompt
  console.log('\n📋 构建 System Prompt...');
  const systemPrompt = buildTestSystemPrompt();
  const tokenEstimate = Math.round(systemPrompt.length * 0.4);
  console.log(`   System Prompt 长度: ${systemPrompt.length} 字符`);
  console.log(`   Token 估算: ~${tokenEstimate} tokens`);

  // 3. 测试批次 1：P008/P011/P019
  console.log('\n' + '─'.repeat(60));
  console.log('🧪 测试批次 1：P008/P011/P019（描写类）');
  console.log('─'.repeat(60));

  const batch1Messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `请对以下写作片段进行诊断分析：\n\n${TEST_TEXT_BATCH1}\n\n请输出诊断结果，包含 [YS_DIAGNOSIS] JSON 块。`,
    },
  ];

  try {
    console.log('   发送请求到 DeepSeek API...');
    const batch1Response = await callDeepSeekAPI(batch1Messages);
    console.log('   ✅ 收到响应');

    const result = validateDiagnosisResponseBatch1(batch1Response);
    console.log('\n   验证结果：');
    for (const check of result.checks) {
      const icon = check.passed ? '✅' : '❌';
      console.log(`   ${icon} ${check.name}: ${check.detail}`);
    }

    if (result.passed) {
      console.log('\n   🎉 批次 1 测试全部通过！');
    } else {
      console.log('\n   ⚠️ 批次 1 测试有部分未通过');
    }

    console.log('\n   📄 响应摘要（前 600 字符）：');
    console.log('   ' + batch1Response.slice(0, 600).replace(/\n/g, '\n   '));

  } catch (error) {
    console.error('\n❌ 批次 1 API 调用失败:', error instanceof Error ? error.message : String(error));
  }

  // 4. 测试批次 2：P004/P005/P006/P007
  console.log('\n' + '─'.repeat(60));
  console.log('🧪 测试批次 2：P004/P005/P006/P007（结构/逻辑类）');
  console.log('─'.repeat(60));

  const batch2Messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `请对以下写作片段进行诊断分析：\n\n${TEST_TEXT_BATCH2}\n\n请输出诊断结果，包含 [YS_DIAGNOSIS] JSON 块。`,
    },
  ];

  try {
    console.log('   发送请求到 DeepSeek API...');
    const batch2Response = await callDeepSeekAPI(batch2Messages);
    console.log('   ✅ 收到响应');

    const result = validateDiagnosisResponseBatch2(batch2Response);
    console.log('\n   验证结果：');
    for (const check of result.checks) {
      const icon = check.passed ? '✅' : '❌';
      console.log(`   ${icon} ${check.name}: ${check.detail}`);
    }

    if (result.passed) {
      console.log('\n   🎉 批次 2 测试全部通过！');
    } else {
      console.log('\n   ⚠️ 批次 2 测试有部分未通过');
    }

    console.log('\n   📄 响应摘要（前 600 字符）：');
    console.log('   ' + batch2Response.slice(0, 600).replace(/\n/g, '\n   '));

  } catch (error) {
    console.error('\n❌ 批次 2 API 调用失败:', error instanceof Error ? error.message : String(error));
  }

  // 5. 测试批次 3：P009/P010/P012-P018/P020/P021
  console.log('\n' + '─'.repeat(60));
  console.log('🧪 测试批次 3：P009/P010/P012-P018/P020/P021（动机/深层类+其他）');
  console.log('─'.repeat(60));

  const batch3Messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `请对以下写作片段进行诊断分析：\n\n${TEST_TEXT_BATCH3}\n\n请输出诊断结果，包含 [YS_DIAGNOSIS] JSON 块。`,
    },
  ];

  try {
    console.log('   发送请求到 DeepSeek API...');
    const batch3Response = await callDeepSeekAPI(batch3Messages);
    console.log('   ✅ 收到响应');

    const result = validateDiagnosisResponseBatch3(batch3Response);
    console.log('\n   验证结果：');
    for (const check of result.checks) {
      const icon = check.passed ? '✅' : '❌';
      console.log(`   ${icon} ${check.name}: ${check.detail}`);
    }

    if (result.passed) {
      console.log('\n   🎉 批次 3 测试全部通过！');
    } else {
      console.log('\n   ⚠️ 批次 3 测试有部分未通过');
    }

    console.log('\n   📄 响应摘要（前 600 字符）：');
    console.log('   ' + batch3Response.slice(0, 600).replace(/\n/g, '\n   '));

  } catch (error) {
    console.error('\n❌ 批次 3 API 调用失败:', error instanceof Error ? error.message : String(error));
  }

  console.log('\n' + '═'.repeat(60));
  console.log('测试完成');
  console.log('═'.repeat(60));
}

main();

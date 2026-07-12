// 临时脚本：测量 5 core + attitude-doubao 拼接后的 system prompt token 数估算
// 运行方式：node scripts/measure-tokens.js
const fs = require('fs');
const path = require('path');

const SKILLS_DIR = path.join(__dirname, '..', 'src', 'assets', 'skills');

const CORE_SKILL_IDS = [
  'core-iron-triangle',
  'core-product-identity',
  'teaching-strategy',
  'scenario-rules',
  'validation-rules',
];

const ATTITUDE_SKILL = 'attitude-doubao';

/**
 * 从 .ts 文件中提取 content 模板字符串。
 * 匹配 `export const content = \`...\`;`
 * 注意：content 内的转义反引号 \` 已还原为 `，\${} 已还原为 ${}
 */
function extractContent(filePath) {
  const src = fs.readFileSync(filePath, 'utf-8');
  // 匹配 export const content = `...`;
  const match = src.match(/export\s+const\s+content\s*=\s*`([\s\S]*)`;\s*$/);
  if (!match) {
    throw new Error(`无法从 ${filePath} 提取 content`);
  }
  let content = match[1];
  // 还原转义
  content = content.replace(/\\`/g, '`').replace(/\\\$\{/g, '${');
  return content;
}

function countTokens(text) {
  // 粗略估算：
  // - 中文字符约 1.5 char/token（含标点）
  // - 英文约 4 char/token
  // - 混合内容取 2.5 char/token 作为折中
  // 分别统计中文字符数和非中文字符数
  const chineseChars = (text.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/g) || []).length;
  const otherChars = text.length - chineseChars;
  const tokens = Math.ceil(chineseChars / 1.5 + otherChars / 4);
  return { chars: text.length, chineseChars, otherChars, tokens };
}

const chunks = [];
for (const id of CORE_SKILL_IDS) {
  const filePath = path.join(SKILLS_DIR, `${id}.ts`);
  chunks.push(extractContent(filePath));
}
chunks.push(extractContent(path.join(SKILLS_DIR, `${ATTITUDE_SKILL}.ts`)));

const SEPARATOR = '\n\n---\n\n';
const fullPrompt = chunks.join(SEPARATOR);

console.log('=== System Prompt Token 测量（5 core + attitude-doubao）===\n');
console.log(`Skill 数量: ${chunks.length}`);
console.log(`分隔符: JSON 编码 ${JSON.stringify(SEPARATOR)} (${SEPARATOR.length} chars/分隔)`);

let totalTokens = 0;
for (let i = 0; i < CORE_SKILL_IDS.length; i++) {
  const stat = countTokens(chunks[i]);
  totalTokens += stat.tokens;
  console.log(`  [core] ${CORE_SKILL_IDS[i]}: ${stat.chars} chars (中${stat.chineseChars}/英${stat.otherChars}) ≈ ${stat.tokens} tokens`);
}
const attStat = countTokens(chunks[chunks.length - 1]);
totalTokens += attStat.tokens;
console.log(`  [attitude] ${ATTITUDE_SKILL}: ${attStat.chars} chars (中${attStat.chineseChars}/英${attStat.otherChars}) ≈ ${attStat.tokens} tokens`);

const sepStat = countTokens(SEPARATOR);
const sepTokens = sepStat.tokens * (chunks.length - 1);
totalTokens += sepTokens;

const fullStat = countTokens(fullPrompt);
console.log(`\n--- 汇总 ---`);
console.log(`全量拼接长度: ${fullPrompt.length} chars`);
console.log(`中文字符: ${fullStat.chineseChars}, 非中文字符: ${fullStat.otherChars}`);
console.log(`分隔符 tokens (x${chunks.length - 1}): ${sepTokens}`);
console.log(`估算总 tokens: ${fullStat.tokens} (逐项累加: ${totalTokens})`);
console.log(`\n注: 此为字符估算（中1.5char/tok, 英4char/tok），实际 tiktoken 测量可能有 ±15% 偏差`);

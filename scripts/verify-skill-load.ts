/**
 * Skill 装载验证脚本
 * 验证所有阶段+态度组合下的 Skill 装载情况
 * 确保 meta.loadWhen 被正确使用
 */

import { buildSystemPrompt, buildSystemPromptV2 } from '../src/services/skill-dispatcher';
import { SKILL_REGISTRY } from '../src/assets/skills';
import { L1_SKILL_IDS, L2_SKILL_MAP, SYNDROME_IDS, TECHNIQUE_IDS } from '../src/assets/skills/skill-layers';
import type { TeachingPhase, AttitudeLevel } from '../src/types/db';

const PHASES: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'];
const ATTITUDES: AttitudeLevel[] = ['doubao', 'yuesheng', 'sensei'];

console.log('=======================================');
console.log('  Skill 装载验证');
console.log('=======================================');
console.log();

console.log('【Skill 元数据清单】');
console.log('---------------------------------------');
for (const [id, skill] of Object.entries(SKILL_REGISTRY)) {
  console.log(`${id}:`);
  console.log(`  group: ${skill.meta.group}`);
  console.log(`  phases: [${skill.meta.loadWhen.phases.join(', ')}]`);
  console.log(`  attitudes: [${skill.meta.loadWhen.attitudes.join(', ')}]`);
  console.log(`  tokens: ${skill.meta.estimatedTokens}`);
  console.log();
}

console.log('【各阶段装载情况】');
console.log('---------------------------------------');

for (const phase of PHASES) {
  console.log(`\n>>> ${phase}`);
  for (const attitude of ATTITUDES) {
    const prompt = buildSystemPrompt(phase, attitude);
    const skills = prompt.split('\n\n---\n\n').filter(s => s.trim());
    
    const loadedIds = skills.map(s => {
      const match = s.match(/^# SKILL: (.+)$/m);
      return match ? match[1] : 'unknown';
    });
    
    console.log(`  ${attitude}: ${skills.length} skills`);
    console.log(`    -> ${loadedIds.join(', ')}`);
  }
}

console.log();
console.log('【预期 vs 实际对照】');
console.log('---------------------------------------');

const EXPECTED: Record<TeachingPhase, Record<AttitudeLevel, string[]>> = {
  P0_ENGAGE: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei'],
  },
  P1_WORLD: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis'],
  },
  P2_PRACTICE_LOOP: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions'],
  },
  P3_TRAINING: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions', 'advanced-phases'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions', 'advanced-phases'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions', 'advanced-phases'],
  },
  P4_REVIEW: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions', 'advanced-phases'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions', 'advanced-phases'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis', 'feedback-cognition', 'coaching-actions', 'advanced-phases'],
  },
};

let allPass = true;

for (const phase of PHASES) {
  for (const attitude of ATTITUDES) {
    const prompt = buildSystemPrompt(phase, attitude);
    const skills = prompt.split('\n\n---\n\n').filter(s => s.trim());
    
    const actualIds = new Set(skills.map(s => {
      const match = s.match(/^# SKILL: (.+)$/m);
      return match ? match[1] : 'unknown';
    }));
    
    const expectedIds = new Set(EXPECTED[phase][attitude]);
    
    const missing = [...expectedIds].filter(id => !actualIds.has(id));
    const extra = [...actualIds].filter(id => !expectedIds.has(id));
    
    if (missing.length === 0 && extra.length === 0) {
      console.log(`[PASS] ${phase} + ${attitude}: ${skills.length} skills`);
    } else {
      console.log(`[FAIL] ${phase} + ${attitude}`);
      if (missing.length > 0) console.log(`       缺失: ${missing.join(', ')}`);
      if (extra.length > 0) console.log(`       多余: ${extra.join(', ')}`);
      allPass = false;
    }
  }
}

console.log();
console.log('=======================================');
if (allPass) {
  console.log('  ALL CHECKS PASSED ✓');
} else {
  console.log('  SOME CHECKS FAILED ✗');
  process.exit(1);
}
console.log('=======================================');

// ─── V3 架构验证：症候/技法 ID 范围 ──────────────────────────────
console.log();
console.log('【V3 架构验证】');
console.log('---------------------------------------');

// 验证症候 ID 数量
const expectedSyndromeCount = 19; // P003-P021
if (SYNDROME_IDS.length === expectedSyndromeCount) {
  console.log(`[PASS] 症候 ID: ${SYNDROME_IDS.length} 个 (预期 ${expectedSyndromeCount})`);
} else {
  console.log(`[FAIL] 症候 ID: ${SYNDROME_IDS.length} 个 (预期 ${expectedSyndromeCount})`);
  console.log(`       实际: [${SYNDROME_IDS.join(', ')}]`);
  allPass = false;
}

// 验证技法 ID 数量
const expectedTechniqueCount = 31; // T001-T031
if (TECHNIQUE_IDS.length === expectedTechniqueCount) {
  console.log(`[PASS] 技法 ID: ${TECHNIQUE_IDS.length} 个 (预期 ${expectedTechniqueCount})`);
} else {
  console.log(`[FAIL] 技法 ID: ${TECHNIQUE_IDS.length} 个 (预期 ${expectedTechniqueCount})`);
  allPass = false;
}

// 验证 L1 skill 数量
const expectedL1Count = 8;
if (L1_SKILL_IDS.length === expectedL1Count) {
  console.log(`[PASS] L1 skill: ${L1_SKILL_IDS.length} 个 (预期 ${expectedL1Count})`);
  console.log(`       ids: [${L1_SKILL_IDS.join(', ')}]`);
} else {
  console.log(`[FAIL] L1 skill: ${L1_SKILL_IDS.length} 个 (预期 ${expectedL1Count})`);
  allPass = false;
}

// 验证 L2 各组不为空
const l2Modes = Object.keys(L2_SKILL_MAP) as Array<keyof typeof L2_SKILL_MAP>;
for (const mode of l2Modes) {
  if (mode === 'none') {
    if (L2_SKILL_MAP[mode].length === 0) {
      console.log(`[PASS] L2 mode 'none': 空 (预期)`) ;
    }
    continue;
  }
  const count = L2_SKILL_MAP[mode].length;
  if (count > 0) {
    console.log(`[PASS] L2 mode '${mode}': ${count} skills`);
  } else {
    console.log(`[FAIL] L2 mode '${mode}': 空 (应有 skill)`);
    allPass = false;
  }
}

// 验证 V2 buildSystemPromptV2 不抛异常
console.log();
console.log('【V2 三级加载快速烟雾测试】');
console.log('---------------------------------------');
const v2TestCases: Array<[TeachingPhase, AttitudeLevel]> = [
  ['P0_ENGAGE', 'doubao'],
  ['P1_WORLD', 'yuesheng'],
  ['P2_PRACTICE_LOOP', 'sensei'],
  ['P3_TRAINING', 'doubao'],
  ['P4_REVIEW', 'yuesheng'],
];
for (const [phase, attitude] of v2TestCases) {
  try {
    const result = buildSystemPromptV2({ phase, attitude });
    if (result.systemPrompt && result.systemPrompt.length > 1000) {
      console.log(`[PASS] V2 ${phase}+${attitude}: ~${Math.round(result.systemPrompt.length * 0.4)} tokens, mode=${result.l2Mode}`);
    } else {
      console.log(`[FAIL] V2 ${phase}+${attitude}: prompt 过短 (${result.systemPrompt.length} 字符)`);
      allPass = false;
    }
  } catch (e) {
    console.log(`[FAIL] V2 ${phase}+${attitude}: 异常 - ${e instanceof Error ? e.message : String(e)}`);
    allPass = false;
  }
}

console.log();
console.log('=======================================');
if (allPass) {
  console.log('  ALL CHECKS PASSED ✓');
} else {
  console.log('  SOME CHECKS FAILED ✗');
  process.exit(1);
}
console.log('=======================================');

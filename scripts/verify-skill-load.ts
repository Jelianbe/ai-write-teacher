/**
 * Skill 装载验证脚本
 * 验证所有阶段+态度组合下的 Skill 装载情况
 * 确保 meta.loadWhen 被正确使用
 */

import { buildSystemPrompt } from '../src/services/skill-dispatcher';
import { SKILL_REGISTRY } from '../src/assets/skills';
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
    doubao: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei'],
  },
  P1_WORLD: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis'],
  },
  P2_PRACTICE_LOOP: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions'],
  },
  P3_TRAINING: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
  },
  P4_REVIEW: {
    doubao: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
    yuesheng: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-yuesheng', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
    sensei: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-sensei', 'syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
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

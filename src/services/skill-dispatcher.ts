import { SKILL_REGISTRY } from '@/assets/skills';
import type { AttitudeLevel, TeachingPhase } from '@/types/db';

/** 态度档位 → attitude skill 映射 */
const ATTITUDE_SKILL_MAP: Record<AttitudeLevel, string> = {
  doubao: 'attitude-doubao',
  yuesheng: 'attitude-yuesheng',
  sensei: 'attitude-sensei',
};

/** 按阶段动态加载的 skill（排除 core 和 attitude，它们由固定逻辑加载） */
const PHASE_SKILLS: Record<TeachingPhase, string[]> = {
  P0_ENGAGE: [],
  P1_WORLD: ['syndrome-diagnosis'],
  P2_PRACTICE_LOOP: ['syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions'],
  P3_TRAINING: ['syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
  P4_REVIEW: ['syndrome-diagnosis', 'feedback-cognition', 'reference-drawer', 'coaching-actions', 'advanced-phases'],
};

/** skill 间分隔符 */
const SKILL_SEPARATOR = '\n\n---\n\n';

/**
 * 拼接 system prompt：core skill + attitude skill + 阶段相关 skill
 *
 * @param phase 教学阶段，决定加载哪些阶段相关 skill
 * @param attitude 当前态度档位
 * @returns 拼接后的 system prompt 字符串
 */
export function buildSystemPrompt(
  phase: TeachingPhase,
  attitude: AttitudeLevel,
): string {
  const chunks: string[] = [];

  // Core skills: loaded at all phases
  for (const [, skill] of Object.entries(SKILL_REGISTRY)) {
    if (skill.meta.group === 'core') {
      chunks.push(skill.content);
    }
  }

  // Attitude skill: loaded based on current attitude
  const attSkillId = ATTITUDE_SKILL_MAP[attitude];
  const attSkill = SKILL_REGISTRY[attSkillId];
  if (attSkill) chunks.push(attSkill.content);

  // Phase-specific skills
  const phaseSkills = PHASE_SKILLS[phase] || [];
  for (const id of phaseSkills) {
    const skill = SKILL_REGISTRY[id];
    if (skill) chunks.push(skill.content);
  }

  return chunks.join(SKILL_SEPARATOR);
}

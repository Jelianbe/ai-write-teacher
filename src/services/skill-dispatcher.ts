import { SKILL_REGISTRY } from '@/assets/skills';
import type { AttitudeLevel, TeachingPhase } from '@/types/db';

/** P0 阶段固定加载的 5 个 core skill */
const CORE_SKILL_IDS = [
  'core-iron-triangle',
  'core-product-identity',
  'teaching-strategy',
  'scenario-rules',
  'validation-rules',
] as const;

/** 态度档位 → attitude skill 映射 */
const ATTITUDE_SKILL_MAP: Record<AttitudeLevel, string> = {
  doubao: 'attitude-doubao',
  yuesheng: 'attitude-yuesheng',
  sensei: 'attitude-sensei',
};

/** P0 不加载，仅预留接口（DoD #5）。P2_PRACTICE_LOOP 阶段才加载 */
export const DEFERRED_SKILL_IDS = ['feedback-cognition', 'reference-drawer'] as const;

/** skill 间分隔符 */
const SKILL_SEPARATOR = '\n\n---\n\n';

/**
 * 拼接 system prompt：5 个 core skill + 1 个 attitude skill（三选一）
 *
 * @param _phase 教学阶段（P0 不影响加载列表，仅预留签名供 P1 状态机使用）
 * @param attitude 当前态度档位
 * @returns 拼接后的 system prompt 字符串
 */
export function buildSystemPrompt(
  _phase: TeachingPhase,
  attitude: AttitudeLevel,
): string {
  const chunks: string[] = [];

  // 加载 5 个 core skill
  for (const id of CORE_SKILL_IDS) {
    const skill = SKILL_REGISTRY[id];
    if (skill) chunks.push(skill.content);
  }

  // 加载当前态度对应的 attitude skill
  const attSkillId = ATTITUDE_SKILL_MAP[attitude];
  const attSkill = SKILL_REGISTRY[attSkillId];
  if (attSkill) chunks.push(attSkill.content);

  return chunks.join(SKILL_SEPARATOR);
}

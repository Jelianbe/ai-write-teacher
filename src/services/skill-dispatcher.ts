import { SKILL_REGISTRY } from '@/assets/skills';
import type { AttitudeLevel, TeachingPhase } from '@/types/db';

const SKILL_SEPARATOR = '\n\n---\n\n';

export function buildSystemPrompt(
  phase: TeachingPhase,
  attitude: AttitudeLevel,
): string {
  const chunks: string[] = [];

  for (const [, skill] of Object.entries(SKILL_REGISTRY)) {
    const shouldLoad = shouldLoadSkill(skill.meta, phase, attitude);
    if (shouldLoad) {
      chunks.push(skill.content);
      if (__DEV__) {
        console.log(`[skill] loaded: ${skill.meta.id} (group=${skill.meta.group})`);
      }
    }
  }

  if (__DEV__) {
    console.log(`[skill] total loaded: ${chunks.length} skills`);
  }

  return chunks.join(SKILL_SEPARATOR);
}

function shouldLoadSkill(
  meta: typeof SKILL_REGISTRY[string]['meta'],
  phase: TeachingPhase,
  attitude: AttitudeLevel,
): boolean {
  if (meta.group === 'core') {
    return true;
  }

  if (meta.group === 'attitude') {
    return meta.loadWhen.attitudes.includes(attitude);
  }

  return (
    meta.loadWhen.phases.includes(phase) &&
    meta.loadWhen.attitudes.includes(attitude)
  );
}

import type { TeachingPhase } from '../types/db';

/**
 * 教学阶段迁移合法性校验（纯函数）。
 * 规则：P0→P1→P2→P3→P4 单向递进，拒绝跳级和回退。
 * - 同阶段（P0→P0 等）：合法（无迁移）
 * - P0→P1、P1→P2、P2→P3、P3→P4：合法（正常递进）
 * - P0→P2、P0→P3 等：不合法（跳级）
 * - P2→P1、P4→P0 等：不合法（回退）
 */
export function validatePhaseTransition(
  current: TeachingPhase,
  suggested: TeachingPhase,
): boolean {
  if (current === suggested) return true;
  const order: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'];
  const currentIdx = order.indexOf(current);
  const suggestedIdx = order.indexOf(suggested);
  return currentIdx !== -1 && suggestedIdx !== -1 && suggestedIdx === currentIdx + 1;
}

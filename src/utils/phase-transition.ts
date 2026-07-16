import type { TeachingPhase } from '../types/db';

const PHASE_ORDER: TeachingPhase[] = [
  'P0_ENGAGE',
  'P1_WORLD',
  'P2_PRACTICE_LOOP',
  'P3_TRAINING',
  'P4_REVIEW',
];

/**
 * 教学阶段迁移合法性校验（纯函数，位于 utils 层，无上层依赖）。
 * 规则：P0→P1→P2→P3→P4 单向递进，P4→P2 允许回退（下一训练周期重新进入循环）。
 * - 同阶段（P0→P0 等）：合法（无迁移）
 * - P0→P1、P1→P2、P2→P3、P3→P4：合法（正常递进）
 * - P4→P2：合法（下一个训练周期重新进入）
 * - 其他跳级或回退：不合法
 */
export function validatePhaseTransition(
  current: TeachingPhase,
  suggested: TeachingPhase,
): boolean {
  if (current === suggested) return true;
  const currentIdx = PHASE_ORDER.indexOf(current);
  const suggestedIdx = PHASE_ORDER.indexOf(suggested);
  if (currentIdx === -1 || suggestedIdx === -1) return false;
  // 正常递进：P0→P1→P2→P3→P4
  if (suggestedIdx === currentIdx + 1) return true;
  // 允许回退：P4→P2（下一训练周期重新进入）
  if (current === 'P4_REVIEW' && suggested === 'P2_PRACTICE_LOOP') return true;
  return false;
}

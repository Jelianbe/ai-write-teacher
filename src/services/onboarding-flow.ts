/**
 * Onboarding 完成流程（服务层）。
 *
 * 替代 ChatModals.tsx 中散落的问卷回调逻辑，职责单一：
 * - 写 OnboardingData（通过 updateOnboardingData 做 user 级 + session 级双写）
 * - 按 proficiency 映射到 beginner_level（T4），通过 updateBeginnerLevel 写入 teaching_state
 * - 写入兼容旧版本的 questionnaire_completed 标志（供 useBootstrap 双检查）
 *
 * 注意：skipped=true 时**不**设置 beginner_level（用户主动跳过，让 AI 自主判断）。
 */

import { updateOnboardingData } from '../db/dao/student-model-dao';
import { updateBeginnerLevel } from '../db/dao/teaching-state-dao';
import { setAppStateByKey } from '../db/dao/basic-dao';
import type { OnboardingData, ProficiencyLevel } from '../types/profile';
import type { BeginnerLevel } from '../types/db';

/**
 * proficiency → beginner_level 映射。
 *
 * - beginner     → N0_ENGAGE（零基础三句话开始）
 * - elementary   → N1_ELEMENTS（能写句子但缺要素，进句子练习）
 * - intermediate → N2_SCENE（跳过 N0-N1，进场景练习）
 * - advanced     → N3_DIAGNOSE（跳过 N0-N2，直接诊断）
 *
 * N4_INDEPENDENT 由 AI 按训练完成度推进，不由问卷直接设置。
 */
export function mapProficiencyToBeginnerLevel(
  p: ProficiencyLevel,
): BeginnerLevel | null {
  switch (p) {
    case 'beginner':
      return 'N0_ENGAGE';
    case 'elementary':
      return 'N1_ELEMENTS';
    case 'intermediate':
      return 'N2_SCENE';
    case 'advanced':
      return 'N3_DIAGNOSE';
    default:
      return null;
  }
}

/**
 * 提交 onboarding 问卷结果（含已跳过）。
 *
 * 执行顺序：
 * 1. updateOnboardingData → 阶段1已实现 user 级 app_state + session 级 student_model 双写
 * 2. 非 skipped → 调用 updateBeginnerLevel 设置 teaching_state.beginner_level
 * 3. 设置兼容旧版本的 questionnaire_completed = 'true' 标志
 *
 * 失败不做部分清理；调用方应 treat 为原子失败（整体报错给用户重试）。
 */
export async function submitOnboarding(
  sessionId: string,
  data: OnboardingData,
): Promise<void> {
  // 1. 双写 onboarding_data（user 级 + session 级）
  await updateOnboardingData(sessionId, data);

  // 2. 未跳过：映射并设置 beginner_level
  if (!data.skipped) {
    const level = mapProficiencyToBeginnerLevel(data.proficiency);
    if (level) {
      await updateBeginnerLevel(sessionId, level);
    }
  }

  // 3. 旧版本兼容标志：useBootstrap 目前仍检查 questionnaire_completed
  await setAppStateByKey('questionnaire_completed', 'true');
}

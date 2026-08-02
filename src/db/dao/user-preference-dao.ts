/**
 * User 级偏好数据 DAO（存储于 app_state key-value 表）。
 *
 * 与 session 级 student_model.onboarding_data 的区别：
 * - app_state 是全局单例 user 级，跨 session 共享
 * - student_model.onboarding_data 是 session 级，每个会话各自存储（兼容旧数据）
 *
 * 本 DAO 负责 user_onboarding_data（问卷 JSON） 和 onboarding_completed_v2（已完成标志）。
 */

import { getAppStateByKey, setAppStateByKey } from './basic-dao';
import { parseJson, stringifyJson } from '../index';
import type { OnboardingData } from '../../types/profile';

/** app_state 键名 */
const KEY_USER_ONBOARDING_DATA = 'user_onboarding_data';
const KEY_USER_ONBOARDING_COMPLETED = 'onboarding_completed_v2';

/**
 * 读取 user 级 onboarding 问卷数据。
 * 未写入时返回 null（调用方需降级读 student_model session 级数据兼容旧版本）。
 */
export async function getUserOnboardingData(): Promise<OnboardingData | null> {
  const raw = await getAppStateByKey(KEY_USER_ONBOARDING_DATA);
  if (!raw) return null;
  return parseJson<OnboardingData | null>(raw, null);
}

/**
 * 写入 user 级 onboarding 问卷数据。
 * 同时把 onboarding_completed_v2 置为 'true'（逻辑：一旦有数据，视为已完成问卷或已跳过）。
 */
export async function setUserOnboardingData(data: OnboardingData): Promise<void> {
  await setAppStateByKey(KEY_USER_ONBOARDING_DATA, stringifyJson(data));
  await setAppStateByKey(KEY_USER_ONBOARDING_COMPLETED, 'true');
}

/**
 * 检查 user 级 onboarding 是否已完成（含已跳过）。
 * 检查键 onboarding_completed_v2；'true' 视为已完成。
 */
export async function isUserOnboardingCompleted(): Promise<boolean> {
  const val = await getAppStateByKey(KEY_USER_ONBOARDING_COMPLETED);
  return val === 'true';
}

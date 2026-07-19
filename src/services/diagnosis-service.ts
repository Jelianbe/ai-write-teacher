/**
 * ★ 诊断状态唯一 Owner（Wave 6 重构后）
 *
 * 本文件是「诊断状态」概念的唯一 owner，所有对诊断状态（active_problem.status / resolved_at）
 * 的写入都必须经过本文件 → 最终落到 diagnosis-dao.resolveSyndromesBatch。
 *
 * Wave 6 重构要点：
 * 1. 吸收了原 diagnosis-lock.ts 的全部锁/解锁/漂移指标逻辑（CAL-5）
 * 2. unlockSyndromes 不再直接写 SQL，改为调用 diagnosis-dao.resolveSyndromesBatch
 *    解决了 resolved_at 字段在 diagnosis-lock / diagnosis-dao 双写的问题
 * 3. diagnosis-lock.ts 改为 thin re-export 适配器，向后兼容现有引用
 *
 * 历史注释（CAL-5 诊断锁定边界系统化）：
 * 为跨轮次诊断锁定提供三项增强：
 * 1. 锁定前提校验：置信度 ≥ 0.7 + 至少 2 处证据 + 学员确认
 * 2. 解锁触发条件：连续 2 次训练无效 / 质疑 ≥ 2 次 / 学员主动请求重诊
 * 3. 漂移监控指标：锁定率 / 质疑率 / 重诊一致率
 */
import {
  commitDiagnosis,
  getAllDiagnoses,
  confirmDiagnosis as daoConfirmDiagnosis,
  disputeDiagnosis as daoDisputeDiagnosis,
  resolveSyndromesBatch,
} from '../db/dao/diagnosis-dao';
import { appendTeachingHistory } from '../db/dao/student-model-dao';
import { getDb } from '../db/index';
import { buildStudentContext } from './student-profile';
import { processNewDiagnosis } from './syndrome-scheduler';
import type { DiagnosisResult, Severity } from '../types/db';
import type { TeachingState } from '../types/profile';
import { DIAGNOSIS_LOCK, DIAGNOSIS_LIMITS } from '@/config/shared-constants';

// ════════════════════════════════════════════════════════════════════════
// 类型定义（原 diagnosis-lock.ts）
// ════════════════════════════════════════════════════════════════════════

export interface LockPrecondition {
  confidence: number;
  evidenceCount: number;
  confirmedByStudent: boolean;
  meetsThreshold: boolean;
  reason: string;
}

export interface UnlockTrigger {
  shouldUnlock: boolean;
  reason: string;
  consecutiveFailedTrainings: number;
  disputeCount: number;
}

export interface DriftMetrics {
  /** 锁定率：锁定症候数 / 总诊断症候数 */
  lockRate: number;
  /** 质疑率：被质疑的症候数 / 总诊断症候数 */
  disputeRate: number;
  /** 重诊一致率：重诊后严重度未变的症候占比 */
  reDiagnosisConsistency: number;
  /** 总诊断次数 */
  totalDiagnoses: number;
  /** 当前锁定症候数 */
  lockedCount: number;
  /** 本次会话中发生的质疑次数 */
  disputeCount: number;
}

// ════════════════════════════════════════════════════════════════════════
// 锁定前提校验
// ════════════════════════════════════════════════════════════════════════

const MIN_CONFIDENCE = DIAGNOSIS_LOCK.MIN_CONFIDENCE;
const MIN_EVIDENCE_COUNT = DIAGNOSIS_LOCK.MIN_EVIDENCE_COUNT;

/**
 * 校验一个症候是否满足锁定前提。
 * 条件：置信度 ≥ 0.7 + 至少 2 条证据 + 学员已确认（非 disputed）。
 */
export function validateLockPrecondition(params: {
  confidence: number;
  evidence: string[];
  confirmationStatus: 'pending' | 'confirmed' | 'disputed' | 'partial';
}): LockPrecondition {
  const { confidence, evidence, confirmationStatus } = params;
  const reasons: string[] = [];

  if (confidence < MIN_CONFIDENCE) {
    reasons.push(`置信度 ${(confidence * 100).toFixed(0)}% 低于阈值 ${(MIN_CONFIDENCE * 100).toFixed(0)}%`);
  }

  const evidenceCount = evidence?.length ?? 0;
  if (evidenceCount < MIN_EVIDENCE_COUNT) {
    reasons.push(`证据条数 ${evidenceCount} 不足 ${MIN_EVIDENCE_COUNT}`);
  }

  if (confirmationStatus === 'disputed') {
    reasons.push('学员已质疑该诊断');
  }

  const meetsThreshold = reasons.length === 0;
  return {
    confidence,
    evidenceCount,
    confirmedByStudent: confirmationStatus === 'confirmed' || confirmationStatus === 'partial',
    meetsThreshold,
    reason: meetsThreshold ? '满足锁定条件' : reasons.join('；'),
  };
}

// ════════════════════════════════════════════════════════════════════════
// 解锁触发条件
// ════════════════════════════════════════════════════════════════════════

const CONSECUTIVE_FAIL_THRESHOLD = DIAGNOSIS_LOCK.CONSECUTIVE_FAIL_THRESHOLD;
const DISPUTE_THRESHOLD = DIAGNOSIS_LOCK.DISPUTE_THRESHOLD;

/**
 * 判断症候是否应解锁。
 *
 * 触发条件（任一满足）：
 * - 连续 2 次训练评估为 failed
 * - 该症候被质疑 ≥ 2 次
 */
export async function shouldUnlockSyndrome(
  sessionId: string,
  syndromeId: string,
): Promise<UnlockTrigger> {
  const db = await getDb();

  // 查询训练评估结果：最近的 failed 连续次数
  const trainingRows = await db.getAllAsync<{
    result: string;
  }>(
    `SELECT result FROM teaching_history
       WHERE session_id = ? AND syndrome_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
    [sessionId, syndromeId, CONSECUTIVE_FAIL_THRESHOLD],
  );

  let consecutiveFailedTrainings = 0;
  for (const row of trainingRows) {
    if (row.result === 'failed') {
      consecutiveFailedTrainings++;
    } else {
      break;
    }
  }

  // 查询质疑次数
  const disputeRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM teaching_history
       WHERE session_id = ? AND syndrome_id = ? AND action = 'dispute'`,
    [sessionId, syndromeId],
  );
  const disputeCount = disputeRow?.cnt ?? 0;

  const shouldUnlock =
    consecutiveFailedTrainings >= CONSECUTIVE_FAIL_THRESHOLD ||
    disputeCount >= DISPUTE_THRESHOLD;

  const reasons: string[] = [];
  if (consecutiveFailedTrainings >= CONSECUTIVE_FAIL_THRESHOLD) {
    reasons.push(`连续 ${consecutiveFailedTrainings} 次训练无效`);
  }
  if (disputeCount >= DISPUTE_THRESHOLD) {
    reasons.push(`被质疑 ${disputeCount} 次`);
  }

  return {
    shouldUnlock,
    reason: shouldUnlock ? reasons.join('；') : '不满足解锁条件',
    consecutiveFailedTrainings,
    disputeCount,
  };
}

// ════════════════════════════════════════════════════════════════════════
// 漂移监控指标
// ════════════════════════════════════════════════════════════════════════

/**
 * 计算会话的诊断漂移监控指标。
 */
export async function computeDriftMetrics(sessionId: string): Promise<DriftMetrics> {
  const db = await getDb();

  // 总诊断次数
  const totalRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM diagnosis_results WHERE session_id = ?`,
    [sessionId],
  );
  const totalDiagnoses = totalRow?.cnt ?? 0;

  // 当前锁定症候数
  const lockedRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM active_problem
       WHERE session_id = ? AND status = 'active'`,
    [sessionId],
  );
  const lockedCount = lockedRow?.cnt ?? 0;

  // 被质疑的总次数
  const disputeRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM teaching_history
       WHERE session_id = ? AND action = 'dispute'`,
    [sessionId],
  );
  const disputeCount = disputeRow?.cnt ?? 0;

  // 总症候诊断条目数（用于计算比率）
  let totalSyndromeEntries = 0;
  const diagRows = await db.getAllAsync<{ syndromes: string }>(
    `SELECT syndromes FROM diagnosis_results WHERE session_id = ?`,
    [sessionId],
  );
  for (const row of diagRows) {
    try {
      const parsed = JSON.parse(row.syndromes);
      if (Array.isArray(parsed)) totalSyndromeEntries += parsed.length;
    } catch { /* skip */ }
  }

  // 锁定率
  const lockRate = totalSyndromeEntries > 0
    ? lockedCount / totalSyndromeEntries
    : 0;

  // 质疑率
  const disputeRate = totalSyndromeEntries > 0
    ? disputeCount / totalSyndromeEntries
    : 0;

  // 重诊一致率：比较同一症候前后两次诊断的严重度是否一致
  const consistencyRow = await db.getFirstAsync<{ consistency: number }>(
    `WITH ordered AS (
       SELECT
         syndromes,
         timestamp,
         ROW_NUMBER() OVER (ORDER BY timestamp ASC) as rn
       FROM diagnosis_results
       WHERE session_id = ?
     )
     SELECT
       AVG(CASE WHEN curr_sev = prev_sev THEN 1.0 ELSE 0.0 END) as consistency
     FROM (
       SELECT
         j2.value ->> '$.severity' as curr_sev,
         j1.value ->> '$.severity' as prev_sev
       FROM ordered o1
       JOIN ordered o2 ON o2.rn = o1.rn + 1
       JOIN json_each(o1.syndromes) j1
       JOIN json_each(o2.syndromes) j2 ON j1.value ->> '$.syndrome_id' = j2.value ->> '$.syndrome_id'
     )`,
    [sessionId],
  );
  const reDiagnosisConsistency = consistencyRow?.consistency ?? 1.0;

  return {
    lockRate: Math.round(lockRate * 100) / 100,
    disputeRate: Math.round(disputeRate * 100) / 100,
    reDiagnosisConsistency: Math.round(reDiagnosisConsistency * 100) / 100,
    totalDiagnoses,
    lockedCount,
    disputeCount,
  };
}

/**
 * 格式化漂移指标为可读文本（供 debug 日志或 Dashboard 展示）。
 */
export function formatDriftMetrics(metrics: DriftMetrics): string {
  return [
    `锁定率: ${(metrics.lockRate * 100).toFixed(0)}% (${metrics.lockedCount}个)`,
    `质疑率: ${(metrics.disputeRate * 100).toFixed(0)}% (${metrics.disputeCount}次)`,
    `重诊一致率: ${(metrics.reDiagnosisConsistency * 100).toFixed(0)}%`,
    `总诊断: ${metrics.totalDiagnoses}次`,
  ].join(' | ');
}

// ════════════════════════════════════════════════════════════════════════
// 锁定/解锁操作（resolved_at 写入统一走 diagnosis-dao.resolveSyndromesBatch）
// ════════════════════════════════════════════════════════════════════════

/**
 * 批量解锁症候（将 active_problem status 设为 'resolved'）。
 *
 * ★ Wave 6 重构：原直接 SQL 写入 resolved_at，现改为调用 diagnosis-dao.resolveSyndromesBatch，
 *   与 diagnosis-dao.resolveProblem 共享同一个写入入口，消除 dual truth source。
 */
export async function unlockSyndromes(
  sessionId: string,
  syndromeIds: string[],
): Promise<number> {
  return resolveSyndromesBatch(sessionId, syndromeIds);
}

/**
 * 在每次诊断提交后自动检测应解锁的症候并执行解锁。
 * 应在 commitDiagnosisWithHistory 调用后执行。
 */
export async function autoCheckAndUnlock(sessionId: string): Promise<string[]> {
  const db = await getDb();
  const activeRows = await db.getAllAsync<{ syndrome_id: string }>(
    `SELECT syndrome_id FROM active_problem
       WHERE session_id = ? AND status = 'active'`,
    [sessionId],
  );

  const toUnlock: string[] = [];
  for (const row of activeRows) {
    const trigger = await shouldUnlockSyndrome(sessionId, row.syndrome_id);
    if (trigger.shouldUnlock) {
      toUnlock.push(row.syndrome_id);
    }
  }

  if (toUnlock.length > 0) {
    await unlockSyndromes(sessionId, toUnlock);
  }

  return toUnlock;
}

// ════════════════════════════════════════════════════════════════════════
// 诊断业务编排（原 diagnosis-service.ts 主体）
// ════════════════════════════════════════════════════════════════════════

export async function confirmDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
  level: 'confirmed' | 'partial' = 'confirmed',
): Promise<void> {
  await daoConfirmDiagnosis(sessionId, syndromeId, syndromeName, severity);
  if (level === 'partial') {
    await appendTeachingHistory(sessionId, {
      type: 'confirmation',
      syndromes: [syndromeId],
      syndromeName,
      severity,
      action: 'partial_confirmed',
      timestamp: Math.floor(Date.now() / 1000),
      sessionId,
    });
  }
}

export async function disputeDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
): Promise<void> {
  await daoDisputeDiagnosis(sessionId, syndromeId, syndromeName);
}

export async function loadSyndromeTeachingStates(
  sessionId: string,
): Promise<Record<string, TeachingState>> {
  const { profile } = await buildStudentContext(sessionId);
  const result: Record<string, TeachingState> = {};
  for (const [id, agg] of Object.entries(profile.syndromeProfile)) {
    result[id] = agg.teachingState;
  }
  return result;
}

async function calculateEffectiveness(diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'>): Promise<'improved' | 'no_change' | 'worsened' | undefined> {
  if (diagnosis.syndromes.length === 0) return undefined;

  const order: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
  let effectiveness: 'improved' | 'no_change' | 'worsened' | undefined;

  const pastEntries = await getAllDiagnoses();
  const syndromeIds = diagnosis.syndromes.map(s => s.syndrome_id);

  for (const sid of syndromeIds) {
    const sameSyndrome = pastEntries
      .filter(e => e.syndromeId === sid)
      .sort((a, b) => b.timestamp - a.timestamp);
    if (sameSyndrome.length >= DIAGNOSIS_LIMITS.REPEAT_SYNDROME_THRESHOLD) {
      const prev = sameSyndrome[1].severity;
      const curr = sameSyndrome[0].severity;
      if (order[curr] < order[prev]) { effectiveness = 'improved'; break; }
      if (order[curr] > order[prev]) { effectiveness = 'worsened'; break; }
    }
  }

  return effectiveness;
}

export async function commitDiagnosisWithHistory(
  diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'>,
  sessionId: string,
  messageId: string,
): Promise<void> {
  try {
    await commitDiagnosis({
      ...diagnosis,
      session_id: sessionId,
      message_id: messageId,
    });
    if (__DEV__) {
      console.log(
        '[commitDiagnosis] 诊断已写入',
        diagnosis.syndromes.length,
        '条症候',
      );
    }

    const maxSeverity = diagnosis.syndromes.reduce<Severity>((max, s) => {
      const order: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
      return order[s.severity] > order[max] ? s.severity : max;
    }, 'L1' as Severity);

    const effectiveness = await calculateEffectiveness(diagnosis);

    try {
      const historyRecord: Record<string, unknown> = {
        type: 'diagnosis',
        syndromes: diagnosis.syndromes.map(s => s.syndrome_id),
        maxSeverity,
        timestamp: Math.floor(Date.now() / 1000),
        sessionId,
      };
      if (diagnosis.teaching_mode) {
        historyRecord.teaching_mode = diagnosis.teaching_mode;
      } else {
        historyRecord.teaching_mode = 'socratic';
      }
      if (effectiveness) {
        historyRecord.effectiveness = effectiveness;
      }
      await appendTeachingHistory(sessionId, historyRecord);
      if (__DEV__) {
        console.log('[TeachingHistory] 教学历史已写入',
          diagnosis.teaching_mode ? `模式:${diagnosis.teaching_mode}` : '',
          effectiveness ? `效果:${effectiveness}` : '',
        );
      }
    } catch (e) {
      if (__DEV__) console.warn('[TeachingHistory] 写入失败', e);
    }

    try {
      await processNewDiagnosis(
        diagnosis.syndromes.map(s => ({ syndromeId: s.syndrome_id, severity: s.severity }))
      );
      if (__DEV__) {
        console.log('[FSRS] 卡片状态已更新');
      }
    } catch (e) {
      if (__DEV__) console.warn('[FSRS] 卡片更新失败', e);
    }

    // CAL-5: 诊断提交后自动检测应解锁的症候
    try {
      const unlocked = await autoCheckAndUnlock(sessionId);
      if (unlocked.length > 0 && __DEV__) {
        console.log('[DiagnosisLock] 自动解锁症候', unlocked.length, '个:', unlocked.join(', '));
      }
    } catch (e) {
      if (__DEV__) console.warn('[DiagnosisLock] 自动解锁检测失败', e);
    }
  } catch (e) {
    if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
  }
}

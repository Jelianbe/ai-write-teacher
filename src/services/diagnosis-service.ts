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
import { appendTeachingHistory, getTeachingHistory } from '../db/dao/student-model-dao';
import type { ConfirmationRecord, TrainingRecord } from '../db/dao/student-model-dao';
import { getDb } from '../db/index';
import { buildStudentContext } from './student-profile';
// T-011: syndrome-scheduler 已从 import 链移除（FSRS 间隔重复算法，P1 阶段不必要）
import type { DiagnosisResult, Severity } from '../types/db';
import type { TeachingState } from '../types/profile';
import { DIAGNOSIS_LOCK, DIAGNOSIS_LIMITS } from '@/config/shared-constants';

// ════════════════════════════════════════════════════════════════════════
// 类型定义（原 diagnosis-lock.ts）
// ════════════════════════════════════════════════════════════════════════

export interface UnlockTrigger {
  shouldUnlock: boolean;
  reason: string;
  consecutiveFailedTrainings: number;
  disputeCount: number;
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
  // teaching_history 是 student_model 表的 JSON 列（非独立表）
  // 改为应用层读取 + 过滤，原 SQL 把 JSON 列当表查必抛错
  const allHistory = await getTeachingHistory(sessionId);
  const syndromeHistory = allHistory.filter(
    (r): r is ConfirmationRecord =>
      r.type === 'confirmation' && r.syndromes.includes(syndromeId),
  );

  const trainingRecords = allHistory
    .filter((r): r is TrainingRecord =>
      r.type === 'training' && r.syndromeId === syndromeId
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  let consecutiveFailedTrainings = 0;
  for (let i = trainingRecords.length - 1; i >= 0; i--) {
    if (trainingRecords[i].result === 'failed') {
      consecutiveFailedTrainings++;
    } else {
      break;
    }
  }

  // 质疑次数：action='disputed'
  const disputeCount = syndromeHistory.filter((r) => r.action === 'disputed').length;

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
  const db = await getDb();
  try {
    // ★ Wave 6 followup：用事务包裹 4 个写入点，保证「全有或全无」一致性
    // 任一失败 → 整体回滚 + 外层 console.warn 一次
    await db.withTransactionAsync(async () => {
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

      // T-011: processNewDiagnosis（FSRS 卡片状态更新）已移除
      // 原本调用 syndrome-scheduler.processNewDiagnosis 更新 FSRS 间隔重复卡片，
      // P1 阶段不需要间隔重复，移出 import 链

      // CAL-5: 诊断提交后自动检测应解锁的症候（事务内执行，保证解锁与诊断一致）
      const unlocked = await autoCheckAndUnlock(sessionId);
      if (unlocked.length > 0 && __DEV__) {
        console.log('[DiagnosisLock] 自动解锁症候', unlocked.length, '个:', unlocked.join(', '));
      }
    });
  } catch (e) {
    // 事务任一阶段失败 → 整体回滚，外层只 warn 一次
    if (__DEV__) console.warn('[commitDiagnosis] 诊断事务失败已回滚', e);
  }
}

/**
 * DESIGN-002-B3b/B3c-1: training-input-builder
 *
 * 为指定活跃症候构建 training-evaluator 的输入参数。
 *
 * 数据源（B3c-1 起，含 TrainingRecord）：
 * - DiagnosisRecord（teaching_history JSON）→ severityInput + occurrenceCount + gapDays + consecutiveLowSeverity
 * - ConfirmationRecord（teaching_history JSON）→ wasResolvedToL1 + studentAbandoned
 * - TrainingRecord（teaching_history JSON，3c-1 起持久化）→ passRateInput + consecutiveFailures + consecutivePasses + trainingCount
 * - active_problem 表（外部传入）→ currentSeverity
 *
 * 仍为占位的字段：
 * - fsrsStability: null（FSRS 未启用，延后到 FSRS 任务）
 * - stateTransitionInput.fsrsIntervalDays: 0（FSRS 未启用，consolidating → mastered 规则不可达）
 *
 * FIX-TRAINING-STATE-001 已补全：
 * - stateTransitionInput.trainingStarted: trainingRecords.length > 0
 * - stateTransitionInput.consolidationObservations: trainingRecords.length（保守代理）
 * - stateTransitionInput.relapseDetected: previousSeverity='L1' && currentSeverity ∈ {'L2', 'L3'}
 * - stateTransitionInput.studentAbandoned: 存在 action='rejected' 且 syndromes 含该 syndromeId 的 ConfirmationRecord
 * - minDataInput.consolidationObservations: trainingRecords.length（同步真实计算）
 *
 * 真源引用：
 * - training-evaluator.ts buildEvaluationSummary（输入字段定义）
 * - training-evaluator.ts transitionTeachingState（stateTransitionInput 字段语义）
 * - context-injector.ts TrainingInjectionInput（类型）
 * - student-model-dao.ts DiagnosisRecord / ConfirmationRecord / TrainingRecord（数据源）
 *
 * 实现说明（与交接文档的偏差）：
 * 1. DiagnosisRecord 仅存储 `maxSeverity`（跨所有症候的最大严重度），
 *    不存储 per-syndrome severity。因此 `previousSeverity` 取最近一次含该
 *    syndromeId 的 DiagnosisRecord.maxSeverity 作为代理值（已在完成报告中记录）。
 * 2. `activeProblemMeta.created_at` 标记为可选（listActiveProblems 不返回
 *    created_at，且 diagnosis-dao.ts 不在本批次修改范围内；3c 扩展时可补全）。
 * 3. `ConfirmationRecord.action` 类型联合当前为 `'confirmed' | 'disputed'`，不包含
 *    `'rejected'`。handover §3.1.4 要求检测 `action === 'rejected'`，故运行时
 *    比较使用 `(r.action as string) === 'rejected'` 进行类型断言（编译期绕过、
 *    运行时按字符串判定）。该偏差已在完成报告中记录，待后续 ConfirmationRecord
 *    schema 扩展时移除类型断言。
 */

import type { TrainingInjectionInput } from './context-injector';
import type { Severity } from '../types/db';
import { getTeachingHistory } from '../db/dao/student-model-dao';
import type { DiagnosisRecord, ConfirmationRecord, TrainingRecord } from '../db/dao/student-model-dao';

/** 数据不足阈值：少于 2 条诊断无法判断趋势（无 previousSeverity 可比对） */
const MIN_DIAGNOSIS_COUNT_FOR_TREND = 2;

/** 一天的秒数（teaching_history 时间戳为秒级） */
const SECONDS_PER_DAY = 86400;

/**
 * 构建活跃症候的 training-evaluator 输入。
 *
 * @returns TrainingInjectionInput 或 null（数据不足或解析失败时）
 */
export async function buildTrainingInputForActiveSyndrome(
  sessionId: string,
  syndromeId: string,
  activeProblemMeta: {
    currentSeverity: Severity;
    /** active_problem.created_at；listActiveProblems 当前不返回该字段，标记为可选 */
    created_at?: number;
  },
): Promise<TrainingInjectionInput | null> {
  try {
    const history = await getTeachingHistory(sessionId);

    // 筛选含目标症候的 DiagnosisRecord，按时间倒序
    const diagnosisRecords = history
      .filter((r): r is DiagnosisRecord => r.type === 'diagnosis')
      .filter(r => Array.isArray(r.syndromes) && r.syndromes.includes(syndromeId))
      .sort((a, b) => b.timestamp - a.timestamp);

    const diagnosisCount = diagnosisRecords.length;

    // 筛选目标症候的 TrainingRecord，按时间正序
    const trainingRecords = history
      .filter((r): r is TrainingRecord =>
        r.type === 'training' && r.syndromeId === syndromeId
      )
      .sort((a, b) => a.timestamp - b.timestamp);

    // 计算连续失败次数（从末尾倒序）
    let consecutiveFailures = 0;
    for (let i = trainingRecords.length - 1; i >= 0; i--) {
      if (trainingRecords[i].result === 'failed') {
        consecutiveFailures++;
      } else {
        break;
      }
    }

    // 计算连续通过次数（从末尾倒序）
    let consecutivePasses = 0;
    for (let i = trainingRecords.length - 1; i >= 0; i--) {
      if (trainingRecords[i].result === 'passed') {
        consecutivePasses++;
      } else {
        break;
      }
    }

    const passCount = trainingRecords.filter(r => r.result === 'passed').length;
    const totalCount = trainingRecords.length;

    // 数据不足时跳过注入（§4.3：diagnosisCount < 2）
    if (diagnosisCount < MIN_DIAGNOSIS_COUNT_FOR_TREND) {
      return null;
    }

    // previousSeverity：取倒数第二条 DiagnosisRecord.maxSeverity
    // 真源说明：DiagnosisRecord 不存储 per-syndrome severity，maxSeverity 为
    // 该次诊断中所有症候的最大严重度。作为 previousSeverity 的代理值。
    const previousRecord = diagnosisRecords[1];
    const previousSeverity = (previousRecord.maxSeverity as Severity) ?? 'L2';

    // occurrenceCount：含该 syndromeId 的诊断记录数
    const occurrenceCount = diagnosisCount;

    // gapDays：最近两次诊断时间戳差值 / 86400
    const gapDays = Math.floor(
      (diagnosisRecords[0].timestamp - previousRecord.timestamp) / SECONDS_PER_DAY,
    );

    // wasResolvedToL1：检查是否存在 action='confirmed' 且 severity='L1' 的 ConfirmationRecord
    const wasResolvedToL1 = history
      .filter((r): r is ConfirmationRecord => r.type === 'confirmation')
      .some(
        r =>
          r.action === 'confirmed' &&
          r.severity === 'L1' &&
          Array.isArray(r.syndromes) &&
          r.syndromes.includes(syndromeId),
      );

    // consecutiveLowSeverity：从最近一次诊断往前数，连续 maxSeverity='L1' 的次数
    let consecutiveLowSeverity = 0;
    for (const r of diagnosisRecords) {
      if (r.maxSeverity === 'L1') {
        consecutiveLowSeverity++;
      } else {
        break;
      }
    }

    // FIX-TRAINING-STATE-001: 真实计算 stateTransitionInput 4 个字段
    // 真源: training-evaluator.ts transitionTeachingState
    const trainingStarted = trainingRecords.length > 0;
    const consolidationObservations = trainingRecords.length; // 保守代理值（FSRS 未启用，详见 handover §3.1.2）
    const relapseDetected =
      previousSeverity === 'L1' &&
      (activeProblemMeta.currentSeverity === 'L2' ||
        activeProblemMeta.currentSeverity === 'L3');
    const studentAbandoned = history
      .filter((r): r is ConfirmationRecord => r.type === 'confirmation')
      .some(
        r =>
          // 类型断言：当前 ConfirmationRecord.action 联合不含 'rejected'，
          // handover §3.1.4 语义需要检测 'rejected'。运行时按字符串判定。
          (r.action as string) === 'rejected' &&
          Array.isArray(r.syndromes) &&
          r.syndromes.includes(syndromeId),
      );

    return {
      syndromeId,
      severityInput: {
        currentSeverity: activeProblemMeta.currentSeverity,
        previousSeverity,
        occurrenceCount,
      },
      passRateInput: { passCount, totalCount },
      fsrsStability: null,
      deteriorationInput: {
        syndromeId,
        currentSeverity: activeProblemMeta.currentSeverity,
        previousSeverity,
        wasResolvedToL1,
        consecutiveFailures,
        reboundPattern: false,
        gapDays,
        // 保守值，不主动计算（§4.2）
        newConcurrentSyndromes: 0,
      },
      teachingState: 'identified',
      stateTransitionInput: {
        trainingStarted,
        consecutiveLowSeverity,
        consecutivePasses,
        fsrsIntervalDays: 0, // FSRS 未启用，consolidating → mastered 规则不可达
        consolidationObservations,
        relapseDetected,
        studentAbandoned,
      },
      minDataInput: {
        diagnosisCount,
        trainingCount: trainingRecords.length,
        consolidationObservations,
      },
    };
  } catch {
    // JSON 解析失败或其他异常 → 返回 null（容错，§5.2 D1 用例）
    return null;
  }
}

/**
 * P1-1 多轮评估服务
 * 从诊断历史和训练历史计算趋势、达标率、严重度变化
 */
import type { Severity, DiagnosisRow } from '../types/db';
import type { EvaluationData, EvaluationTrend, SyndromeEvaluationDetail } from '../types/display';
import type { TeachingState } from '../types/profile';
import { listDiagnosisHistory, listActiveProblems } from '../db/dao/diagnosis-dao';
import { getTeachingHistory } from '../db/dao/student-model-dao';
import type { DiagnosisRecord, ConfirmationRecord } from '../db/dao/student-model-dao';
import { EVALUATION_THRESHOLDS } from '@/config/shared-constants';

/**
 * 计算某轮评估数据
 */
export async function computeRoundEvaluation(
  sessionId: string,
  round: number,
): Promise<EvaluationData | null> {
  try {
    const diagnoses = await listDiagnosisHistory(sessionId);
    if (diagnoses.length === 0) return null;

    const activeProblems = await listActiveProblems(sessionId);
    const teachingHistory = await getTeachingHistory(sessionId);

    // 训练次数 = teaching_history 中诊断记录数
    const diagnosisRecords = teachingHistory.filter(
      (r): r is DiagnosisRecord => r.type === 'diagnosis',
    );
    const confirmationRecords = teachingHistory.filter(
      (r): r is ConfirmationRecord => r.type === 'confirmation',
    );

    const trainingCount = diagnosisRecords.length || 1;

    // 达标数 = teaching_history 中 confirmed 的确认记录数
    const confirmedCount = confirmationRecords.filter(
      (r) => r.action === 'confirmed',
    ).length;
    const disputedCount = confirmationRecords.filter(
      (r) => r.action === 'disputed',
    ).length;
    const totalConfirms = confirmedCount + disputedCount;

    // 达标率 = confirmed / total confirmations，无确认数据时回退到基于诊断历史计算
    let passRate: number;
    if (totalConfirms > 0) {
      passRate = confirmedCount / totalConfirms;
    } else if (round > 0) {
      // 无确认数据但有诊断记录：基于 trend 反推（最近期改善 → 偏高，恶化 → 偏低）
      passRate = 0.5;
    } else {
      passRate = 0.5;
    }

    // 趋势 = classifyTrend(passRate, diagnoses)
    const trend = classifyTrend(passRate, diagnoses);

    // 严重度变化
    let severityDelta: number | undefined;
    if (round > 0 && diagnoses.length >= 2) {
      const prevSeverity = getAverageSeverity(diagnoses.slice(-2, -1));
      const currSeverity = getAverageSeverity(diagnoses.slice(-1));
      severityDelta = currSeverity - prevSeverity;
    }

    // 症候明细：基于 active_problem + teaching_history 统计
    const syndromeDetails: SyndromeEvaluationDetail[] = activeProblems.map((problem) => {
      // 该症候的确认/争议次数
      const syndromeConfirms = confirmationRecords.filter(
        (r) => r.syndromes.includes(problem.syndrome_id),
      );
      const syndromeConfirmed = syndromeConfirms.filter((r) => r.action === 'confirmed').length;

      // 该症候在诊断记录中出现次数
      const syndromeDiagnosisCount = diagnosisRecords.filter(
        (r) => r.syndromes.includes(problem.syndrome_id),
      ).length;

      const syndromePassCount = syndromeConfirmed;
      const syndromeTotalCount = Math.max(syndromeDiagnosisCount, 1);

      return {
        syndromeId: problem.syndrome_id,
        syndromeName: problem.syndrome_name,
        currentSeverity: problem.severity,
        teachingState: 'identified' as TeachingState,
        passCount: syndromePassCount,
        totalCount: syndromeTotalCount,
        trend: syndromePassCount / syndromeTotalCount >= EVALUATION_THRESHOLDS.PASS_RATE_IMPROVING
          ? 'improving'
          : syndromePassCount / syndromeTotalCount >= EVALUATION_THRESHOLDS.PASS_RATE_WORSENING
            ? 'stable'
            : 'worsening',
      };
    });

    const summaryText = generateSummaryText(trend, passRate);

    return {
      round,
      trend,
      trainingCount,
      passRate,
      severityDelta,
      summaryText,
      syndromeDetails,
      generatedAt: Date.now(),
    };
  } catch (error) {
    if (__DEV__) {
      console.error('[computeRoundEvaluation] 计算评估数据失败', error);
    }
    return null;
  }
}

/**
 * 构建阶段总结
 */
export async function buildPhaseSummary(
  sessionId: string,
): Promise<{
  result: 'passed' | 'partial' | 'failed';
  resolvedSyndromeCount: number;
  trainingCount: number;
  trend: EvaluationTrend;
} | null> {
  try {
    const evaluation = await computeRoundEvaluation(sessionId, 0);
    if (!evaluation) return null;

    let result: 'passed' | 'partial' | 'failed' = 'partial';
    if (evaluation.passRate >= EVALUATION_THRESHOLDS.PHASE_PASS_RATE && evaluation.trend === 'improving') {
      result = 'passed';
    } else if (evaluation.passRate < EVALUATION_THRESHOLDS.PHASE_FAIL_RATE || evaluation.trend === 'worsening') {
      result = 'failed';
    }

    return {
      result,
      resolvedSyndromeCount: evaluation.syndromeDetails?.filter(
        (s) => s.teachingState === 'mastered',
      ).length || 0,
      trainingCount: evaluation.trainingCount,
      trend: evaluation.trend,
    };
  } catch (error) {
    if (__DEV__) {
      console.error('[buildPhaseSummary] 构建阶段总结失败', error);
    }
    return null;
  }
}

/**
 * 分类趋势
 */
export function classifyTrend(
  passRate: number,
  diagnoses: DiagnosisRow[],
): EvaluationTrend {
  if (passRate >= EVALUATION_THRESHOLDS.PASS_RATE_IMPROVING) return 'improving';
  if (passRate < EVALUATION_THRESHOLDS.PASS_RATE_WORSENING) return 'worsening';

  // 中等达标率：检查严重度变化趋势
  if (diagnoses.length >= 2) {
    const prevSeverity = getAverageSeverity(diagnoses.slice(-2, -1));
    const currSeverity = getAverageSeverity(diagnoses.slice(-1));
    if (currSeverity < prevSeverity) return 'improving';
    if (currSeverity > prevSeverity) return 'worsening';
  }

  return 'stable';
}

/**
 * 获取平均严重度（数值）
 */
function getAverageSeverity(diagnoses: DiagnosisRow[]): number {
  if (diagnoses.length === 0) return 2;

  let totalSeverity = 0;
  let count = 0;

  diagnoses.forEach((d) => {
    try {
      const syndromes = JSON.parse(d.syndromes || '[]') as Array<{ severity: Severity }>;
      syndromes.forEach((s) => {
        totalSeverity += severityToNumber(s.severity);
        count++;
      });
    } catch {
      // 忽略解析错误
    }
  });

  return count > 0 ? totalSeverity / count : 2;
}

function severityToNumber(severity: Severity): number {
  switch (severity) {
    case 'L1': return 1;
    case 'L2': return 2;
    case 'L3': return 3;
    default: return 2;
  }
}

function generateSummaryText(trend: EvaluationTrend, passRate: number): string {
  switch (trend) {
    case 'improving':
      return '整体进步明显，继续保持';
    case 'worsening':
      return '需要关注，建议调整训练策略';
    case 'stable':
      return passRate >= EVALUATION_THRESHOLDS.STABLE_SUBDIVIDE ? '表现稳定，持续练习' : '仍有提升空间，继续加油';
    default:
      return '训练进行中';
  }
}

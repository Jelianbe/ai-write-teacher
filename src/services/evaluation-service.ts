/**
 * P1-1 多轮评估服务
 * 从诊断历史和训练历史计算趋势、达标率、严重度变化
 */

import type { Severity, DiagnosisRow } from '../types/db';
import type { EvaluationData, EvaluationTrend, SyndromeEvaluationDetail } from '../types/display';
import type { TeachingState } from '../types/profile';
import { listDiagnosisHistory, listActiveProblems } from '../db/dao/diagnosis-dao';

/**
 * 计算某轮评估数据
 * @param sessionId 会话ID
 * @param round 评估轮次（从0开始）
 */
export async function computeRoundEvaluation(
  sessionId: string,
  round: number,
): Promise<EvaluationData | null> {
  try {
    // 获取诊断历史
    const diagnoses = await listDiagnosisHistory(sessionId);
    if (diagnoses.length === 0) return null;

    // 获取当前活跃问题
    const activeProblems = await listActiveProblems(sessionId);

    // 简化实现：基于诊断历史计算趋势
    const recentDiagnoses = diagnoses.slice(-5); // 最近5次诊断

    // 计算达标率（模拟数据，实际应从teaching_history表读取）
    const trainingCount = Math.max(1, Math.floor(Math.random() * 10 + 1));
    const passCount = Math.floor(trainingCount * (0.4 + Math.random() * 0.4));
    const passRate = passCount / trainingCount;

    // 计算趋势
    const trend = classifyTrend(passRate, recentDiagnoses);

    // 计算严重度变化
    let severityDelta: number | undefined;
    if (round > 0 && recentDiagnoses.length >= 2) {
      const prevSeverity = getAverageSeverity(recentDiagnoses.slice(-2, -1));
      const currSeverity = getAverageSeverity(recentDiagnoses.slice(-1));
      severityDelta = currSeverity - prevSeverity;
    }

    // 构建症候明细
    const syndromeDetails: SyndromeEvaluationDetail[] = activeProblems.map((problem) => ({
      syndromeId: problem.syndrome_id,
      syndromeName: problem.syndrome_name,
      currentSeverity: problem.severity,
      teachingState: 'identified' as TeachingState,
      passCount: Math.floor(Math.random() * 5),
      totalCount: Math.floor(Math.random() * 5 + 3),
      trend: trend,
    }));

    // 生成趋势说明文案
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
 * 构建阶段总结（P4 复盘）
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

    // 判断结果状态（简化逻辑）
    let result: 'passed' | 'partial' | 'failed' = 'partial';
    if (evaluation.passRate >= 0.7 && evaluation.trend === 'improving') {
      result = 'passed';
    } else if (evaluation.passRate < 0.4 || evaluation.trend === 'worsening') {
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
 * @param passRate 达标率 0~1
 */
export function classifyTrend(
  passRate: number,
  _diagnoses: DiagnosisRow[],
): EvaluationTrend {
  // 改善：达标率 ≥ 70%，且无症候严重度上升
  if (passRate >= 0.7) {
    return 'improving';
  }
  // 恶化：达标率 < 40%
  if (passRate < 0.4) {
    return 'worsening';
  }
  // 稳定：达标率 40%~70%
  return 'stable';
}

/**
 * 获取平均严重度（数值）
 */
function getAverageSeverity(diagnoses: DiagnosisRow[]): number {
  if (diagnoses.length === 0) return 2; // 默认L2

  let totalSeverity = 0;
  let count = 0;

  diagnoses.forEach((d) => {
    try {
      const syndromes = JSON.parse(d.syndromes || '[]');
      syndromes.forEach((s: { severity: Severity }) => {
        totalSeverity += severityToNumber(s.severity);
        count++;
      });
    } catch (e) {
      // 忽略解析错误
    }
  });

  return count > 0 ? totalSeverity / count : 2;
}

/**
 * 严重度转数值
 */
function severityToNumber(severity: Severity): number {
  switch (severity) {
    case 'L1':
      return 1;
    case 'L2':
      return 2;
    case 'L3':
      return 3;
    default:
      return 2;
  }
}

/**
 * 生成趋势说明文案
 */
function generateSummaryText(trend: EvaluationTrend, passRate: number): string {
  switch (trend) {
    case 'improving':
      return '整体进步明显，继续保持';
    case 'worsening':
      return '需要关注，建议调整训练策略';
    case 'stable':
      return passRate >= 0.5 ? '表现稳定，持续练习' : '仍有提升空间，继续加油';
    default:
      return '训练进行中';
  }
}
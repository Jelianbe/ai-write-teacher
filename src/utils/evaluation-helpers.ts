/**
 * 评估相关共享工具函数
 * 从 EvaluationReportPanel / StudentProfilePanel / PhaseSummaryCard 抽取
 */
import type { EvaluationTrend } from '../types/display';

export function getTrendIcon(trend: EvaluationTrend): string {
  switch (trend) {
    case 'improving':
      return '📈';
    case 'stable':
      return '➡️';
    case 'worsening':
      return '📉';
  }
}

export function getTrendColor(trend: EvaluationTrend): string {
  switch (trend) {
    case 'improving':
      return '#10b981';
    case 'stable':
      return '#6b7280';
    case 'worsening':
      return '#ef4444';
  }
}

export function getTrendLabel(trend: EvaluationTrend): string {
  switch (trend) {
    case 'improving':
      return '改善';
    case 'stable':
      return '稳定';
    case 'worsening':
      return '恶化';
  }
}

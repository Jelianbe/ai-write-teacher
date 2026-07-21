/**
 * 评估相关共享工具函数
 * 从 EvaluationReportPanel / StudentProfilePanel / PhaseSummaryCard 抽取
 */
import { colors } from '@/config/theme';
import type { EvaluationTrend } from '../types/display';

const TREND_ICON: Record<EvaluationTrend, string> = {
  improving: 'trending-up',
  stable: 'arrow-forward',
  worsening: 'trending-down',
};

const TREND_COLOR: Record<EvaluationTrend, string> = {
  improving: colors.success,
  stable: colors.textTertiary,
  worsening: colors.danger,
};

const TREND_LABEL: Record<EvaluationTrend, string> = {
  improving: '改善',
  stable: '稳定',
  worsening: '恶化',
};

export function getTrendIcon(trend: EvaluationTrend): string {
  return TREND_ICON[trend];
}

export function getTrendColor(trend: EvaluationTrend): string {
  return TREND_COLOR[trend];
}

export function getTrendLabel(trend: EvaluationTrend): string {
  return TREND_LABEL[trend];
}

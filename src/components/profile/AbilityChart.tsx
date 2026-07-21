import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { AbilityScore } from '@/services/growth-service';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import { SkeletonChart } from '../shared/Skeleton';

interface AbilityChartProps {
  scores: AbilityScore[];
  loading?: boolean;
}

/** 能力图谱文案 */
const ABILITY_CHART_TEXT = {
  sectionTitle: '能力图谱',
  sectionDesc: '基于诊断与解决情况评估的六大写作能力',
  emptyIcon: 'bar-chart',
  emptyTitle: '暂无能力数据',
  emptyDesc: '完成几次诊断后，这里会展示你的写作能力画像',
  trendUp: 'arrow-up',
  trendDown: 'arrow-down',
  trendStable: 'arrow-forward',
} as const;

/** 能力图谱布局常量 */
const ABILITY_CHART_LAYOUT = {
  barTrackHeight: 8,
  loadingPaddingV: spacing.xl,
} as const;

/**
 * 根据分数获取颜色：低分警示、中分中性、高分正向
 */
function getScoreColor(score: number, colors: ThemeColors): string {
  if (score >= 80) return colors.success;
  if (score >= 60) return colors.brand;
  if (score >= 45) return colors.warning;
  return colors.danger;
}

function getTrendIcon(trend: AbilityScore['trend']): string {
  switch (trend) {
    case 'up':
      return ABILITY_CHART_TEXT.trendUp;
    case 'down':
      return ABILITY_CHART_TEXT.trendDown;
    default:
      return ABILITY_CHART_TEXT.trendStable;
  }
}

function getTrendColor(trend: AbilityScore['trend'], colors: ThemeColors): string {
  switch (trend) {
    case 'up':
      return colors.success;
    case 'down':
      return colors.danger;
    default:
      return colors.textTertiary;
  }
}

export function AbilityChart({ scores, loading = false }: AbilityChartProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  if (loading) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{ABILITY_CHART_TEXT.sectionTitle}</Text>
        <SkeletonChart height={220} />
      </View>
    );
  }

  if (scores.length === 0) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{ABILITY_CHART_TEXT.sectionTitle}</Text>
        <EmptyState
          icon={<Icon name={ABILITY_CHART_TEXT.emptyIcon} size={48} color={colors.textTertiary} />}
          title={ABILITY_CHART_TEXT.emptyTitle}
          description={ABILITY_CHART_TEXT.emptyDesc}
        />
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>{ABILITY_CHART_TEXT.sectionTitle}</Text>
        <Text style={styles.sectionDesc}>{ABILITY_CHART_TEXT.sectionDesc}</Text>
      </View>

      {scores.map((item) => {
        const scoreColor = getScoreColor(item.score, colors);
        return (
          <View key={item.dimension} style={styles.row}>
            <View style={styles.rowHeader}>
              <View style={styles.rowTitleWrap}>
                <Text style={styles.dimensionLabel}>{item.dimension}</Text>
                <Text style={styles.dimensionDesc}>{item.description}</Text>
              </View>
              <View style={styles.scoreWrap}>
                <Text style={[styles.scoreValue, { color: scoreColor }]}>{item.score}</Text>
                <Icon
                  name={getTrendIcon(item.trend)}
                  size={typography.lg.fontSize}
                  color={getTrendColor(item.trend, colors)}
                />
              </View>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.max(item.score, 2)}%`,
                    backgroundColor: scoreColor,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  section: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  header: {
    marginBottom: spacing.base,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  sectionDesc: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  row: {
    paddingVertical: spacing.base,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSolid,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm2,
  },
  rowTitleWrap: {
    flex: 1,
    paddingRight: spacing.base,
  },
  dimensionLabel: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  dimensionDesc: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    lineHeight: typography.sm.lineHeight,
  },
  scoreWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  scoreValue: {
    fontSize: typography.xxl2.fontSize,
    fontWeight: '700',
  },
  trendIcon: {
    fontSize: typography.lg.fontSize,
    fontWeight: '700',
  },
  barTrack: {
    height: ABILITY_CHART_LAYOUT.barTrackHeight,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  });
}

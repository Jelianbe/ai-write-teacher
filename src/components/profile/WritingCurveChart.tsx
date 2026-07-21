import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import type { WritingDataPoint } from '@/services/growth-service';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { EmptyState } from '../shared/EmptyState';
import { Icon } from '../shared/Icon';
import { SkeletonChart } from '../shared/Skeleton';

interface WritingCurveChartProps {
  points: WritingDataPoint[];
  loading?: boolean;
}

/** 写作曲线文案 */
const WRITING_CURVE_TEXT = {
  sectionTitle: '写作成长曲线',
  sectionDesc: '每日字数与诊断次数趋势',
  emptyIcon: 'trending-up',
  emptyTitle: '暂无写作记录',
  emptyDesc: '持续写作，这里会展示你的成长轨迹',
  todayLabel: '今天',
  legendWords: '字数',
  legendDiag: '诊断',
} as const;

/** 写作曲线布局常量 */
const WRITING_CURVE_LAYOUT = {
  chartHeight: 120,
  barMinHeight: 2,
  barMaxHeightRatio: 0.85,
  barWidth: 6,
  barGap: 2,
  axisLabelEvery: 2,
  loadingPaddingV: spacing.xl,
} as const;

function formatDayLabel(dateStr: string): string {
  // YYYY-MM-DD -> M/D
  const [, m, d] = dateStr.split('-');
  return `${parseInt(m, 10)}/${parseInt(d, 10)}`;
}

function formatWords(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return `${n}`;
}

export function WritingCurveChart({ points, loading = false }: WritingCurveChartProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  if (loading) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{WRITING_CURVE_TEXT.sectionTitle}</Text>
        <SkeletonChart height={200} />
      </View>
    );
  }

  if (points.length === 0) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{WRITING_CURVE_TEXT.sectionTitle}</Text>
        <EmptyState
          icon={<Icon name={WRITING_CURVE_TEXT.emptyIcon} size={48} color={colors.textTertiary} />}
          title={WRITING_CURVE_TEXT.emptyTitle}
          description={WRITING_CURVE_TEXT.emptyDesc}
        />
      </View>
    );
  }

  const maxWords = Math.max(...points.map((p) => p.wordCount), 1);
  const totalWords = points.reduce((sum, p) => sum + p.wordCount, 0);
  const totalDiag = points.reduce((sum, p) => sum + p.diagnosisCount, 0);
  const activeDays = points.filter((p) => p.wordCount > 0).length;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>{WRITING_CURVE_TEXT.sectionTitle}</Text>
        <Text style={styles.sectionDesc}>{WRITING_CURVE_TEXT.sectionDesc}</Text>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{formatWords(totalWords)}</Text>
          <Text style={styles.summaryLabel}>{WRITING_CURVE_TEXT.legendWords}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{totalDiag}</Text>
          <Text style={styles.summaryLabel}>{WRITING_CURVE_TEXT.legendDiag}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{activeDays}</Text>
          <Text style={styles.summaryLabel}>活跃天数</Text>
        </View>
      </View>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.brand }]} />
          <Text style={styles.legendText}>{WRITING_CURVE_TEXT.legendWords}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
          <Text style={styles.legendText}>{WRITING_CURVE_TEXT.legendDiag}</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chartScroll}>
        <View style={styles.chartArea}>
          {/* 字数柱状图 */}
          <View style={styles.barRow}>
            {points.map((p, idx) => {
              const heightRatio = p.wordCount / maxWords;
              const barHeight = Math.max(
                WRITING_CURVE_LAYOUT.barMinHeight,
                WRITING_CURVE_LAYOUT.chartHeight * heightRatio * WRITING_CURVE_LAYOUT.barMaxHeightRatio,
              );
              const isToday = idx === points.length - 1;
              return (
                <View key={`w-${p.date}`} style={styles.barCell}>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: barHeight,
                          backgroundColor: isToday ? colors.brandActive : colors.brand,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>

          {/* 诊断次数点 */}
          <View style={styles.diagRow}>
            {points.map((p) => {
              return (
                <View key={`d-${p.date}`} style={styles.barCell}>
                  {p.diagnosisCount > 0 ? (
                    <View style={styles.diagMarkerWrap}>
                      <View style={styles.diagDot} />
                      {p.diagnosisCount > 1 && (
                        <Text style={styles.diagCount}>{p.diagnosisCount}</Text>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {/* X 轴日期标签 */}
          <View style={styles.axisRow}>
            {points.map((p, idx) => (
              <View key={`x-${p.date}`} style={styles.barCell}>
                {idx % WRITING_CURVE_LAYOUT.axisLabelEvery === 0 ||
                idx === points.length - 1 ? (
                  <Text
                    style={[
                      styles.axisLabel,
                      idx === points.length - 1 && styles.axisLabelEmphasis,
                    ]}
                  >
                    {idx === points.length - 1
                      ? WRITING_CURVE_TEXT.todayLabel
                      : formatDayLabel(p.date)}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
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
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: spacing.base,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    marginBottom: spacing.base,
  },
  summaryItem: {
    alignItems: 'center',
    flex: 1,
  },
  summaryValue: {
    fontSize: typography.xl.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  summaryLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  summaryDivider: {
    width: 1,
    height: spacing.xl,
    backgroundColor: colors.divider,
  },
  legendRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginBottom: spacing.sm2,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  chartScroll: {
    paddingVertical: spacing.sm,
  },
  chartArea: {
    flexDirection: 'column',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: WRITING_CURVE_LAYOUT.chartHeight,
  },
  barCell: {
    width: WRITING_CURVE_LAYOUT.barWidth + WRITING_CURVE_LAYOUT.barGap,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barTrack: {
    width: WRITING_CURVE_LAYOUT.barWidth,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: WRITING_CURVE_LAYOUT.barWidth,
    borderRadius: 2,
  },
  diagRow: {
    flexDirection: 'row',
    height: spacing.xl,
    alignItems: 'center',
  },
  diagMarkerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  diagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.warning,
  },
  diagCount: {
    fontSize: typography.xs.fontSize,
    color: colors.warning,
    fontWeight: '600',
    marginTop: 1,
  },
  axisRow: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  axisLabel: {
    fontSize: typography.xs.fontSize,
    color: colors.textDisabled,
  },
  axisLabelEmphasis: {
    color: colors.brand,
    fontWeight: '600',
  },
  });
}

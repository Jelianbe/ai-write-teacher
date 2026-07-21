import { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import type { EvaluationData } from '@/types/display';
import { getTrendIcon, getTrendLabel } from '@/utils/evaluation-helpers';

interface EvaluationReportPanelProps {
  evaluation: EvaluationData;
  onDismiss?: () => void;
}

/** 评估面板布局常量 */
const PANEL = {
  headerPaddingHorizontal: 14,
  headerPaddingVertical: 12,
  animationDuration: 280,
  statFontSize: 20,
  statDividerHeight: 30,
} as const;

export function EvaluationReportPanel({
  evaluation,
  onDismiss,
}: EvaluationReportPanelProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [expanded, setExpanded] = useState(true);
  const expandAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(expandAnim, {
      toValue: expanded ? 1 : 0,
      duration: PANEL.animationDuration,
      useNativeDriver: true,
    }).start();
  }, [expanded, expandAnim]);

  const trendColor = (trend: string) => {
    switch (trend) {
      case 'improving':
        return colors.success;
      case 'worsening':
        return colors.danger;
      default:
        return colors.warning;
    }
  };

  const passRatePercent = Math.round(evaluation.passRate * 100);

  return (
    <View style={styles.card}>
      <TouchableOpacity accessibilityRole="button"
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
      >
        <View style={styles.headerLeft}>
          <Text style={styles.headerIcon}>{getTrendIcon(evaluation.trend)}</Text>
          <View style={styles.trendBadge}>
            <Text style={[styles.trendLabel, { color: trendColor(evaluation.trend) }]}>
              {getTrendLabel(evaluation.trend)}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.headerMeta}>
            达标率 {passRatePercent}%
          </Text>
          <Animated.Text
            style={[
              styles.expandIcon,
              {
                transform: [{
                  rotate: expandAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '180deg'],
                  }),
                }],
              },
            ]}
          >
            ▾
          </Animated.Text>
        </View>
      </TouchableOpacity>

      {expanded && (
        <Animated.View style={[styles.details, { opacity: expandAnim }]}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{evaluation.trainingCount}</Text>
              <Text style={styles.statLabel}>训练次数</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{passRatePercent}%</Text>
              <Text style={styles.statLabel}>达标率</Text>
            </View>
            {evaluation.severityDelta !== undefined && (
              <>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={[
                    styles.statValue,
                    evaluation.severityDelta < 0 && { color: colors.success },
                    evaluation.severityDelta > 0 && { color: colors.danger },
                  ]}>
                    {evaluation.severityDelta > 0 ? `+${evaluation.severityDelta}` : evaluation.severityDelta}
                  </Text>
                  <Text style={styles.statLabel}>严重度变化</Text>
                </View>
              </>
            )}
          </View>

          <Text style={styles.summaryText}>{evaluation.summaryText}</Text>

          {evaluation.syndromeDetails && evaluation.syndromeDetails.length > 0 && (
            <View style={styles.detailsSection}>
              <Text style={styles.detailsTitle}>症候明细</Text>
              {evaluation.syndromeDetails.map((detail) => (
                <View key={detail.syndromeId} style={styles.syndromeItem}>
                  <View style={styles.syndromeHeader}>
                    <Text style={styles.syndromeName}>{detail.syndromeName}</Text>
                    <Text style={[
                      styles.syndromeTrend,
                      { color: trendColor(detail.trend) }
                    ]}>
                      {getTrendLabel(detail.trend)}
                    </Text>
                  </View>
                  <Text style={styles.syndromeMeta}>
                    达标 {detail.passCount}/{detail.totalCount} · 严重度 {detail.currentSeverity}
                  </Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.footer}>
            <TouchableOpacity accessibilityRole="button"
              style={styles.dismissButton}
              onPress={onDismiss}
              activeOpacity={0.7}
            >
              <Text style={styles.dismissText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  card: {
    backgroundColor: colors.bgApp,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSolid,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PANEL.headerPaddingHorizontal,
    paddingVertical: PANEL.headerPaddingVertical,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerIcon: {
    fontSize: typography.xl.fontSize,
  },
  trendBadge: {
    backgroundColor: colors.bgTint,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  trendLabel: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm2,
  },
  headerMeta: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  expandIcon: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  details: {
    borderTopWidth: 1,
    borderTopColor: colors.bgSubtle,
    paddingHorizontal: PANEL.headerPaddingHorizontal,
    paddingVertical: PANEL.headerPaddingVertical,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.base,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: PANEL.statFontSize,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  statDivider: {
    width: 1,
    height: PANEL.statDividerHeight,
    backgroundColor: colors.borderSolid,
  },
  summaryText: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textSecondary,
    lineHeight: typography.headingXs.lineHeight,
    marginBottom: spacing.base,
  },
  detailsSection: {
    marginTop: spacing.md,
    gap: spacing.md,
  },
  detailsTitle: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  syndromeItem: {
    backgroundColor: colors.bgSoftest,
    padding: spacing.md2,
    borderRadius: radius.base,
    gap: spacing.sm,
  },
  syndromeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  syndromeName: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  syndromeTrend: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
  },
  syndromeMeta: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  footer: {
    marginTop: spacing.base,
    alignItems: 'center',
  },
  dismissButton: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  dismissText: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  });
}

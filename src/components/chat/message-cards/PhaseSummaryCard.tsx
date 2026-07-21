import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';
import { UI_LIMITS } from '@/config/shared-constants';
import type { EvaluationTrend, SyndromeEvaluationDetail } from '@/types/display';
import { getTrendLabel } from '@/utils/evaluation-helpers';
import { Icon } from '@/components/shared/Icon';

interface PhaseSummaryCardProps {
  result: 'passed' | 'partial' | 'failed';
  resolvedSyndromeCount: number;
  trainingCount: number;
  trend: EvaluationTrend;
  syndromeChanges?: SyndromeEvaluationDetail[];
  onContinueTraining: () => void;
  onViewProfile: () => void;
  onBackToChat: () => void;
}

export function PhaseSummaryCard({
  result,
  resolvedSyndromeCount,
  trainingCount,
  trend,
  syndromeChanges = [],
  onContinueTraining,
  onViewProfile,
  onBackToChat,
}: PhaseSummaryCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const resultStyles = useMemo<Record<'passed' | 'partial' | 'failed' | 'default', { icon: string; title: string; color: string; bgColor: string; encourage: string }>>(
    () => ({
      passed: {
        icon: '🎉',
        title: '训练达标',
        color: colors.success,
        bgColor: colors.resultBg.passed,
        encourage: '太棒了！你的努力得到了回报，继续保持！',
      },
      partial: {
        icon: '✨',
        title: '部分达标',
        color: colors.warning,
        bgColor: colors.resultBg.partial,
        encourage: '进步明显，还有一些细节可以优化。',
      },
      failed: {
        icon: '💪',
        title: '继续加油',
        color: colors.danger,
        bgColor: colors.resultBg.failed,
        encourage: '别灰心，调整策略后继续努力！',
      },
      default: {
        icon: '📊',
        title: '阶段总结',
        color: colors.info,
        bgColor: colors.resultBg.default,
        encourage: '总结经验，继续前行。',
      },
    }),
    [colors]
  );
  const config = resultStyles[result] || resultStyles.default;

  return (
    <View style={styles.card}>
      <View style={[styles.iconContainer, { backgroundColor: config.bgColor }]}>
        <Icon name={config.icon} size={CARD.iconFontSize} color={config.color} />
      </View>

      <Text style={styles.title}>{config.title}</Text>
      <Text style={styles.encourage}>{config.encourage}</Text>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: config.color }]}>
            {resolvedSyndromeCount}
          </Text>
          <Text style={styles.statLabel}>解决症候数</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: config.color }]}>
            {trainingCount}
          </Text>
          <Text style={styles.statLabel}>练习次数</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={[styles.statValue, { color: config.color }]}>
            {getTrendLabel(trend)}
          </Text>
          <Text style={styles.statLabel}>进步趋势</Text>
        </View>
      </View>

      {syndromeChanges.length > 0 && (
        <View style={styles.changesSection}>
          <Text style={styles.changesTitle}>症候变化</Text>
          <ScrollView style={styles.changesList}>
            {syndromeChanges.slice(0, UI_LIMITS.MAX_SYNDROME_CHANGES).map((change) => (
              <View key={change.syndromeId} style={styles.changeItem}>
                <Text style={styles.changeName}>{change.syndromeName}</Text>
                <Text style={[styles.changeTrend, { color: config.color }]}>
                  {getTrendLabel(change.trend)}
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.buttonContainer}>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.primaryButton, { backgroundColor: config.color }]}
          onPress={onContinueTraining}
          activeOpacity={0.8}
          hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}
        >
          <Text style={styles.primaryButtonText}>继续训练</Text>
        </TouchableOpacity>

        <View style={styles.secondaryButtonRow}>
          <TouchableOpacity accessibilityRole="button"
            style={styles.secondaryButton}
            onPress={onViewProfile}
            activeOpacity={0.8}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
          >
            <Text style={styles.secondaryButtonText}>查看学员画像</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={styles.secondaryButton}
            onPress={onBackToChat}
            activeOpacity={0.8}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
          >
            <Text style={styles.secondaryButtonText}>返回对话</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const CARD = {
  iconSize: 64,
  iconFontSize: 32,
  buttonTextSize: 15,
  buttonPaddingVertical: 14,
  secondaryButtonPaddingVertical: 12,
  /** 卡片内子元素间距 */
  gap: 14,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.bgApp,
      borderRadius: radius.xl2,
      padding: spacing.xl,
      marginHorizontal: spacing.lg,
      marginVertical: spacing.md,
      alignItems: 'center',
      gap: CARD.gap,
      borderWidth: 1,
      borderColor: colors.borderSolid,
      ...shadows.cardElevated,
    },
    iconContainer: {
      width: CARD.iconSize,
      height: CARD.iconSize,
      borderRadius: CARD.iconSize / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    icon: {
      fontSize: CARD.iconFontSize,
    },
    title: {
      fontSize: typography.xxl.fontSize,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    encourage: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      lineHeight: typography.base.lineHeight,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      width: '100%',
      backgroundColor: colors.bgSoftest,
      borderRadius: radius.xl,
      padding: spacing.base,
    },
    statItem: {
      flex: 1,
      alignItems: 'center',
    },
    statValue: {
      fontSize: typography.xxl.fontSize,
      fontWeight: '700',
    },
    statLabel: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      marginTop: spacing.xs,
    },
    statDivider: {
      width: 1,
      height: 30,
      backgroundColor: colors.borderSolid,
    },
    changesSection: {
      width: '100%',
      gap: spacing.md,
    },
    changesTitle: {
      fontSize: typography.md.fontSize,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    changesList: {
      maxHeight: 120,
    },
    changeItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.sm2,
      borderBottomWidth: 1,
      borderBottomColor: colors.bgTint,
    },
    changeName: {
      fontSize: typography.headingXs.fontSize,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    changeTrend: {
      fontSize: typography.md.fontSize,
      fontWeight: '600',
    },
    buttonContainer: {
      width: '100%',
      gap: spacing.base,
      marginTop: spacing.sm,
    },
    primaryButton: {
      width: '100%',
      borderRadius: radius.xl,
      paddingVertical: CARD.buttonPaddingVertical,
      alignItems: 'center',
    },
    primaryButtonText: {
      fontSize: CARD.buttonTextSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
    secondaryButtonRow: {
      flexDirection: 'row',
      gap: spacing.base,
    },
    secondaryButton: {
      flex: 1,
      backgroundColor: colors.bgApp,
      borderWidth: 1,
      borderColor: colors.borderSolid,
      borderRadius: radius.xl,
      paddingVertical: CARD.secondaryButtonPaddingVertical,
      alignItems: 'center',
    },
    secondaryButtonText: {
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.textTertiary,
    },
  });
}
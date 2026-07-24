import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface PracticeResultIndicatorProps {
  /** 训练结果 */
  result: 'passed' | 'partial' | 'failed' | null;

  /** 结果详情（可选，来自AI反馈） */
  details?: string;

  /** 关闭回调 */
  onDismiss?: () => void;

  /** 继续训练回调（未达标时） */
  onRetry?: () => void;
}

const RESULT_TEXT = {
  retry: '再试一次',
  dismiss: '关闭',
  activeOpacity: 0.7,
} as const;

export function PracticeResultIndicator({
  result,
  details,
  onDismiss,
  onRetry,
}: PracticeResultIndicatorProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const resultConfig = useMemo<Record<'passed' | 'partial' | 'failed', { icon: string; color: string; bg: string; text: string }>>(
    () => ({
      passed: {
        icon: 'checkmark',
        color: colors.success,
        bg: colors.resultBg.passed,
        text: '达标！你掌握了这个要点',
      },
      partial: {
        icon: '△',
        color: colors.warning,
        bg: colors.resultBg.partial,
        text: '部分达标，方向正确，细节需打磨',
      },
      failed: {
        icon: 'close',
        color: colors.danger,
        bg: colors.resultBg.failed,
        text: '未达标，建议重新理解要求',
      },
    }),
    [colors]
  );

  if (!result) return null;

  const config = resultConfig[result];

  return (
    <View style={[styles.container, { backgroundColor: config.bg }]}>
      <View style={styles.header}>
        {config.icon === 'checkmark' || config.icon === 'close' ? (
          <Icon name={config.icon} size={typography.xxl.fontSize} color={config.color} />
        ) : (
          <Text style={[styles.icon, { color: config.color }]}>
            {config.icon}
          </Text>
        )}
        <Text style={[styles.resultText, { color: config.color }]}>
          {config.text}
        </Text>
      </View>

      {details ? (
        <Text style={styles.details}>{details}</Text>
      ) : null}

      <View style={styles.actions}>
        {result === 'failed' && onRetry && (
          <TouchableOpacity accessibilityRole="button"
            style={[styles.button, styles.retryButton]}
            onPress={onRetry}
            activeOpacity={RESULT_TEXT.activeOpacity}
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
          >
            <Text style={styles.retryButtonText}>{RESULT_TEXT.retry}</Text>
          </TouchableOpacity>
        )}
        {onDismiss && (
          <TouchableOpacity accessibilityRole="button"
            style={styles.dismissButton}
            onPress={onDismiss}
            activeOpacity={RESULT_TEXT.activeOpacity}
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
          >
            <Text style={styles.dismissButtonText}>{RESULT_TEXT.dismiss}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

/** 练习结果指示器布局常量 */
const RESULT_LAYOUT = {
  padding: 14,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    borderRadius: radius.lg,
    padding: RESULT_LAYOUT.padding,
    marginTop: spacing.md2,
    gap: spacing.md2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  icon: {
    fontSize: typography.xxl.fontSize,
    fontWeight: '700',
  },
  resultText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    flex: 1,
  },
  details: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textSecondary,
    lineHeight: typography.headingXs.lineHeight,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md2,
    marginTop: spacing.sm,
  },
  button: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.base,
  },
  retryButton: {
    backgroundColor: colors.danger,
  },
  retryButtonText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
  dismissButton: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
  dismissButtonText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  });
}
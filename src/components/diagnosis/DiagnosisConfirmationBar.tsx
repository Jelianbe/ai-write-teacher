import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import type { Severity } from '@/types/db';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface DiagnosisConfirmationBarProps {
  /** 症候ID */
  syndromeId: string;

  /** 症候名称 */
  syndromeName: string;

  /** 严重度 */
  severity: Severity;

  /** 当前确认状态 */
  confirmationStatus: 'pending' | 'confirmed' | 'disputed' | 'partial';

  /** 确认回调 */
  onConfirm: (level: 'confirmed' | 'partial') => void;

  /** 质疑回调 */
  onDispute: () => void;

  /** 是否禁用（正在提交时） */
  disabled?: boolean;
}

/** 诊断确认栏文案常量 */
const CONFIRM_TEXT = {
  prompt: '这个诊断符合你的实际情况吗？',
  confirmed: { icon: 'checkmark', status: '已认同', hint: (name: string) => `可以开始针对「${name}」的练习` },
  partial: { icon: '△', status: '部分认同', hint: '建议继续沟通确认' },
  disputed: { icon: 'close', status: '已质疑', hint: '诊断已标记为不适用' },
  buttons: { confirm: '认同', partial: '部分认同', dispute: '不认同' },
  activeOpacity: 0.7,
  disabledOpacity: 0.6,
} as const;

/** 诊断确认栏布局常量 */
const CONFIRM_LAYOUT = {
  paddingV: spacing.md,
  paddingH: spacing.base,
  buttonPaddingV: spacing.md,
  buttonPaddingH: 14,
  minButtonWidth: 70,
  gap: spacing.md2,
} as const;

export function DiagnosisConfirmationBar({
  syndromeId: _syndromeId,
  syndromeName,
  severity: _severity,
  confirmationStatus,
  onConfirm,
  onDispute,
  disabled = false,
}: DiagnosisConfirmationBarProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  // 已有明确状态时显示结果
  if (confirmationStatus === 'confirmed') {
    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Icon name={CONFIRM_TEXT.confirmed.icon} size={typography.lg.fontSize} color={colors.success} />
          <Text style={styles.statusText}>{CONFIRM_TEXT.confirmed.status}</Text>
        </View>
        <Text style={styles.statusHint}>{CONFIRM_TEXT.confirmed.hint(syndromeName)}</Text>
      </View>
    );
  }

  if (confirmationStatus === 'partial') {
    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Text style={[styles.statusIcon, styles.partialIcon]}>{CONFIRM_TEXT.partial.icon}</Text>
          <Text style={[styles.statusText, styles.partialText]}>{CONFIRM_TEXT.partial.status}</Text>
        </View>
        <Text style={styles.statusHint}>{CONFIRM_TEXT.partial.hint}</Text>
      </View>
    );
  }

  if (confirmationStatus === 'disputed') {
    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Icon name={CONFIRM_TEXT.disputed.icon} size={typography.lg.fontSize} color={colors.danger} />
          <Text style={[styles.statusText, styles.disputedText]}>{CONFIRM_TEXT.disputed.status}</Text>
        </View>
        <Text style={styles.statusHint}>{CONFIRM_TEXT.disputed.hint}</Text>
      </View>
    );
  }

  // pending 状态显示操作按钮
  return (
    <View style={styles.container}>
      <Text style={styles.promptText}>{CONFIRM_TEXT.prompt}</Text>
      <View style={styles.buttonRow}>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.button, styles.confirmButton, disabled && styles.buttonDisabled]}
          onPress={() => onConfirm('confirmed')}
          disabled={disabled}
          activeOpacity={CONFIRM_TEXT.activeOpacity}
          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
        >
          {disabled ? (
            <ActivityIndicator size="small" color={colors.textOnBrand} />
          ) : (
            <Text style={styles.buttonText}>{CONFIRM_TEXT.buttons.confirm}</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.button, styles.partialButton, disabled && styles.buttonDisabled]}
          onPress={() => onConfirm('partial')}
          disabled={disabled}
          activeOpacity={CONFIRM_TEXT.activeOpacity}
          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
        >
          <Text style={[styles.buttonText, styles.partialButtonText]}>{CONFIRM_TEXT.buttons.partial}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button"
          style={[styles.button, styles.disputeButton, disabled && styles.buttonDisabled]}
          onPress={onDispute}
          disabled={disabled}
          activeOpacity={CONFIRM_TEXT.activeOpacity}
          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
        >
          <Text style={[styles.buttonText, styles.disputeButtonText]}>{CONFIRM_TEXT.buttons.dispute}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.xl,
    padding: CONFIRM_LAYOUT.paddingH,
    gap: CONFIRM_LAYOUT.gap,
    marginTop: spacing.md,
  },
  promptText: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
  },
  button: {
    paddingHorizontal: CONFIRM_LAYOUT.buttonPaddingH,
    paddingVertical: CONFIRM_LAYOUT.buttonPaddingV,
    borderRadius: radius.base,
    minWidth: CONFIRM_LAYOUT.minButtonWidth,
    alignItems: 'center',
  },
  confirmButton: {
    backgroundColor: colors.success,
  },
  partialButton: {
    backgroundColor: colors.bgApp,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  disputeButton: {
    backgroundColor: colors.bgApp,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  buttonDisabled: {
    opacity: CONFIRM_TEXT.disabledOpacity,
  },
  buttonText: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
  partialButtonText: {
    color: colors.warning,
  },
  disputeButtonText: {
    color: colors.danger,
  },
  statusContainer: {
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.xl,
    padding: CONFIRM_LAYOUT.paddingH,
    marginTop: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm2,
  },
  statusIcon: {
    fontSize: typography.lg.fontSize,
    color: colors.success,
    fontWeight: '700',
  },
  partialIcon: {
    color: colors.warning,
  },
  disputedIcon: {
    color: colors.danger,
  },
  statusText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.success,
  },
  partialText: {
    color: colors.warning,
  },
  disputedText: {
    color: colors.danger,
  },
  statusHint: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  });
}
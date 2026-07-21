import { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import { radius, spacing, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';
import type { Severity } from '@/types/db';

interface PartialAgreementCardProps {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  onSubmit: (feedback: string, quickOption?: string) => void;
  onSkip: () => void;
  /** 快速选项列表，不传则使用默认选项 */
  quickOptions?: ReadonlyArray<{ label: string; value: string }>;
}

/** 部分认同快速选项（导出供外部引用/配置） */
export const DEFAULT_QUICK_OPTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: '症状描述不准', value: 'symptom_inaccurate' },
  { label: '缺少某个问题', value: 'missing_problem' },
  { label: '严重度不对', value: 'severity_wrong' },
];

export function PartialAgreementCard({
  syndromeName,
  severity,
  onSubmit,
  onSkip,
  quickOptions = DEFAULT_QUICK_OPTIONS,
}: PartialAgreementCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [feedback, setFeedback] = useState('');

  const handleQuickOption = (option: string) => {
    onSubmit(option, option);
  };

  const handleSubmit = () => {
    if (feedback.trim()) {
      onSubmit(feedback.trim());
    }
  };

  return (
    <View style={[styles.card, { borderLeftColor: colors.severity[severity], borderLeftWidth: 4 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>请补充不符合的地方</Text>
        <View style={[styles.severityTag, { backgroundColor: colors.severityBg[severity] }]}>
          <Text style={[styles.severityTagText, { color: colors.severity[severity] }]}>
            {severity}
          </Text>
        </View>
      </View>

      <Text style={styles.syndromeName}>
        {syndromeName}
      </Text>

      <Text style={styles.message}>
        告诉我哪些描述不准确，我会调整诊断结果。
      </Text>

      <TextInput
        accessibilityLabel="反馈输入框"
        accessibilityHint="输入你对诊断结果的反馈意见"
        style={styles.input}
        value={feedback}
        onChangeText={setFeedback}
        placeholder="例如：我觉得问题不严重"
        placeholderTextColor={colors.textDisabled}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
      />

      <View style={styles.quickOptions}>
        <Text style={styles.quickOptionsTitle}>快速选项：</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickOptionsList}
        >
          {quickOptions.map((option) => (
            <TouchableOpacity accessibilityRole="button"
              key={option.value}
              style={styles.quickOptionButton}
              onPress={() => handleQuickOption(option.value)}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            >
              <Text style={styles.quickOptionText}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.buttonRow}>
        <TouchableOpacity accessibilityRole="button"
          style={styles.skipButton}
          onPress={onSkip}
          activeOpacity={0.8}
        >
          <Text style={styles.skipButtonText}>跳过此症候</Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          style={[
            styles.submitButton,
            !feedback.trim() && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          activeOpacity={0.8}
          disabled={!feedback.trim()}
        >
          <Text style={styles.submitButtonText}>提交反馈</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.bgApp,
      borderRadius: radius.xl2,
      padding: spacing.lg2,
      marginHorizontal: spacing.lg,
      marginVertical: spacing.md,
      gap: spacing.lg,
      borderWidth: 1,
      borderColor: colors.divider,
      ...shadows.cardElevated,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    severityTag: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
    },
    severityTagText: {
      fontSize: typography.sm.fontSize,
      fontWeight: '600',
    },
    syndromeName: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.brand,
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.base,
      alignSelf: 'flex-start',
    },
    message: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      lineHeight: 20,
    },
    input: {
      backgroundColor: colors.bgSubtle,
      borderWidth: 1,
      borderColor: colors.divider,
      borderRadius: radius.xl,
      padding: spacing.base,
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      minHeight: 80,
    },
    quickOptions: {
      gap: spacing.md,
    },
    quickOptionsTitle: {
      fontSize: typography.sm.fontSize,
      fontWeight: '600',
      color: colors.textTertiary,
    },
    quickOptionsList: {
      gap: spacing.md,
      flexDirection: 'row',
    },
    quickOptionButton: {
      backgroundColor: colors.bgSubtle,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.base,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    quickOptionText: {
      fontSize: typography.md.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.base,
      marginTop: spacing.sm,
    },
    skipButton: {
      flex: 1,
      backgroundColor: colors.bgApp,
      borderWidth: 1,
      borderColor: colors.bgMuted,
      borderRadius: radius.xl,
      paddingVertical: spacing.lg,
      alignItems: 'center',
    },
    skipButtonText: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textTertiary,
    },
    submitButton: {
      flex: 1,
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
      paddingVertical: spacing.lg,
      alignItems: 'center',
    },
    submitButtonDisabled: {
      backgroundColor: colors.bgMuted,
    },
    submitButtonText: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
  });
}
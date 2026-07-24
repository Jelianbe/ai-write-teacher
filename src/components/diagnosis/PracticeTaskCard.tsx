import { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { SyndromeTag } from './SyndromeTag';
import { PracticeResultIndicator } from './PracticeResultIndicator';
import { Icon } from '@/components/shared/Icon';
import type { PracticeTask } from '@/store/practice-store';

interface PracticeTaskCardProps {
  task: PracticeTask;
  onSubmit: (content: string) => void;
  onSkip: () => void;
  submitting?: boolean;
  /** P0-2: 训练结果 */
  trainingResult?: 'passed' | 'partial' | 'failed' | null;
  /** P0-2: 结果详情 */
  resultDetails?: string;
  /** P0-2: 关闭结果回调 */
  onDismissResult?: () => void;
  /** P0-2: 重试回调 */
  onRetry?: () => void;
}

export function PracticeTaskCard({
  task,
  onSubmit,
  onSkip,
  submitting = false,
  trainingResult,
  resultDetails,
  onDismissResult,
  onRetry,
}: PracticeTaskCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [answer, setAnswer] = useState('');

  const handleSubmit = () => {
    const trimmed = answer.trim();
    if (!trimmed || submitting) return;
    onSubmit(trimmed);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Icon name="pencil" size={typography.lg.fontSize} color={colors.textPrimary} />
        <Text style={styles.headerTitle}>练习任务</Text>
      </View>

      <View style={styles.syndromeRow}>
        <SyndromeTag name={task.syndromeName} severity={task.severity} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>任务描述</Text>
        <Text style={styles.taskDescription}>{task.taskDescription}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>练习目标</Text>
        <View style={styles.goalBox}>
          <Icon name="ribbon" size={typography.headingXs.fontSize} color={colors.goalText} />
          <Text style={styles.goalText}> {task.taskGoal}</Text>
        </View>
      </View>

      <View style={styles.inputSection}>
        <Text style={styles.inputLabel}>你的作答</Text>
        <TextInput
          accessibilityLabel="练习答案输入框"
          accessibilityHint="在此输入你的练习作答"
          style={styles.textArea}
          value={answer}
          onChangeText={setAnswer}
          placeholder="在这里写下你的练习答案..."
          placeholderTextColor={colors.textDisabled}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          editable={!submitting}
        />
      </View>

      {/* P0-2: 训练结果指示器 */}
      {trainingResult && (
        <PracticeResultIndicator
          result={trainingResult}
          details={resultDetails}
          onDismiss={onDismissResult}
          onRetry={onRetry}
        />
      )}

      <View style={styles.actions}>
        <TouchableOpacity accessibilityRole="button"
          style={styles.skipButton}
          onPress={onSkip}
          disabled={submitting}
          activeOpacity={0.7}
          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
        >
          <Text style={styles.skipButtonText}>跳过</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button"
          style={[
            styles.submitButton,
            (!answer.trim() || submitting) && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!answer.trim() || submitting}
          activeOpacity={0.7}
          hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
        >
          <Text style={styles.submitButtonText}>
            提交作答
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const CARD = {
  padding: 14,
  textAreaMinHeight: 80,
  textAreaMaxHeight: 150,
  actionButtonPaddingVertical: 9,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  card: {
    backgroundColor: colors.bgApp,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSolid,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    padding: CARD.padding,
    gap: spacing.base,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm2,
  },
  headerIcon: {
    fontSize: typography.lg.fontSize,
  },
  headerTitle: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  syndromeRow: {
    flexDirection: 'row',
  },
  section: {
    gap: spacing.sm,
  },
  sectionLabel: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  taskDescription: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    lineHeight: typography.base.lineHeight,
  },
  goalBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.goalBg,
    borderRadius: radius.base,
    padding: spacing.md2,
    paddingHorizontal: spacing.base,
  },
  goalText: {
    fontSize: typography.headingXs.fontSize,
    color: colors.goalText,
    lineHeight: typography.headingXs.lineHeight,
  },
  inputSection: {
    gap: spacing.sm2,
  },
  inputLabel: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  textArea: {
    minHeight: CARD.textAreaMinHeight,
    maxHeight: CARD.textAreaMaxHeight,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md2,
    fontSize: typography.base.fontSize,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.base,
    borderWidth: 1,
    borderColor: colors.borderSolid,
    color: colors.textPrimary,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md2,
    marginTop: spacing.sm,
  },
  skipButton: {
    paddingHorizontal: spacing.lg,
    paddingVertical: CARD.actionButtonPaddingVertical,
    backgroundColor: colors.bgTint,
    borderRadius: radius.base,
  },
  skipButtonText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  submitButton: {
    paddingHorizontal: spacing.lg2,
    paddingVertical: CARD.actionButtonPaddingVertical,
    backgroundColor: colors.brand,
    borderRadius: radius.base,
  },
  submitButtonDisabled: {
    backgroundColor: colors.brandDisabled,
  },
  submitButtonText: {
    fontSize: typography.base.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  });
}
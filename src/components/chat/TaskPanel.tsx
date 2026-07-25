import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import type { Severity, TeacherSuggestion } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface ActiveProblemView {
  syndrome_id: string;
  syndrome_name: string;
  severity: Severity;
}

interface TaskPanelProps {
  problems: ActiveProblemView[];
  onMarkComplete?: (problemId: string) => void;
  // 教学建议（批 6b）：由 chat.tsx 注入，用户可手动跳过
  teacherSuggestions?: TeacherSuggestion[];
  // R12：onSkipSuggestion 设为可选 prop 是为未来扩展（其他调用方可能不需要跳过功能），
  // 但当前唯一调用方 chat.tsx 始终传入 skipTeacherSuggestion（从 useTeacherSuggestionStore 解构）。
  onSkipSuggestion?: (suggestionId: string) => void;
}

const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '建议',
  L2: '注意',
  L3: '严重',
};

// 难度中文标签
const DIFFICULTY_LABELS: Record<TeacherSuggestion['difficulty'], string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

// 任务类型中文标签
const TASK_TYPE_LABELS: Record<TeacherSuggestion['task_type'], string> = {
  rewrite: '重写',
  analyze: '分析',
  compare: '对比',
  generate: '生成',
};

const TASK_TEXT = {
  headerTitle: '练习任务',
  problems: (n: number) => `${n} 个问题`,
  complete: '完成',
  suggestionHeader: (n: number) => `📚 教学建议（${n}）`,
  skip: '跳过',
  empty: {
    icon: '✅',
    title: '暂无活跃问题',
    desc: '完成诊断后会显示需要解决的问题',
  },
} as const;

const TASK_LAYOUT = {
  severityDotSize: 8,
  accentBorderWidth: 3,
  accentBorderRadius: radius.xs,
} as const;

// 难度对应颜色（绿/黄/红）
function getDifficultyColors(colors: ThemeColors, difficulty: TeacherSuggestion['difficulty']) {
  switch (difficulty) {
    case 'easy':
      return { bg: colors.successSoft, text: colors.success };
    case 'medium':
      return { bg: colors.warningSoft, text: colors.warning };
    case 'hard':
      return { bg: colors.dangerBg, text: colors.dangerText };
  }
}

export function TaskPanel({
  problems,
  onMarkComplete,
  teacherSuggestions,
  onSkipSuggestion,
}: TaskPanelProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const suggestions = teacherSuggestions ?? [];
  const hasSuggestions = suggestions.length > 0;

  // problems 与 suggestions 都为空时才显示空状态
  if (problems.length === 0 && !hasSuggestions) {
    return (
      <EmptyState
        icon={TASK_TEXT.empty.icon}
        title={TASK_TEXT.empty.title}
        description={TASK_TEXT.empty.desc}
      />
    );
  }

  return (
    <ScrollView style={styles.container}>
      {problems.length > 0 && (
        <View style={styles.section}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>{TASK_TEXT.headerTitle}</Text>
            <Text style={styles.headerCount}>{TASK_TEXT.problems(problems.length)}</Text>
          </View>
          <View style={styles.divider} />
          {problems.map((problem) => (
            <View key={problem.syndrome_id} style={styles.taskItem}>
              <View style={[styles.severityBorder, { borderLeftColor: colors.severity[problem.severity] }]}>
                <View style={[styles.severityDot, { backgroundColor: colors.severity[problem.severity] }]} />
                <View style={styles.taskContent}>
                  <Text style={styles.taskName}>{problem.syndrome_name}</Text>
                  <Text style={[styles.taskSeverity, { color: colors.severity[problem.severity] }]}>
                    {SEVERITY_LABELS[problem.severity]}
                  </Text>
                </View>
              </View>
              {onMarkComplete && (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.completeButton}
                  onPress={() => onMarkComplete(problem.syndrome_id)}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                >
                  <Text style={styles.completeButtonText}>{TASK_TEXT.complete}</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      )}

      {hasSuggestions && (
        <View style={styles.section}>
          {/* 仅当上方有 problems 列表时才需要分隔线 */}
          {problems.length > 0 && <View style={styles.sectionDivider} />}
          <View style={styles.suggestionHeader}>
            <Text style={styles.suggestionHeaderTitle}>
              {TASK_TEXT.suggestionHeader(suggestions.length)}
            </Text>
          </View>
          {suggestions.map((suggestion) => {
            const diffColors = getDifficultyColors(colors, suggestion.difficulty);
            return (
              <View key={suggestion.id} style={styles.suggestionItem}>
                <Text style={styles.suggestionDesc}>{suggestion.task_description}</Text>
                <View style={styles.suggestionMetaRow}>
                  <View style={[styles.tag, { backgroundColor: diffColors.bg }]}>
                    <Text style={[styles.tagText, { color: diffColors.text }]}>
                      {DIFFICULTY_LABELS[suggestion.difficulty]}
                    </Text>
                  </View>
                  <View style={[styles.tag, { backgroundColor: colors.bgSubtle }]}>
                    <Text style={[styles.tagText, { color: colors.textSecondary }]}>
                      {TASK_TYPE_LABELS[suggestion.task_type]}
                    </Text>
                  </View>
                  {onSkipSuggestion && (
                    <TouchableOpacity accessibilityRole="button"
                      style={styles.skipButton}
                      onPress={() => onSkipSuggestion(suggestion.id)}
                      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                    >
                      <Text style={styles.skipButtonText}>{TASK_TEXT.skip}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgApp,
    },
    section: {
      // 每个分区独立容器，便于条件渲染
    },
    header: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.lg,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: typography.headingSm.fontSize,
      fontWeight: typography.headingSm.fontWeight,
      color: colors.textPrimary,
    },
    headerCount: {
      fontSize: typography.md.fontSize,
      color: colors.textTertiary,
      backgroundColor: colors.bgSubtle,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.xl,
    },
    divider: {
      height: 1,
      backgroundColor: colors.divider,
    },
    // problems 与 suggestions 之间的分隔线（更明显的视觉断点）
    sectionDivider: {
      height: 1,
      backgroundColor: colors.divider,
      marginVertical: spacing.sm,
    },
    emptyContainer: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xl,
      alignItems: 'center',
    },
    emptyText: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      marginBottom: spacing.sm,
    },
    emptyHint: {
      fontSize: typography.md.fontSize,
      color: colors.textDisabled,
    },
    taskItem: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.base,
      borderBottomWidth: 1,
      borderBottomColor: colors.bgSubtle,
    },
    severityBorder: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md2,
      borderLeftWidth: TASK_LAYOUT.accentBorderWidth,
      paddingLeft: spacing.md2,
      borderRadius: TASK_LAYOUT.accentBorderRadius,
    },
    severityDot: {
      width: TASK_LAYOUT.severityDotSize,
      height: TASK_LAYOUT.severityDotSize,
      borderRadius: TASK_LAYOUT.severityDotSize / 2,
      flexShrink: 0,
    },
    taskContent: {
      flex: 1,
      minWidth: 0,
    },
    taskName: {
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      fontWeight: '500',
      marginBottom: spacing.xs,
    },
    taskSeverity: {
      fontSize: typography.sm.fontSize,
      fontWeight: '500',
    },
    completeButton: {
      backgroundColor: colors.brand,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      flexShrink: 0,
      marginLeft: spacing.md,
    },
    completeButtonText: {
      fontSize: typography.md.fontSize,
      color: colors.textOnBrand,
      fontWeight: '500',
    },
    // ── 教学建议 ──
    suggestionHeader: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      paddingBottom: spacing.md2,
    },
    suggestionHeaderTitle: {
      fontSize: typography.headingXs.fontSize,
      fontWeight: typography.headingXs.fontWeight,
      color: colors.textPrimary,
    },
    suggestionItem: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.base,
      borderBottomWidth: 1,
      borderBottomColor: colors.bgSubtle,
    },
    suggestionDesc: {
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      marginBottom: spacing.md2,
      lineHeight: typography.base.lineHeight,
    },
    suggestionMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm2,
      flexWrap: 'wrap',
    },
    tag: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
    },
    tagText: {
      fontSize: typography.sm.fontSize,
      fontWeight: '500',
    },
    skipButton: {
      backgroundColor: colors.bgSubtle,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      flexShrink: 0,
      marginLeft: 'auto',
    },
    skipButtonText: {
      fontSize: typography.md.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
  });
}

import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import type { Severity } from '@/types/db';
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
}

const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '建议',
  L2: '注意',
  L3: '严重',
};

const TASK_TEXT = {
  headerTitle: '练习任务',
  problems: (n: number) => `${n} 个问题`,
  complete: '完成',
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

export function TaskPanel({ problems, onMarkComplete }: TaskPanelProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  if (problems.length === 0) {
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
    </ScrollView>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgApp,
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
  });
}
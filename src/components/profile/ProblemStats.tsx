import { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import type { ProblemStat } from '@/services/progress-service';
import type { Severity } from '@/types/db';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '轻微',
  L2: '中等',
  L3: '严重',
};

interface ProblemStatsProps {
  problems: ProblemStat[];
}

const formatDate = (timestamp: number): string => {
  return new Date(timestamp * 1000).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export function ProblemStats({ problems }: ProblemStatsProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const severityColors = useMemo<Record<Severity, string>>(
    () => ({
      L1: colors.success,
      L2: colors.warning,
      L3: colors.danger,
    }),
    [colors]
  );
  const [severityFilter, setSeverityFilter] = useState<string>('全部');

  const filteredProblems = problems.filter((p) => {
    if (severityFilter === '全部') return true;
    if (severityFilter === 'L3严重') return p.severity === 'L3';
    if (severityFilter === 'L2注意') return p.severity === 'L2';
    if (severityFilter === 'L1建议') return p.severity === 'L1';
    return true;
  });

  const resolvedCount = problems.filter((p) => p.status === 'resolved').length;
  const activeCount = problems.filter((p) => p.status === 'active').length;

  return (
    <>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>问题统计</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterRow}
          contentContainerStyle={styles.filterContent}
        >
          {['全部', 'L3严重', 'L2注意', 'L1建议'].map((label) => (
            <TouchableOpacity accessibilityRole="button"
              key={label}
              style={[styles.filterChip, severityFilter === label && styles.filterChipActive]}
              onPress={() => setSeverityFilter(label)}
              activeOpacity={0.7}
            >
              <Text style={[styles.filterChipText, severityFilter === label && styles.filterChipTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {filteredProblems.map((problem, index) => (
          <View key={problem.syndromeId} style={index === filteredProblems.length - 1 ? styles.problemItemLast : styles.problemItem}>
            <View style={[styles.problemStatus, { backgroundColor: problem.status === 'resolved' ? colors.resultBg.passed : colors.resultBg.failed }]}>
              <Text style={problem.status === 'resolved' ? styles.statusResolved : styles.statusActive}>
                {problem.status === 'resolved' ? '已解决' : '待改进'}
              </Text>
            </View>
            <View style={styles.problemContent}>
              <Text style={styles.problemName}>{problem.syndromeName}</Text>
              <Text style={[styles.problemSeverity, { color: severityColors[problem.severity] }]}>
                {SEVERITY_LABELS[problem.severity]}
              </Text>
            </View>
            <View style={styles.problemDate}>
              <Text style={styles.dateText}>{formatDate(problem.firstDetectedAt)}</Text>
              {problem.resolvedAt && (
                <Text style={styles.dateText}>→ {formatDate(problem.resolvedAt)}</Text>
              )}
            </View>
          </View>
        ))}
      </View>

      <View style={styles.summaryFooter}>
        <Text style={styles.summaryFooterText}>
          共 {problems.length} 条诊断 · {resolvedCount} 已处理 · {activeCount} 待处理
        </Text>
      </View>
    </>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  section: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.bodyBase.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.base,
  },
  filterRow: {
    marginBottom: spacing.base,
  },
  filterContent: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.bgTint,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.bgSubtle,
    borderColor: colors.brand,
  },
  filterChipText: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: colors.brand,
  },
  problemItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingVertical: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSolid,
  },
  problemItemLast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
    paddingVertical: spacing.base,
  },
  problemStatus: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  statusResolved: {
    fontSize: typography.md.fontSize,
    color: colors.success,
    fontWeight: '500',
  },
  statusActive: {
    fontSize: typography.md.fontSize,
    color: colors.danger,
    fontWeight: '500',
  },
  problemContent: {
    flex: 1,
  },
  problemName: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    fontWeight: '500',
    marginBottom: spacing.xs,
  },
  problemSeverity: {
    fontSize: typography.sm.fontSize,
    fontWeight: '500',
  },
  problemDate: {
    alignItems: 'flex-end',
  },
  dateText: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
  },
  summaryFooter: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryFooterText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  });
}

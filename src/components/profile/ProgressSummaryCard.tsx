import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { ProgressSummary } from '@/services/progress-service';
import type { TeachingPhase } from '@/types/db';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

const PHASE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

interface ProgressSummaryCardProps {
  summary: ProgressSummary;
}

export function ProgressSummaryCard({ summary }: ProgressSummaryCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={styles.summaryCard}>
      <View style={styles.summaryRow}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{PHASE_LABELS[summary.currentPhase]}</Text>
          <Text style={styles.summaryLabel}>当前阶段</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{summary.totalDiagnoses}</Text>
          <Text style={styles.summaryLabel}>诊断次数</Text>
        </View>
      </View>
      <View style={styles.summaryRowNoMargin}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{summary.totalProblems}</Text>
          <Text style={styles.summaryLabel}>总问题数</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{summary.resolvedProblems}</Text>
          <Text style={styles.summaryLabel}>已解决</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{summary.activeProblems}</Text>
          <Text style={styles.summaryLabel}>待改进</Text>
        </View>
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  summaryCard: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: spacing.md,
  },
  summaryRowNoMargin: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  summaryLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  });
}

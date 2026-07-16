import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { ProgressSummary } from '@/services/progress-service';
import type { TeachingPhase } from '@/types/db';
import { colors, spacing, radius, typography, shadows } from '@/config/theme';

interface ProgressCardProps {
  summary: ProgressSummary;
  onPress: () => void;
}

const PHASE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

export function ProgressCard({ summary, onPress }: ProgressCardProps) {
  const progress = summary.totalProblems > 0
    ? (summary.resolvedProblems / summary.totalProblems) * 100
    : 0;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <Text style={styles.title}>学习进度</Text>
        <View style={[styles.phaseBadge, { backgroundColor: colors.brandSoft }]}>
          <Text style={[styles.phaseText, { color: colors.phase[summary.currentPhase] }]}>
            {PHASE_LABELS[summary.currentPhase]}
          </Text>
        </View>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressInfo}>
          <Text style={styles.progressValue}>{Math.round(progress)}%</Text>
          <Text style={styles.progressLabel}>完成度</Text>
        </View>
        <View style={styles.progressBarContainer}>
          <View
            style={[styles.progressBar, { width: `${progress}%`, backgroundColor: colors.phase[summary.currentPhase] }]}
          />
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{summary.totalProblems}</Text>
          <Text style={styles.statLabel}>总问题</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{summary.resolvedProblems}</Text>
          <Text style={styles.statLabel}>已解决</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{summary.activeProblems}</Text>
          <Text style={styles.statLabel}>待改进</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.diagnosisCount}>诊断 {summary.totalDiagnoses} 次</Text>
        <Text style={styles.arrow}>→</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadows.card,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
  },
  phaseBadge: {
    paddingHorizontal: spacing.md2,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  phaseText: {
    fontSize: typography.md.fontSize,
    fontWeight: '500',
  },
  progressSection: {
    marginBottom: spacing.lg,
  },
  progressInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm2,
    marginBottom: spacing.md,
  },
  progressValue: {
    fontSize: spacing.xxl - spacing.md,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  progressLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  progressBarContainer: {
    height: spacing.md,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: radius.sm,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: spacing.base,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    marginBottom: spacing.base,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  statLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  statDivider: {
    width: 1,
    height: spacing.xxxl - spacing.md,
    backgroundColor: colors.divider,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diagnosisCount: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  arrow: {
    fontSize: typography.lg.fontSize,
    color: colors.brand,
    fontWeight: '600',
  },
});
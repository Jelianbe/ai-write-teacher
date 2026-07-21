import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { ProgressSummary } from '@/services/progress-service';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import { PHASE_LABELS } from '@/config/phase-constants';

interface ProgressCardProps {
  summary: ProgressSummary;
  onPress: () => void;
}

/** 进度卡片文案 */
const PROGRESS_LABELS = {
  title: '学习进度',
  progress: '完成度',
  totalProblems: '总问题',
  resolved: '已解决',
  active: '待改进',
} as const;

function formatDiagnosisCount(n: number): string {
  return `诊断 ${n} 次`;
}

export function ProgressCard({ summary, onPress }: ProgressCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const progress = summary.totalProblems > 0
    ? (summary.resolvedProblems / summary.totalProblems) * 100
    : 0;

  return (
    <TouchableOpacity accessibilityRole="button" style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <Text style={styles.title}>{PROGRESS_LABELS.title}</Text>
        <View style={[styles.phaseBadge, { backgroundColor: colors.brandSoft }]}>
          <Text style={[styles.phaseText, { color: colors.phase[summary.currentPhase] }]}>
            {PHASE_LABELS[summary.currentPhase]}
          </Text>
        </View>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressInfo}>
          <Text style={styles.progressValue}>{Math.round(progress)}%</Text>
          <Text style={styles.progressLabel}>{PROGRESS_LABELS.progress}</Text>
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
          <Text style={styles.statLabel}>{PROGRESS_LABELS.totalProblems}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{summary.resolvedProblems}</Text>
          <Text style={styles.statLabel}>{PROGRESS_LABELS.resolved}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{summary.activeProblems}</Text>
          <Text style={styles.statLabel}>{PROGRESS_LABELS.active}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.diagnosisCount}>{formatDiagnosisCount(summary.totalDiagnoses)}</Text>
        <Icon name="arrow-forward" size={typography.lg.fontSize} color={colors.brand} />
      </View>
    </TouchableOpacity>
  );
}

/** 进度卡片布局常量 */
const CARD = {
  /** 32 - 8 = 24 (spacing.xxl - spacing.md) */
  progressValueFontSize: 24,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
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
    fontSize: CARD.progressValueFontSize,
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
}

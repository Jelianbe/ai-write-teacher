import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { ProgressSummary } from '../services/progress-service';
import type { TeachingPhase } from '../types/db';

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

const PHASE_COLORS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '#3b82f6',
  P1_WORLD: '#f59e0b',
  P2_PRACTICE_LOOP: '#22c55e',
  P3_TRAINING: '#8b5cf6',
  P4_REVIEW: '#ec4899',
};

export function ProgressCard({ summary, onPress }: ProgressCardProps) {
  const progress = summary.totalProblems > 0
    ? (summary.resolvedProblems / summary.totalProblems) * 100
    : 0;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <Text style={styles.title}>学习进度</Text>
        <View style={[styles.phaseBadge, { backgroundColor: `${PHASE_COLORS[summary.currentPhase]}15` }]}>
          <Text style={[styles.phaseText, { color: PHASE_COLORS[summary.currentPhase] }]}>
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
            style={[styles.progressBar, { width: `${progress}%`, backgroundColor: PHASE_COLORS[summary.currentPhase] }]}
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
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
  },
  phaseBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  phaseText: {
    fontSize: 12,
    fontWeight: '500',
  },
  progressSection: {
    marginBottom: 16,
  },
  progressInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginBottom: 8,
  },
  progressValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1f2937',
  },
  progressLabel: {
    fontSize: 13,
    color: '#6b7280',
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: '#f3f4f6',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
    transitionProperty: 'width',
    transitionDuration: '300ms',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    marginBottom: 12,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 12,
    color: '#6b7280',
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#e5e7eb',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  diagnosisCount: {
    fontSize: 13,
    color: '#9ca3af',
  },
  arrow: {
    fontSize: 16,
    color: '#6366f1',
    fontWeight: '600',
  },
});
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import type { Severity } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';

interface ActiveProblemView {
  syndrome_id: string;
  syndrome_name: string;
  severity: Severity;
}

interface TaskPanelProps {
  problems: ActiveProblemView[];
  onMarkComplete?: (problemId: string) => void;
}

const SEVERITY_COLORS: Record<Severity, string> = {
  L1: '#22c55e',
  L2: '#f59e0b',
  L3: '#ef4444',
};

const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '轻微',
  L2: '中等',
  L3: '严重',
};

export function TaskPanel({ problems, onMarkComplete }: TaskPanelProps) {
  if (problems.length === 0) {
    return (
      <EmptyState
        icon="✅"
        title="暂无活跃问题"
        description="完成诊断后会显示需要解决的问题"
      />
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>练习任务</Text>
        <Text style={styles.headerCount}>{problems.length} 个问题</Text>
      </View>
      <View style={styles.divider} />
      {problems.map((problem) => (
        <View key={problem.syndrome_id} style={styles.taskItem}>
          <View style={[styles.severityDot, { backgroundColor: SEVERITY_COLORS[problem.severity] }]} />
          <View style={styles.taskContent}>
            <Text style={styles.taskName}>{problem.syndrome_name}</Text>
            <Text style={[styles.taskSeverity, { color: SEVERITY_COLORS[problem.severity] }]}>
              {SEVERITY_LABELS[problem.severity]}
            </Text>
          </View>
          {onMarkComplete && (
            <TouchableOpacity
              style={styles.completeButton}
              onPress={() => onMarkComplete(problem.syndrome_id)}
            >
              <Text style={styles.completeButtonText}>完成</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
  },
  headerCount: {
    fontSize: 13,
    color: '#6b7280',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  divider: {
    height: 1,
    backgroundColor: '#e5e7eb',
  },
  emptyContainer: {
    paddingHorizontal: 16,
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#6b7280',
    marginBottom: 4,
  },
  emptyHint: {
    fontSize: 13,
    color: '#9ca3af',
  },
  taskItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  severityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  taskContent: {
    flex: 1,
    minWidth: 0,
  },
  taskName: {
    fontSize: 14,
    color: '#1f2937',
    fontWeight: '500',
    marginBottom: 2,
  },
  taskSeverity: {
    fontSize: 12,
    fontWeight: '500',
  },
  completeButton: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    flexShrink: 0,
  },
  completeButtonText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: '500',
  },
});
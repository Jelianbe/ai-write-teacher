import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import {
  getProgressSummary,
  getDiagnosisHistory,
  getProblemStats,
  generateReport,
} from '@/services/progress-service';
import {
  loadSyndromeTrends,
} from '@/services/syndrome-tracker.service';
import type { ProgressSummary, DiagnosisRecord, ProblemStat } from '@/services/progress-service';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';
import { SyndromeTrendList } from '@/components/profile/SyndromeTrendList';
import { SyndromeDetailModal } from '@/components/diagnosis/SyndromeDetailModal';
import { ProgressReport } from '@/components/profile/ProgressReport';
import type { TeachingPhase, Severity } from '@/types/db';

const PHASE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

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

export default function ProgressDetailPage() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();

  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [history, setHistory] = useState<DiagnosisRecord[]>([]);
  const [problems, setProblems] = useState<ProblemStat[]>([]);
  const [syndromeTrends, setSyndromeTrends] = useState<SyndromeTracked[]>([]);
  const [selectedSyndrome, setSelectedSyndrome] = useState<SyndromeTracked | null>(null);
  const [showSyndromeDetail, setShowSyndromeDetail] = useState(false);
  const [report, setReport] = useState<string>('');
  const [showReport, setShowReport] = useState(false);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<string>('全部');

  useEffect(() => {
    if (sessionId) {
      loadData();
    }
  }, [sessionId]);

  // 每次获得焦点时刷新（因为聊天页可能更新了诊断/症候状态）
  useFocusRefresh(() => {
    if (sessionId) {
      loadData();
    }
  }, [sessionId]);

  const loadData = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const [summaryData, historyData, problemsData, trendsData] = await Promise.all([
        getProgressSummary(sessionId),
        getDiagnosisHistory(sessionId),
        getProblemStats(sessionId),
        loadSyndromeTrends(sessionId),
      ]);
      setSummary(summaryData);
      setHistory(historyData);
      setProblems(problemsData);
      setSyndromeTrends(trendsData);
    } catch (e) {
      Alert.alert('加载失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSyndrome = (syndrome: SyndromeTracked) => {
    setSelectedSyndrome(syndrome);
    setShowSyndromeDetail(true);
  };

  const handleGenerateReport = async () => {
    if (!sessionId) return;
    const reportText = await generateReport(sessionId);
    setReport(reportText);
    setShowReport(true);
  };

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp * 1000).toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!sessionId) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>无效的会话</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  if (showReport) {
    return (
      <ProgressReport
        report={report}
        sessionId={sessionId}
        onBack={() => setShowReport(false)}
      />
    );
  }

  return (
    <>
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>学习进度</Text>
        <Text style={styles.subtitle}>诊断历史与问题统计</Text>
      </View>

      {summary && (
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
      )}

      {history.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>诊断历史</Text>
          {history.map((record, index) => (
            <View key={record.id} style={index === history.length - 1 ? styles.historyItemLast : styles.historyItem}>
              <View style={styles.historyLeft}>
                <Text style={styles.historyDate}>{formatDate(record.timestamp)}</Text>
                <Text style={styles.historyConfidence}>置信度 {Math.round(record.confidence * 100)}%</Text>
              </View>
              <View style={styles.historyRight}>
                <Text style={styles.historyCount}>{record.syndromeCount}</Text>
                <Text style={styles.historyCountLabel}>症候</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>症候趋势追踪</Text>
        <SyndromeTrendList
          syndromes={syndromeTrends}
          onSelect={handleSelectSyndrome}
        />
      </View>

      {problems.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>问题统计</Text>

          {/* Severity filter chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterRow}
            contentContainerStyle={styles.filterContent}
          >
            {['全部', 'L3严重', 'L2注意', 'L1建议'].map((label) => (
              <TouchableOpacity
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

          {problems.filter((p) => {
            if (severityFilter === '全部') return true;
            if (severityFilter === 'L3严重') return p.severity === 'L3';
            if (severityFilter === 'L2注意') return p.severity === 'L2';
            if (severityFilter === 'L1建议') return p.severity === 'L1';
            return true;
          }).map((problem, index) => (
            <View key={problem.syndromeId} style={index === problems.length - 1 ? styles.problemItemLast : styles.problemItem}>
              <View style={[styles.problemStatus, { backgroundColor: problem.status === 'resolved' ? '#dcfce7' : '#fee2e2' }]}>
                <Text style={problem.status === 'resolved' ? styles.statusResolved : styles.statusActive}>
                  {problem.status === 'resolved' ? '已解决' : '待改进'}
                </Text>
              </View>
              <View style={styles.problemContent}>
                <Text style={styles.problemName}>{problem.syndromeName}</Text>
                <Text style={[styles.problemSeverity, { color: SEVERITY_COLORS[problem.severity] }]}>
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
      )}

      {/* Summary footer */}
      {problems.length > 0 && (
        <View style={styles.summaryFooter}>
          <Text style={styles.summaryFooterText}>
            共 {problems.length} 条诊断 · {problems.filter(p => p.status === 'resolved').length} 已处理 · {problems.filter(p => p.status === 'active').length} 待处理
          </Text>
        </View>
      )}

      <TouchableOpacity style={styles.reportButton} onPress={handleGenerateReport}>
        <Text style={styles.reportButtonText}>生成学习报告</Text>
      </TouchableOpacity>
    </ScrollView>

    <SyndromeDetailModal
      visible={showSyndromeDetail}
      syndrome={selectedSyndrome}
      onClose={() => setShowSyndromeDetail(false)}
    />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f9f8fb',
    paddingBottom: 32,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9f8fb',
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
  },
  error: {
    fontSize: 16,
    color: '#dc2626',
    textAlign: 'center',
    marginTop: 20,
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  summaryRowNoMargin: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 2,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#6b7280',
  },
  section: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 12,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  historyItemLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  historyLeft: {
    flex: 1,
  },
  historyDate: {
    fontSize: 14,
    color: '#1f2937',
    fontWeight: '500',
    marginBottom: 2,
  },
  historyConfidence: {
    fontSize: 12,
    color: '#6b7280',
  },
  historyRight: {
    alignItems: 'center',
  },
  historyCount: {
    fontSize: 20,
    fontWeight: '700',
    color: '#6366f1',
  },
  historyCountLabel: {
    fontSize: 11,
    color: '#9ca3af',
  },
  problemItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  problemItemLast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  problemStatus: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusResolved: {
    fontSize: 11,
    color: '#166534',
    fontWeight: '500',
  },
  statusActive: {
    fontSize: 11,
    color: '#991b1b',
    fontWeight: '500',
  },
  problemContent: {
    flex: 1,
  },
  problemName: {
    fontSize: 14,
    color: '#1f2937',
    fontWeight: '500',
    marginBottom: 2,
  },
  problemSeverity: {
    fontSize: 12,
    fontWeight: '500',
  },
  problemDate: {
    alignItems: 'flex-end',
  },
  dateText: {
    fontSize: 12,
    color: '#9ca3af',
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
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  filterChipActive: {
    backgroundColor: '#eef2ff',
    borderColor: '#6366f1',
  },
  filterChipText: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: '#6366f1',
  },
  summaryFooter: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  summaryFooterText: {
    fontSize: 13,
    color: '#6b7280',
  },
  reportButton: {
    backgroundColor: '#6366f1',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  reportButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
});
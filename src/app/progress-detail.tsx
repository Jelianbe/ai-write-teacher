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
import { ProgressSummaryCard } from '@/components/profile/ProgressSummaryCard';
import { DiagnosisHistory } from '@/components/profile/DiagnosisHistory';
import { ProblemStats } from '@/components/profile/ProblemStats';
import { spacing, radius, colors, typography } from '@/config/theme';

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

  useEffect(() => {
    if (sessionId) {
      loadData();
    }
  }, [sessionId]);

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
        <ActivityIndicator size="large" color={colors.brand} />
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

        {summary && <ProgressSummaryCard summary={summary} />}

        {history.length > 0 && <DiagnosisHistory records={history} />}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>症候趋势追踪</Text>
          <SyndromeTrendList
            syndromes={syndromeTrends}
            onSelect={handleSelectSyndrome}
          />
        </View>

        {problems.length > 0 && <ProblemStats problems={problems} />}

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
    padding: spacing.lg,
    backgroundColor: colors.bgPageTint,
    paddingBottom: spacing.xxl,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bgPageTint,
  },
  header: {
    marginBottom: spacing.xl,
  },
  title: {
    fontSize: typography.title.fontSize,
    fontWeight: typography.title.fontWeight,
    color: colors.textGrayStrong,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  error: {
    fontSize: typography.base.fontSize,
    color: colors.danger,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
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
  reportButton: {
    backgroundColor: colors.indigo,
    paddingVertical: spacing.md3,
    borderRadius: radius.lg,
    alignItems: 'center',
  },
  reportButtonText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
});
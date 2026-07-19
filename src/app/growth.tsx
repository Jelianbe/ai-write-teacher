import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import {
  getAbilityScores,
  getWritingCurve,
  getSyndromeHistory,
  getGrowthOverview,
} from '@/services/growth-service';
import type {
  AbilityScore,
  WritingDataPoint,
  SyndromeHistoryEvent,
  GrowthOverview,
} from '@/services/growth-service';
import { AbilityChart } from '@/components/profile/AbilityChart';
import { WritingCurveChart } from '@/components/profile/WritingCurveChart';
import { SyndromeHistoryList } from '@/components/profile/SyndromeHistoryList';
import { GrowthOverviewCard } from '@/components/profile/GrowthOverviewCard';
import { PHASE_LABELS } from '@/config/phase-constants';
import { colors, spacing, radius, typography } from '@/config/theme';
import { formatWordCount } from '@/config/shared-constants';

/** 成长页面文案 */
const GROWTH_PAGE_TEXT = {
  title: '成长',
  subtitle: '你的写作能力画像与进步轨迹',
  overviewLabel: '写作总览',
  writingDaysLabel: '写作天数',
  phaseLabel: '当前阶段',
  firstWritingLabel: '首次写作',
  lastWritingLabel: '最近写作',
  resolvedLabel: '已解决',
  activeLabel: '待改进',
  viewProgressBtn: '查看学习进度详情',
  noData: '暂无数据',
} as const;

/** 成长页面布局常量 */
const GROWTH_PAGE_LAYOUT = {
  historyListLimit: 10,
  writingCurveDays: 14,
  syndromeHistoryDays: 30,
} as const;

function formatDate(ts: number | null): string {
  if (!ts) return GROWTH_PAGE_TEXT.noData;
  return new Date(ts * 1000).toLocaleDateString('zh-CN');
}

export default function GrowthPage() {
  const router = useRouter();

  const [overview, setOverview] = useState<GrowthOverview | null>(null);
  const [scores, setScores] = useState<AbilityScore[]>([]);
  const [curve, setCurve] = useState<WritingDataPoint[]>([]);
  const [history, setHistory] = useState<SyndromeHistoryEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [overviewData, scoresData, curveData, historyData] = await Promise.all([
        getGrowthOverview(),
        getAbilityScores(),
        getWritingCurve(GROWTH_PAGE_LAYOUT.writingCurveDays),
        getSyndromeHistory(GROWTH_PAGE_LAYOUT.syndromeHistoryDays),
      ]);
      setOverview(overviewData);
      setScores(scoresData);
      setCurve(curveData);
      setHistory(historyData);
    } catch (e) {
      Alert.alert('加载失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useFocusRefresh(() => {
    loadData();
  }, []);

  if (loading && !overview) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{GROWTH_PAGE_TEXT.title}</Text>
        <Text style={styles.subtitle}>{GROWTH_PAGE_TEXT.subtitle}</Text>
      </View>

      {overview && (
        <>
          <GrowthOverviewCard
            stats={{
              totalWords: formatWordCount(overview.totalWords),
              diagnosisCount: overview.totalDiagnoses,
              resolvedCount: overview.totalResolved,
            }}
          />

          <View style={styles.overviewSection}>
            <Text style={styles.sectionTitle}>{GROWTH_PAGE_TEXT.overviewLabel}</Text>
            <View style={styles.overviewGrid}>
              <View style={styles.overviewItem}>
                <Text style={styles.overviewValue}>{overview.writingDays}</Text>
                <Text style={styles.overviewLabel}>{GROWTH_PAGE_TEXT.writingDaysLabel}</Text>
              </View>
              <View style={styles.overviewItem}>
                <Text style={styles.overviewValue}>
                  {PHASE_LABELS[overview.currentPhase]}
                </Text>
                <Text style={styles.overviewLabel}>{GROWTH_PAGE_TEXT.phaseLabel}</Text>
              </View>
              <View style={styles.overviewItem}>
                <Text style={styles.overviewValue}>{overview.totalResolved}</Text>
                <Text style={styles.overviewLabel}>{GROWTH_PAGE_TEXT.resolvedLabel}</Text>
              </View>
              <View style={styles.overviewItem}>
                <Text style={styles.overviewValue}>{overview.totalActive}</Text>
                <Text style={styles.overviewLabel}>{GROWTH_PAGE_TEXT.activeLabel}</Text>
              </View>
              <View style={styles.overviewItemWide}>
                <Text style={styles.overviewMetaValue}>{formatDate(overview.firstWritingAt)}</Text>
                <Text style={styles.overviewLabel}>{GROWTH_PAGE_TEXT.firstWritingLabel}</Text>
              </View>
              <View style={styles.overviewItemWide}>
                <Text style={styles.overviewMetaValue}>{formatDate(overview.lastWritingAt)}</Text>
                <Text style={styles.overviewLabel}>{GROWTH_PAGE_TEXT.lastWritingLabel}</Text>
              </View>
            </View>
          </View>
        </>
      )}

      <AbilityChart scores={scores} loading={loading} />

      <WritingCurveChart points={curve} loading={loading} />

      <SyndromeHistoryList
        events={history}
        loading={loading}
        limit={GROWTH_PAGE_LAYOUT.historyListLimit}
      />

      <TouchableOpacity
        style={styles.progressLink}
        onPress={() => router.push('/(tabs)/bookshelf')}
        activeOpacity={0.7}
      >
        <Text style={styles.progressLinkText}>{GROWTH_PAGE_TEXT.viewProgressBtn}</Text>
        <Text style={styles.progressLinkArrow}>›</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    backgroundColor: colors.bgPageTint,
    paddingBottom: spacing.xxxl + spacing.xl,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bgPageTint,
  },
  header: {
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: typography.title.fontSize,
    lineHeight: typography.title.lineHeight,
    fontWeight: typography.title.fontWeight,
    color: colors.textGrayStrong,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  overviewSection: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.base,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.base,
  },
  overviewItem: {
    flex: 1,
    minWidth: '40%',
    alignItems: 'flex-start',
  },
  overviewItemWide: {
    flexBasis: '100%',
    alignItems: 'flex-start',
  },
  overviewValue: {
    fontSize: typography.xl.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  overviewMetaValue: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  overviewLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  progressLink: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md3,
    borderRadius: radius.lg,
    marginTop: spacing.sm,
  },
  progressLinkText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.brand,
  },
  progressLinkArrow: {
    fontSize: typography.xxl.fontSize,
    color: colors.brand,
    fontWeight: '700',
  },
});

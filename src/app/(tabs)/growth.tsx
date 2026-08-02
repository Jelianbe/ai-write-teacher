import { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GrowthOverviewCard } from '@/components/profile/GrowthOverviewCard';
import { ObservationAuditCard } from '@/components/profile/ObservationAuditCard';
import { useChatStore } from '@/store/chat-store';
import DbTestPanel from '@/components/dev/DbTestPanel';
import DevToolPanel from '@/components/dev/DevToolPanel';
import DiagnosisPickerModal from '@/components/diagnosis/DiagnosisPickerModal';
import { getDb } from '@/db';
import { listManuscripts, listChapters } from '@/db/dao/basic-dao';
import { colors, spacing, radius, typography, iconSize } from '@/config/theme';
import { formatWordCount } from '@/config/shared-constants';
import { showToast } from '@/store/toast-store';

const GROWTH_TAB_TEXT = {
  title: '成长',
  sectionTitle: '快捷入口',
  comingSoonTitle: '敬请期待',
  comingSoonMessage: '更多功能开发中，敬请期待！',
  devOpen: '▼ 开发者工具',
  devClosed: '▶ 开发者工具',
} as const;

type GrowthEntry = 'settings' | 'diagnosis' | 'comingSoon';

interface EntryConfig {
  id: GrowthEntry;
  label: string;
  icon: 'settings' | 'search' | 'lightbulb';
  color: string;
}

const GROWTH_ENTRIES: EntryConfig[] = [
  { id: 'settings', label: '设置', icon: 'settings', color: colors.textTertiary },
  { id: 'diagnosis', label: '写作诊断', icon: 'search', color: colors.brand },
  { id: 'comingSoon', label: '敬请期待', icon: 'lightbulb', color: colors.warning },
];

export default function AppsPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { currentSessionId } = useChatStore();
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showDiagnosisPicker, setShowDiagnosisPicker] = useState(false);

  const containerPaddingTop = useMemo(
    () => insets.top + spacing.lg,
    [insets.top]
  );

  const handleEntryPress = (entry: GrowthEntry) => {
    if (entry === 'settings') {
      router.push('/settings');
    } else if (entry === 'diagnosis') {
      setShowDiagnosisPicker(true);
    } else if (entry === 'comingSoon') {
      showToast(GROWTH_TAB_TEXT.comingSoonMessage, 'info');
    }
  };

  const [growthStats, setGrowthStats] = useState({
    totalWords: '加载中…',
    diagnosisCount: 0,
    resolvedCount: 0,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        // 1. 跨作品聚合总字数
        const manuscripts = await listManuscripts();
        let totalWords = 0;
        for (const ms of manuscripts) {
          const chapters = await listChapters(ms.id);
          totalWords += chapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0);
        }

        // 2. 跨会话聚合诊断次数 & 已解决问题数
        const db = await getDb();
        const diagRow = await db.getFirstAsync<{ count: number }>(
          `SELECT COUNT(*) AS count FROM diagnosis_results`,
        );
        const resolvedRow = await db.getFirstAsync<{ count: number }>(
          `SELECT COUNT(*) AS count FROM active_problem WHERE status = 'resolved'`,
        );

        if (!cancelled) {
          setGrowthStats({
            totalWords: formatWordCount(totalWords),
            diagnosisCount: diagRow?.count ?? 0,
            resolvedCount: resolvedRow?.count ?? 0,
          });
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[GrowthStats] load failed:', err);
          setGrowthStats({ totalWords: '0字', diagnosisCount: 0, resolvedCount: 0 });
        }
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: containerPaddingTop }]} keyboardShouldPersistTaps="handled">
      {/* 成长概览卡片 */}
      <GrowthOverviewCard stats={growthStats} sessionId={currentSessionId ?? undefined} />

      {/* EDITOR-OBS-READ-001 方案 A：Editor Observation 用户态审计卡片 */}
      <ObservationAuditCard sessionId={currentSessionId ?? undefined} />

      <View style={styles.header}>
        <Text style={styles.title}>{GROWTH_TAB_TEXT.title}</Text>
      </View>

      {/* 快捷入口 */}
      <View style={styles.entriesSection}>
        <Text style={styles.sectionTitle}>{GROWTH_TAB_TEXT.sectionTitle}</Text>
        <View style={styles.entryGrid}>
          {GROWTH_ENTRIES.map((entry) => (
            <TouchableOpacity
              accessibilityRole="button"
              key={entry.id}
              style={styles.entryCard}
              onPress={() => handleEntryPress(entry.id)}
              activeOpacity={0.7}
            >
              <View style={styles.entryIconBox}>
                <MaterialIcons name={entry.icon} size={iconSize.xl} color={entry.color} />
              </View>
              <Text style={styles.entryLabel}>{entry.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 能力画像入口 */}
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.abilityLink}
        onPress={() => router.push('/growth-detail')}
        activeOpacity={0.7}
      >
        <View style={styles.abilityLinkLeft}>
          <MaterialIcons name="radar" size={iconSize.lg} color={colors.brand} />
          <View>
            <Text style={styles.abilityLinkTitle}>能力画像</Text>
            <Text style={styles.abilityLinkDesc}>能力雷达图 · 写作曲线 · 症候历史</Text>
          </View>
        </View>
        <Text style={styles.abilityLinkArrow}>›</Text>
      </TouchableOpacity>

      {/* 开发者工具（仅开发环境可见） */}
      {__DEV__ && (
        <>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.devToggle}
            onPress={() => setShowDevPanel(!showDevPanel)}
          >
            <Text style={styles.devToggleText}>
              {showDevPanel ? GROWTH_TAB_TEXT.devOpen : GROWTH_TAB_TEXT.devClosed}
            </Text>
          </TouchableOpacity>

          {showDevPanel && (
            <View style={styles.devPanel}>
              <DbTestPanel />
              <DevToolPanel />
            </View>
          )}
        </>
      )}

      {/* 写作诊断选择弹窗 */}
      <DiagnosisPickerModal
        visible={showDiagnosisPicker}
        onClose={() => setShowDiagnosisPicker(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    paddingBottom: 120,
    backgroundColor: colors.bgApp,
  },
  header: {
    marginBottom: spacing.lg,
    marginTop: spacing.sm,
  },
  title: {
    fontSize: typography.title.fontSize,
    lineHeight: typography.title.lineHeight,
    fontWeight: typography.title.fontWeight,
    color: colors.textPrimary,
  },
  entriesSection: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textSecondary,
    marginBottom: spacing.base,
  },
  entryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.base,
  },
  entryCard: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.xl2,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
    minWidth: 90,
  },
  entryIconBox: {
    width: spacing.xxl + spacing.md,
    height: spacing.xxl + spacing.md,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgApp,
  },
  entryLabel: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  devToggle: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    paddingVertical: spacing.md2,
    paddingHorizontal: spacing.md + spacing.sm2,
    marginBottom: spacing.base,
  },
  devToggleText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  devPanel: {
    marginBottom: spacing.xl - spacing.sm,
  },
  abilityLink: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.xl2,
    paddingVertical: spacing.md3,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  abilityLinkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  abilityLinkTitle: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  abilityLinkDesc: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  abilityLinkArrow: {
    fontSize: typography.xxl.fontSize,
    color: colors.textTertiary,
    fontWeight: '700',
  },
});

import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { GrowthOverviewCard } from '@/components/profile/GrowthOverviewCard';
import { useChatStore } from '@/store/chat-store';
import DbTestPanel from '@/components/dev/DbTestPanel';
import DevToolPanel from '@/components/dev/DevToolPanel';
import DiagnosisPickerModal from '@/components/diagnosis/DiagnosisPickerModal';
import { getDb } from '@/db';
import { listManuscripts, listChapters } from '@/db/dao/basic-dao';
import { colors, spacing, radius, typography } from '@/config/theme';
import { formatWordCount } from '@/config/shared-constants';

/** 工具箱图标背景色 */
const TOOL_ICON_BG = {
  diagnosis: '#D2CCFF',
  continue: '#CCE6FF',
  outline: '#E5EAFF',
  settings: '#F0F0F0',
  locked: '#E5E5E5',
} as const;

interface ToolItem {
  id: string;
  name: string;
  icon: string;
  iconBg: string;
  locked?: boolean;
  lockLabel?: string;
}

const AVAILABLE_TOOLS: ToolItem[] = [
  { id: 'diagnosis', name: '写作诊断', icon: '🔍', iconBg: TOOL_ICON_BG.diagnosis },
  { id: 'continue',   name: '智能续写', icon: '✨', iconBg: TOOL_ICON_BG.locked,   locked: true, lockLabel: '开发中' },
  { id: 'outline',    name: '大纲规划', icon: '📋', iconBg: TOOL_ICON_BG.locked,   locked: true, lockLabel: '开发中' },
  { id: 'settings',   name: '设置',     icon: '⚙️', iconBg: TOOL_ICON_BG.settings },
  { id: 'training',   name: '训练营',   icon: '🎓', iconBg: TOOL_ICON_BG.locked,   locked: true, lockLabel: 'P1' },
  { id: 'map',        name: '能力图谱', icon: '📊', iconBg: TOOL_ICON_BG.outline },
  { id: 'review',     name: '复盘',     icon: '🔄', iconBg: TOOL_ICON_BG.locked,   locked: true, lockLabel: 'P1' },
];

/** 应用页文案 */
const APPS_TEXT = {
  title: '应用',
  subtitle: '写作辅助工具箱',
  sectionTitle: '工具箱',
  alertLocked: '功能锁定',
  alertTip: '提示',
  alertComingSoon: '即将上线',
  devOpen: '▼ 开发者工具',
  devClosed: '▶ 开发者工具',
} as const;

function getAlertLockMessage(tool: ToolItem): string {
  if (tool.lockLabel === '开发中') {
    return `「${tool.name}」功能开发中，敬请期待`;
  }
  return `「${tool.name}」需要 ${tool.lockLabel} 等级解锁`;
}

export default function AppsPage() {
  const router = useRouter();
  const { currentSessionId } = useChatStore();
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showDiagnosisPicker, setShowDiagnosisPicker] = useState(false);

  const handleToolPress = (tool: ToolItem) => {
    if (tool.locked) {
      Alert.alert(APPS_TEXT.alertLocked, getAlertLockMessage(tool));
      return;
    }
    if (tool.id === 'diagnosis') {
      setShowDiagnosisPicker(true);
    } else if (tool.id === 'settings') {
      router.push('/settings');
    } else if (tool.id === 'map') {
      router.push('/growth');
    } else {
      Alert.alert(APPS_TEXT.alertTip, `${tool.name} ${APPS_TEXT.alertComingSoon}`);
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
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* 成长概览卡片 */}
      <GrowthOverviewCard stats={growthStats} sessionId={currentSessionId ?? undefined} />

      <View style={styles.header}>
        <Text style={styles.title}>{APPS_TEXT.title}</Text>
        <Text style={styles.subtitle}>{APPS_TEXT.subtitle}</Text>
      </View>

      {/* 工具箱网格 */}
      <View style={styles.toolboxSection}>
        <Text style={styles.sectionTitle}>{APPS_TEXT.sectionTitle}</Text>
        <View style={styles.toolGrid}>
          {AVAILABLE_TOOLS.map((tool) => (
            <TouchableOpacity accessibilityRole="button"
              key={tool.id}
              style={[styles.toolGridItem, tool.locked && styles.toolGridItemLocked]}
              onPress={() => handleToolPress(tool)}
              activeOpacity={0.7}
            >
              <View style={[styles.toolGridIcon, { backgroundColor: tool.iconBg }]}>
                <Text style={styles.toolGridIconText}>{tool.icon}</Text>
              </View>
              <Text style={[styles.toolGridName, tool.locked && styles.toolGridNameLocked]}>
                {tool.name}
              </Text>
              {tool.locked && (
                <View style={styles.lockTag}>
                  <Text style={styles.lockTagText}>{tool.lockLabel}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 开发者工具（仅开发环境可见） */}
      {__DEV__ && (
        <>
          <TouchableOpacity accessibilityRole="button"
            style={styles.devToggle}
            onPress={() => setShowDevPanel(!showDevPanel)}
          >
            <Text style={styles.devToggleText}>
              {showDevPanel ? APPS_TEXT.devOpen : APPS_TEXT.devClosed}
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
    marginBottom: spacing.xl - spacing.sm,
  },
  title: {
    fontSize: typography.title.fontSize,
    lineHeight: typography.title.lineHeight,
    fontWeight: typography.title.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.lg.fontSize,
    color: colors.textTertiary,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textSecondary,
    marginBottom: spacing.base,
  },
  toolboxSection: {
    marginBottom: spacing.xl,
  },
  toolGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.base,
  },
  toolGridItem: {
    width: '30%',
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
  toolGridItemLocked: {
    opacity: 0.62,
  },
  toolGridIcon: {
    width: spacing.xxl + spacing.md,
    height: spacing.xxl + spacing.md,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolGridIconText: {
    fontSize: 20,
  },
  toolGridName: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  toolGridNameLocked: {
    color: colors.textDisabled,
  },
  lockTag: {
    backgroundColor: colors.bgMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
  },
  lockTagText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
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
});

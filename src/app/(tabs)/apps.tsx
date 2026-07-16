import { useState } from 'react';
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
import ApiConfigPanel from '@/components/dev/ApiConfigPanel';
import DevToolPanel from '@/components/dev/DevToolPanel';
import DiagnosisPickerModal from '@/components/dev/DiagnosisPickerModal';
import { colors, spacing, radius, typography, shadows } from '@/config/theme';

interface ToolItem {
  id: string;
  name: string;
  icon: string;
  iconBg: string;
  locked?: boolean;
  lockLabel?: string;
}

const AVAILABLE_TOOLS: ToolItem[] = [
  { id: 'diagnosis', name: '写作诊断', icon: '🔍', iconBg: '#D2CCFF' },
  { id: 'continue', name: '智能续写', icon: '✨', iconBg: '#CCE6FF' },
  { id: 'outline', name: '大纲规划', icon: '📋', iconBg: '#E5EAFF' },
  { id: 'training', name: '训练营', icon: '🎓', iconBg: '#E5E5E5', locked: true, lockLabel: 'P1' },
  { id: 'map', name: '能力图谱', icon: '📊', iconBg: '#E5E5E5', locked: true, lockLabel: 'P1' },
  { id: 'review', name: '复盘', icon: '🔄', iconBg: '#E5E5E5', locked: true, lockLabel: 'P1' },
];

export default function AppsPage() {
  const router = useRouter();
  const { currentSessionId } = useChatStore();
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showDiagnosisPicker, setShowDiagnosisPicker] = useState(false);

  const handleOpenDiagnosisPicker = () => {
    setShowDiagnosisPicker(true);
  };

  const handleToolPress = (tool: ToolItem) => {
    if (tool.locked) {
      Alert.alert('功能锁定', `「${tool.name}」需要 ${tool.lockLabel} 等级解锁`);
      return;
    }
    if (tool.id === 'diagnosis') {
      setShowDiagnosisPicker(true);
    } else {
      Alert.alert('提示', `${tool.name} 即将上线`);
    }
  };

  const growthStats = {
    totalWords: '12.8万',
    diagnosisCount: 23,
    resolvedCount: 14,
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* 成长概览卡片 */}
      <GrowthOverviewCard stats={growthStats} sessionId={currentSessionId ?? undefined} />

      <View style={styles.header}>
        <Text style={styles.title}>应用</Text>
        <Text style={styles.subtitle}>写作辅助工具箱</Text>
      </View>

      {/* 工具箱网格 */}
      <View style={styles.toolboxSection}>
        <Text style={styles.sectionTitle}>工具箱</Text>
        <View style={styles.toolGrid}>
          {AVAILABLE_TOOLS.map((tool) => (
            <TouchableOpacity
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

      {/* 开发者区域（可折叠） */}
      <TouchableOpacity
        style={styles.devToggle}
        onPress={() => setShowDevPanel(!showDevPanel)}
      >
        <Text style={styles.devToggleText}>
          {showDevPanel ? '▼ 开发者工具' : '▶ 开发者工具'}
        </Text>
      </TouchableOpacity>

      {showDevPanel && (
        <View style={styles.devPanel}>
          <DbTestPanel />
          <ApiConfigPanel />
          <DevToolPanel />
        </View>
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

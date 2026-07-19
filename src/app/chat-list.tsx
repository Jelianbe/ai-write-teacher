import { useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useChatStore } from '@/store/chat-store';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import {
  ChatSessionCard,
} from '@/components/chat/ChatSessionCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { listManuscripts } from '@/db/dao/basic-dao';
import { colors, spacing, radius, typography } from '@/config/theme';

export default function ChatListPage() {
  const router = useRouter();
  const {
    sessions,
    currentSessionId,
    loadSessions,
    switchSession,
  } = useChatStore();
  const [loading, setLoading] = useState(true);
  const [manuscriptTitles, setManuscriptTitles] = useState<Record<string, string>>({});

  const loadManuscriptTitles = useCallback(async () => {
    try {
      const manuscripts = await listManuscripts();
      const map: Record<string, string> = {};
      manuscripts.forEach((m) => {
        map[m.id] = m.title;
      });
      setManuscriptTitles(map);
    } catch {
      // 静默失败，不影响主流程
    }
  }, []);

  // 每次获得焦点时刷新会话列表与作品标题映射
  useFocusRefresh(() => {
    Promise.all([loadSessions(), loadManuscriptTitles()]).finally(() => setLoading(false));
  }, []);

  const handleSessionPress = async (session: { id: string }) => {
    if (session.id !== currentSessionId) {
      await switchSession(session.id);
    }
    router.push({ pathname: '/', params: { entryPoint: 'global' } });
  };

  const handleNewChat = async () => {
    const { createAndSwitchSession } = useChatStore.getState();
    await createAndSwitchSession();
    router.push('/');
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Navbar */}
      <View style={styles.navbar}>
        <Text style={styles.navbarTitle}>对话</Text>
        <TouchableOpacity
          style={styles.navbarAddBtn}
          onPress={handleNewChat}
          activeOpacity={0.7}
        >
          <Text style={styles.navbarAddIcon}>+</Text>
        </TouchableOpacity>
      </View>

      {/* 快捷入口 */}
      <TouchableOpacity style={styles.quickStartCard} onPress={handleNewChat} activeOpacity={0.8}>
        <View style={styles.quickStartIcon}>
          <Text style={styles.quickStartIconText}>✨</Text>
        </View>
        <View style={styles.quickStartInfo}>
          <Text style={styles.quickStartTitle}>开始新诊断</Text>
          <Text style={styles.quickStartDesc}>选择一个章节，让月笙帮你分析</Text>
        </View>
        <Text style={styles.quickStartArrow}>›</Text>
      </TouchableOpacity>

      {/* 会话列表 */}
      {sessions.length === 0 ? (
        <EmptyState
          icon="💬"
          title="还没有活跃对话"
          description="打开作品开始诊断，对话记录会出现在这里"
          ctaText="打开作品开始诊断"
          onCtaPress={() => router.push('/bookshelf')}
        />
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ChatSessionCard
              session={item}
              onPress={handleSessionPress}
              manuscriptTitle={item.manuscript_id ? manuscriptTitles[item.manuscript_id] : undefined}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.bgApp,
  },
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.bgApp,
  },
  navbarTitle: {
    fontSize: typography.headingSm.fontSize,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
  },
  navbarAddBtn: {
    width: spacing.xxl,
    height: spacing.xxl,
    borderRadius: radius.base,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navbarAddIcon: {
    fontSize: typography.xl.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  quickStartCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brandSoft,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.base,
  },
  quickStartIcon: {
    width: spacing.xxl + spacing.sm,
    height: spacing.xxl + spacing.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStartIconText: {
    fontSize: 18,
  },
  quickStartInfo: {
    flex: 1,
  },
  quickStartTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  quickStartDesc: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  quickStartArrow: {
    fontSize: 24,
    color: colors.textDisabled,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
});

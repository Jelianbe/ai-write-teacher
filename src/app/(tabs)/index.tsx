import { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '@/db';
import { listManuscripts } from '@/db/dao/basic-dao';
import type { Chapter, Manuscript } from '@/types/db';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { EmptyState } from '@/components/shared/EmptyState';
import { SkeletonList } from '@/components/shared/Skeleton';
import { colors, spacing, radius, typography, iconSize } from '@/config/theme';
import { formatWordCount } from '@/config/shared-constants';

interface RecentChapter extends Chapter {
  manuscript_title: string;
}

const WRITING_TAB_TEXT = {
  title: '写作',
  subtitle: '最近编辑的章节',
  chatEntryLabel: '对话',
  startNewWriting: '开始新写作',
  emptyTitle: '还没有章节',
  emptyHint: '点击下方按钮开始你的第一篇写作',
} as const;

function formatRelativeTime(timestamp: number): string {
  const now = Math.floor(Date.now() / 1000);
  const diff = now - timestamp;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)}天前`;
  const date = new Date(timestamp * 1000);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export default function WritingTab() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [chapters, setChapters] = useState<RecentChapter[]>([]);

  const containerPaddingTop = useMemo(
    () => insets.top + spacing.lg,
    [insets.top]
  );

  const loadRecentChapters = useCallback(async () => {
    try {
      const db = await getDb();
      const manuscripts: Manuscript[] = await listManuscripts();
      const manuscriptMap = new Map<string, string>();
      manuscripts.forEach((m) => manuscriptMap.set(m.id, m.title));

      const rows = await db.getAllAsync<Chapter>(
        `SELECT * FROM chapters ORDER BY updated_at DESC LIMIT 50`,
      );
      const recent: RecentChapter[] = rows.map((ch) => ({
        ...ch,
        manuscript_title: manuscriptMap.get(ch.manuscript_id) || '未命名',
      }));
      setChapters(recent);
    } catch {
      setChapters([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusRefresh(() => {
    loadRecentChapters();
  }, []);

  const handleChapterPress = (chapterId: string, manuscriptId: string) => {
    router.push({
      pathname: '/chapter-editor',
      params: { chapterId, manuscriptId },
    });
  };

  const handleChatPress = () => {
    router.push('/chat');
  };

  const handleStartNew = () => {
    router.push({ pathname: '/(tabs)/bookshelf', params: { action: 'create' } });
  };

  const renderChapter = ({ item }: { item: RecentChapter }) => (
    <TouchableOpacity
      accessibilityRole="button"
      style={styles.chapterCard}
      onPress={() => handleChapterPress(item.id, item.manuscript_id)}
      activeOpacity={0.7}
    >
      <View style={styles.chapterHeader}>
        <Text style={styles.chapterTitle} numberOfLines={1}>{item.title || '无标题章节'}</Text>
        <Text style={styles.chapterTime}>{formatRelativeTime(item.updated_at)}</Text>
      </View>
      <View style={styles.chapterMeta}>
        <Text style={styles.chapterManuscript} numberOfLines={1}>{item.manuscript_title}</Text>
        <Text style={styles.chapterWords}>{formatWordCount(item.word_count || 0)}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: containerPaddingTop }]}>
      {/* 顶部：标题 + 对话入口 */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>{WRITING_TAB_TEXT.title}</Text>
          <Text style={styles.subtitle}>{WRITING_TAB_TEXT.subtitle}</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="对话"
          accessibilityHint="进入对话页面"
          style={styles.chatButton}
          onPress={handleChatPress}
          activeOpacity={0.7}
        >
          <MaterialIcons name="chat-bubble-outline" size={iconSize.lg} color={colors.brand} />
        </TouchableOpacity>
      </View>

      {/* 主体：章节列表 */}
      {loading ? (
        <SkeletonList count={6} />
      ) : chapters.length === 0 ? (
        <View style={styles.centerContent}>
          <EmptyState
            title={WRITING_TAB_TEXT.emptyTitle}
            description={WRITING_TAB_TEXT.emptyHint}
          />
        </View>
      ) : (
        <FlatList
          data={chapters}
          keyExtractor={(item) => item.id}
          renderItem={renderChapter}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* 底部：开始新写作 */}
      <View style={styles.footer}>
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.startButton}
          onPress={handleStartNew}
          activeOpacity={0.7}
        >
          <MaterialIcons name="add" size={iconSize.lg} color={colors.textOnBrand} />
          <Text style={styles.startButtonText}>{WRITING_TAB_TEXT.startNewWriting}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  title: {
    fontSize: typography.title.fontSize,
    lineHeight: typography.title.lineHeight,
    fontWeight: typography.title.fontWeight,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  chatButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
    borderRadius: radius.full,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  chapterCard: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  chapterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm2,
  },
  chapterTitle: {
    flex: 1,
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginRight: spacing.base,
  },
  chapterTime: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  chapterMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chapterManuscript: {
    flex: 1,
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    marginRight: spacing.base,
  },
  chapterWords: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.bgApp,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand,
    paddingVertical: spacing.md3,
    borderRadius: radius.xl2,
    gap: spacing.sm2,
  },
  startButtonText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
});

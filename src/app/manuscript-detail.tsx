import { useEffect, useState } from 'react';
import { View, ScrollView, Alert, StyleSheet } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { getOrCreateSessionForManuscript, getManuscript, deleteManuscript } from '@/db/dao/basic-dao';
import { useBookStore } from '@/store/book-store';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { logWarn } from '@/services/error-logger';
import { EmptyState } from '@/components/shared/EmptyState';
import { Breadcrumb } from '@/components/shared/Breadcrumb';
import { MoreMenuSheet } from '@/components/modals/MoreMenuSheet';
import { ManuscriptHeader } from '@/components/manuscript/ManuscriptHeader';
import { ChapterSection } from '@/components/manuscript/ChapterSection';
import { ConversationSection } from '@/components/manuscript/ConversationSection';
import { FileSection } from '@/components/manuscript/FileSection';
import { colors, spacing } from '@/config/theme';

export default function ManuscriptDetailPage() {
  const router = useRouter();
  const { manuscriptId, title } = useLocalSearchParams<{ manuscriptId: string; title: string }>();
  const { chaptersCache, loadChapters, loadFiles, removeManuscript, chapterDiagnoses, version } = useBookStore();
  const [manuscript, setManuscript] = useState<{
    title: string;
    description: string;
    genre: string;
    created_at: number;
    updated_at: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<string>('章节');
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const chapters = chaptersCache[manuscriptId || ''] || [];

  useEffect(() => {
    if (manuscriptId) {
      loadChapters(manuscriptId);
      loadFiles(manuscriptId);
      loadManuscript();
    }
  }, [manuscriptId, version]);

  useFocusRefresh(() => {
    if (manuscriptId) {
      loadChapters(manuscriptId);
      loadFiles(manuscriptId);
      loadManuscript();
    }
  }, [manuscriptId, version]);

  const loadManuscript = async () => {
    if (!manuscriptId) return;
    try {
      const data = await getManuscript(manuscriptId);
      if (data) setManuscript(data);
    } catch (e) {
      logWarn('加载作品信息失败', { context: { manuscriptId, error: e instanceof Error ? e.message : String(e) } });
    }
  };

  const handleTabPress = (tab: string) => {
    setActiveTab(tab);
  };

  const handleStartAnalysis = async (chapterId: string) => {
    if (!manuscriptId) return;
    try {
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
      router.push({
        pathname: '/chat',
        params: {
          sessionId,
          startDiagnosis: 'true',
          chapterId,
          entryPoint: 'manuscript',
          manuscriptId,
          manuscriptTitle: title,
        },
      });
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建对话失败');
    }
  };

  const handleNavigateToConversation = (sessionId: string) => {
    router.push({
      pathname: '/chat',
      params: {
        sessionId,
        entryPoint: 'manuscript',
        manuscriptId,
        manuscriptTitle: title,
      },
    });
  };

  const handleDeleteManuscript = async () => {
    if (!manuscriptId) return;
    try {
      await deleteManuscript(manuscriptId);
      removeManuscript(manuscriptId);
      router.replace('/bookshelf');
    } catch (e) {
      Alert.alert('删除失败', e instanceof Error ? e.message : '请稍后重试');
    }
  };

  if (!manuscriptId) {
    return (
      <View style={styles.container}>
        <EmptyState icon="📚" title="缺少作品 ID" description="无法识别的作品" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Breadcrumb
          items={[
            { label: '书架', onPress: () => router.push('/bookshelf') },
            { label: title || '作品详情' },
          ]}
        />
        <ManuscriptHeader
          title={title || '作品详情'}
          subtitle={`${manuscript?.genre || ''}${manuscript?.genre ? ' · ' : ''}${chapters.length} 个章节`}
          manuscriptId={manuscriptId}
          activeTab={activeTab}
          onTabPress={handleTabPress}
          onMorePress={() => setShowMoreMenu(true)}
        />

        {activeTab === '章节' && (
          <ChapterSection
            manuscriptId={manuscriptId}
            manuscriptTitle={title || ''}
            chapters={chapters}
            chapterDiagnoses={chapterDiagnoses}
            onStartAnalysis={handleStartAnalysis}
          />
        )}

        {activeTab === '对话' && (
          <ConversationSection
            manuscriptId={manuscriptId}
            onNavigateToConversation={handleNavigateToConversation}
            onStartDiagnosis={() => setActiveTab('章节')}
          />
        )}

        {activeTab === '文件' && (
          <FileSection
            manuscriptId={manuscriptId}
            manuscriptTitle={title || ''}
          />
        )}
      </ScrollView>

      <MoreMenuSheet
        visible={showMoreMenu}
        onClose={() => setShowMoreMenu(false)}
        manuscriptId={manuscriptId}
        manuscriptTitle={title || ''}
        onDelete={handleDeleteManuscript}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
});

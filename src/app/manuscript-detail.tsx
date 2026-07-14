import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { listChapters, createChapter, getOrCreateSessionForManuscript } from '@/db/dao/basic-dao';
import type { Chapter, ChapterStatus } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';

const CHAPTER_STATUS_DISPLAY: Record<ChapterStatus, { label: string; color: string }> = {
  draft: { label: '草稿', color: '#9ca3af' },
  revising: { label: '修订中', color: '#f59e0b' },
  complete: { label: '已完成', color: '#22c55e' },
};

export default function ManuscriptDetailPage() {
  const router = useRouter();
  const { manuscriptId, title } = useLocalSearchParams<{ manuscriptId: string; title: string }>();
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');

  useEffect(() => {
    if (manuscriptId) {
      loadChapters();
    }
  }, [manuscriptId]);

  const loadChapters = async () => {
    if (!manuscriptId) return;
    const list = await listChapters(manuscriptId);
    setChapters(list);
  };

  const handleCreateChapter = async () => {
    if (!newChapterTitle.trim() || !manuscriptId) {
      Alert.alert('提示', '请输入章节标题');
      return;
    }
    try {
      await createChapter(manuscriptId, newChapterTitle.trim());
      setShowCreateModal(false);
      setNewChapterTitle('');
      loadChapters();
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建失败');
    }
  };

  const handleChapterPress = (chapter: Chapter) => {
    const href = `/chapter-editor?chapterId=${encodeURIComponent(chapter.id)}&title=${encodeURIComponent(chapter.title)}&manuscriptId=${encodeURIComponent(manuscriptId || '')}`;
    router.push(href as any);
  };

  const handleStartAnalysis = async (chapterId: string) => {
    if (!manuscriptId) return;
    try {
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
      router.push({ pathname: '/', params: { sessionId } });
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建对话失败');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>{title || '作品详情'}</Text>
          <Text style={styles.subtitle}>{chapters.length} 个章节</Text>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>章节列表</Text>
          <TouchableOpacity style={styles.addButton} onPress={() => setShowCreateModal(true)}>
            <Text style={styles.addButtonText}>+ 新建章节</Text>
          </TouchableOpacity>
        </View>

        {chapters.length === 0 ? (
          <View style={styles.emptyState}>
            <EmptyState
              icon="📝"
              title="还没有章节"
              description="创建你的第一个章节，开始写作之旅"
              ctaText="新建章节"
              onCtaPress={() => setShowCreateModal(true)}
            />
          </View>
        ) : (
          chapters.map((chapter, index) => {
            const statusInfo = CHAPTER_STATUS_DISPLAY[chapter.status];
            const isDiagnosed = chapter.last_diagnosed_at !== null;
            return (
              <TouchableOpacity
                key={chapter.id}
                style={styles.chapterCard}
                onPress={() => handleChapterPress(chapter)}
              >
                <View style={styles.chapterInfo}>
                  <View style={styles.chapterIndex}>
                    <Text style={styles.chapterIndexText}>{index + 1}</Text>
                  </View>
                  <View style={styles.chapterContent}>
                    <Text style={styles.chapterTitle}>{chapter.title}</Text>
                    <View style={styles.chapterMetaRow}>
                      <Text style={styles.chapterMeta}>
                        {chapter.word_count} 字
                      </Text>
                      <View style={styles.statusBadge}>
                        <View style={[styles.statusDot, { backgroundColor: statusInfo.color }]} />
                        <Text style={[styles.statusText, { color: statusInfo.color }]}>
                          {statusInfo.label}
                        </Text>
                      </View>
                      {isDiagnosed ? (
                        <View style={styles.diagnosedBadge}>
                          <Text style={styles.diagnosedDot}>✓</Text>
                          <Text style={styles.diagnosedText}>已诊断</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.analyzeButton}
                  onPress={() => handleStartAnalysis(chapter.id)}
                >
                  <Text style={styles.analyzeButtonText}>分析</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={showCreateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>新建章节</Text>

            <Text style={styles.inputLabel}>章节标题</Text>
            <TextInput
              style={styles.textInput}
              value={newChapterTitle}
              onChangeText={setNewChapterTitle}
              placeholder="输入章节标题"
              placeholderTextColor="#9ca3af"
              autoFocus
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowCreateModal(false)}
              >
                <Text style={styles.modalBtnCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={handleCreateChapter}
              >
                <Text style={styles.modalBtnConfirmText}>创建</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9f8fb',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
  },
  addButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#6366f1',
    borderRadius: 8,
  },
  addButtonText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: '500',
  },
  emptyState: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    overflow: 'hidden',
  },
  chapterCard: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chapterInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  chapterIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterIndexText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6366f1',
  },
  chapterContent: {
    flex: 1,
  },
  chapterTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1f2937',
    marginBottom: 4,
  },
  chapterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chapterMeta: {
    fontSize: 12,
    color: '#9ca3af',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  diagnosedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  diagnosedDot: {
    fontSize: 10,
    color: '#22c55e',
    fontWeight: '700',
  },
  diagnosedText: {
    fontSize: 10,
    color: '#166534',
    fontWeight: '500',
  },
  analyzeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ecfdf5',
    borderRadius: 6,
  },
  analyzeButtonText: {
    fontSize: 13,
    color: '#059669',
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 16,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 6,
    marginTop: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1f2937',
    backgroundColor: '#f9fafb',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: '#f3f4f6',
  },
  modalBtnCancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
  modalBtnConfirm: {
    backgroundColor: '#6366f1',
  },
  modalBtnConfirmText: {
    fontSize: 15,
    color: '#ffffff',
    fontWeight: '500',
  },
});
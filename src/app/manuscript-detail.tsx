import { useEffect, useState, useCallback } from 'react';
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
import {
  createChapter,
  getOrCreateSessionForManuscript,
  getManuscript,
  deleteManuscript,
} from '@/db/dao/basic-dao';
import { useBookStore, type ChapterDiagnosisSnapshot } from '@/store/book-store';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import type { Chapter, ChapterStatus } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { MoreMenuSheet } from '@/components/modals/MoreMenuSheet';
import { colors, spacing, radius, typography } from '@/config/theme';

const CHAPTER_STATUS_DISPLAY: Record<ChapterStatus, { label: string; color: string }> = {
  draft: { label: '草稿', color: '#9ca3af' },
  revising: { label: '修订中', color: '#f59e0b' },
  complete: { label: '已完成', color: '#22c55e' },
};

const SUB_TABS = ['章节', '对话', '素材'] as const;
const FILTERS = ['全部', '已完成', '待诊断'] as const;

export default function ManuscriptDetailPage() {
  const router = useRouter();
  const { manuscriptId, title } = useLocalSearchParams<{ manuscriptId: string; title: string }>();
  const {
    chaptersCache,
    loadChapters,
    addChapter,
    updateManuscriptInfo,
    removeManuscript,
    chapterDiagnoses,
    version,
  } = useBookStore();

  const [manuscript, setManuscript] = useState<{
    title: string;
    description: string;
    genre: string;
    created_at: number;
    updated_at: number;
  } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [activeTab, setActiveTab] = useState<string>('章节');
  const [activeFilter, setActiveFilter] = useState<string>('全部');
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const chapters = chaptersCache[manuscriptId || ''] || [];

  // 初次挂载 + 版本号变化时加载
  useEffect(() => {
    if (manuscriptId) {
      loadChapters(manuscriptId);
      loadManuscript();
    }
  }, [manuscriptId, version]);

  // 每次页面获得焦点时刷新（从编辑器返回、从聊天返回等）
  useFocusRefresh(() => {
    if (manuscriptId) {
      loadChapters(manuscriptId);
      loadManuscript();
    }
  }, [manuscriptId, version]);

  const loadManuscript = useCallback(async () => {
    if (!manuscriptId) return;
    try {
      const m = await getManuscript(manuscriptId);
      if (m) {
        setManuscript({
          title: m.title,
          description: m.description,
          genre: m.genre,
          created_at: m.created_at,
          updated_at: m.updated_at,
        });
        // 同步 book-store 缓存
        updateManuscriptInfo(manuscriptId, {
          title: m.title,
          description: m.description,
          genre: m.genre,
        });
      }
    } catch (e) {
      console.warn('加载作品失败', e);
    }
  }, [manuscriptId, updateManuscriptInfo]);

  const handleCreateChapter = async () => {
    if (!newChapterTitle.trim() || !manuscriptId) {
      Alert.alert('提示', '请输入章节标题');
      return;
    }
    try {
      const chapterId = await createChapter(manuscriptId, newChapterTitle.trim());
      // 乐观推入 store
      addChapter(manuscriptId, {
        id: chapterId,
        manuscript_id: manuscriptId,
        title: newChapterTitle.trim(),
        content: '',
        word_count: 0,
        sort_order: chapters.length,
        status: 'draft',
        last_diagnosed_at: null,
        created_at: Date.now() / 1000,
        updated_at: Date.now() / 1000,
      });
      setShowCreateModal(false);
      setNewChapterTitle('');
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建失败');
    }
  };

  const handleChapterPress = (chapter: Chapter) => {
    router.push({
      pathname: '/chapter-editor',
      params: {
        chapterId: chapter.id,
        title: chapter.title,
        manuscriptId: manuscriptId || '',
      },
    });
  };

  const handleStartAnalysis = async (chapterId: string) => {
    if (!manuscriptId) return;
    try {
      const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
      router.push({ pathname: '/', params: { sessionId, startDiagnosis: 'true', chapterId } });
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '创建对话失败');
    }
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

  const handleTabPress = (tab: string) => {
    if (tab === '素材') {
      router.push({ pathname: '/materials', params: { manuscriptId } });
      return;
    }
    if (tab === '对话') {
      router.push('/chat-list');
      return;
    }
    setActiveTab(tab);
  };

  const filteredChapters = chapters.filter((ch) => {
    if (activeFilter === '全部') return true;
    if (activeFilter === '已完成') return ch.status === 'complete';
    if (activeFilter === '待诊断') return !ch.last_diagnosed_at;
    return true;
  });

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Navbar */}
        <View style={styles.navbar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.navBackBtn}>
            <Text style={styles.navBackText}>← 书架</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.navMoreBtn}
            onPress={() => setShowMoreMenu(true)}
          >
            <Text style={styles.navMoreIcon}>···</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.header}>
          <Text style={styles.title}>{title || '作品详情'}</Text>
          <Text style={styles.subtitle}>
            {manuscript?.genre || ''}{manuscript?.genre ? ' · ' : ''}{chapters.length} 个章节
          </Text>
        </View>

        {/* Sub-tabs */}
        <View style={styles.subTabBar}>
          {SUB_TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.subTab, activeTab === tab && styles.subTabActive]}
              onPress={() => handleTabPress(tab)}
            >
              <Text style={[styles.subTabText, activeTab === tab && styles.subTabTextActive]}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.importButton}
            onPress={() => router.push({ pathname: '/import-confirm', params: { manuscriptId, title } })}
          >
            <Text style={styles.importButtonText}>导入</Text>
          </TouchableOpacity>
        </View>

        {/* Content based on active tab */}
        {activeTab === '章节' && (
          <>
            {/* Filter chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.filterRow}
              contentContainerStyle={styles.filterContent}
            >
              {FILTERS.map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
                  onPress={() => setActiveFilter(f)}
                >
                  <Text style={[styles.filterChipText, activeFilter === f && styles.filterChipTextActive]}>
                    {f}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>章节列表</Text>
              <TouchableOpacity style={styles.addButton} onPress={() => setShowCreateModal(true)}>
                <Text style={styles.addButtonText}>+ 新建</Text>
              </TouchableOpacity>
            </View>

            {filteredChapters.length === 0 ? (
              <EmptyState
                icon="📝"
                title="还没有章节"
                description="创建你的第一个章节，开始写作之旅"
                ctaText="新建章节"
                onCtaPress={() => setShowCreateModal(true)}
              />
            ) : (
              filteredChapters.map((chapter, index) => {
                const statusInfo = CHAPTER_STATUS_DISPLAY[chapter.status];
                const isDiagnosed = chapter.last_diagnosed_at !== null;
                const diagSnapshot: ChapterDiagnosisSnapshot | undefined = chapterDiagnoses[chapter.id];
                const showDiagResult = diagSnapshot && diagSnapshot.syndromeCount > 0;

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
                        <Text style={styles.chapterTitle} numberOfLines={1}>{chapter.title}</Text>
                        <View style={styles.chapterMetaRow}>
                          <Text style={styles.chapterMeta}>
                            {chapter.word_count.toLocaleString()} 字
                          </Text>
                          <View style={styles.statusBadge}>
                            <View style={[styles.statusDot, { backgroundColor: statusInfo.color }]} />
                            <Text style={[styles.statusText, { color: statusInfo.color }]}>
                              {statusInfo.label}
                            </Text>
                          </View>
                          {isDiagnosed && (
                            <View style={styles.diagnosedBadge}>
                              <Text style={styles.diagnosedDot}>✓</Text>
                              <Text style={styles.diagnosedText}>已诊断</Text>
                            </View>
                          )}
                        </View>
                        {/* 诊断结果摘要行 */}
                        {showDiagResult && (
                          <View style={styles.diagSummaryRow}>
                            {diagSnapshot!.severityCount.L3 > 0 && (
                              <Text style={[styles.diagCount, { color: colors.severity.L3 }]}>
                                L3×{diagSnapshot!.severityCount.L3}
                              </Text>
                            )}
                            {diagSnapshot!.severityCount.L2 > 0 && (
                              <Text style={[styles.diagCount, { color: colors.severity.L2 }]}>
                                L2×{diagSnapshot!.severityCount.L2}
                              </Text>
                            )}
                            {diagSnapshot!.severityCount.L1 > 0 && (
                              <Text style={[styles.diagCount, { color: colors.severity.L1 }]}>
                                L1×{diagSnapshot!.severityCount.L1}
                              </Text>
                            )}
                            {diagSnapshot!.topSyndrome && (
                              <Text style={styles.diagTopSyndrome} numberOfLines={1}>
                                · {diagSnapshot!.topSyndrome}
                              </Text>
                            )}
                          </View>
                        )}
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
          </>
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

      <MoreMenuSheet
        visible={showMoreMenu}
        onClose={() => setShowMoreMenu(false)}
        manuscriptId={(manuscriptId as string) || ''}
        manuscriptTitle={(title as string) || ''}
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
  // Navbar
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  navBackBtn: {
    paddingVertical: spacing.sm,
  },
  navBackText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  navMoreBtn: {
    width: spacing.xxl,
    height: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.base,
  },
  navMoreIcon: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: -2,
  },
  header: {
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  // Sub-tabs
  subTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    marginBottom: spacing.base,
  },
  subTab: {
    paddingVertical: spacing.base,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subTabActive: {
    borderBottomColor: colors.brand,
  },
  subTabText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  subTabTextActive: {
    color: colors.brand,
    fontWeight: '600',
  },
  importButton: {
    marginLeft: 'auto',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  importButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  // Filter chips
  filterRow: {
    maxHeight: spacing.xxl + spacing.md,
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
    backgroundColor: colors.bgSubtle,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  filterChipActive: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },
  filterChipText: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: colors.brand,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.base,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
  },
  addButton: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.brand,
    borderRadius: radius.base,
  },
  addButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.textOnBrand,
    fontWeight: '500',
  },
  chapterCard: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.divider,
  },
  chapterInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  chapterIndex: {
    width: spacing.xxl,
    height: spacing.xxl,
    borderRadius: radius.full,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterIndexText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.brand,
  },
  chapterContent: {
    flex: 1,
  },
  chapterTitle: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  chapterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md2,
  },
  chapterMeta: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: typography.sm.fontSize,
    fontWeight: '500',
  },
  diagnosedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(64, 176, 139, 0.12)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  diagnosedDot: {
    fontSize: 10,
    color: colors.success,
    fontWeight: '700',
  },
  diagnosedText: {
    fontSize: 10,
    color: colors.successActive || '#1E8B56',
    fontWeight: '500',
  },
  // Diagnosis summary in chapter card
  diagSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  diagCount: {
    fontSize: 11,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.04)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  diagTopSyndrome: {
    fontSize: 11,
    color: colors.textTertiary,
    flexShrink: 1,
  },
  analyzeButton: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: 'rgba(64, 176, 139, 0.12)',
    borderRadius: radius.md,
  },
  analyzeButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.success,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: spacing.lg2,
  },
  modalContent: {
    backgroundColor: colors.bgApp,
    borderRadius: radius.xl2,
    padding: spacing.lg2,
  },
  modalTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textSecondary,
    marginBottom: spacing.md,
    marginTop: spacing.md,
  },
  textInput: {
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md2,
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.bgSubtle,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.base,
    marginTop: spacing.lg2,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: spacing.base,
    borderRadius: radius.base,
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: colors.bgOverlayL1,
  },
  modalBtnCancelText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  modalBtnConfirm: {
    backgroundColor: colors.brand,
  },
  modalBtnConfirmText: {
    fontSize: typography.base.fontSize,
    color: colors.textOnBrand,
    fontWeight: '500',
  },
});
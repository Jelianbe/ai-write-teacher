import { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  StyleSheet,
} from 'react-native';
import { useRouter } from 'expo-router';
import { createChapter } from '@/db/dao/basic-dao';
import { useBookStore, type ChapterDiagnosisSnapshot } from '@/store/book-store';
import type { Chapter, ChapterStatus } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { Icon } from '@/components/shared/Icon';
import { radius, spacing, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { UI_LIMITS } from '@/config/shared-constants';

interface ChapterSectionProps {
  manuscriptId: string;
  manuscriptTitle: string;
  chapters: Chapter[];
  chapterDiagnoses: Record<string, ChapterDiagnosisSnapshot>;
  onStartAnalysis?: (chapterId: string) => void;
}

const FILTERS = ['全部', '已完成', '待诊断'] as const;

export function ChapterSection({
  manuscriptId,
  manuscriptTitle,
  chapters,
  chapterDiagnoses,
  onStartAnalysis,
}: ChapterSectionProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const chapterStatusDisplay = useMemo<Record<ChapterStatus, { label: string; color: string }>>(
    () => ({
      draft: { label: '草稿', color: colors.statusBadge.draft },
      revising: { label: '修订中', color: colors.statusBadge.revising },
      complete: { label: '已完成', color: colors.statusBadge.complete },
    }),
    [colors]
  );
  const router = useRouter();
  const { addChapter } = useBookStore();
  const [activeFilter, setActiveFilter] = useState<string>('全部');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState<number>(UI_LIMITS.CHAPTER_LIST_INITIAL);

  const handleCreateChapter = async () => {
    if (!newChapterTitle.trim() || !manuscriptId) {
      Alert.alert('提示', '请输入章节标题');
      return;
    }
    try {
      const chapterId = await createChapter(manuscriptId, newChapterTitle.trim());
      addChapter(manuscriptId, {
        id: chapterId,
        manuscript_id: manuscriptId,
        title: newChapterTitle.trim(),
        content: '',
        previous_content: null,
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
        manuscriptId,
        manuscriptTitle,
      },
    });
  };

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chapters.filter((ch) => {
      // 状态筛选
      if (activeFilter === '已完成' && ch.status !== 'complete') return false;
      if (activeFilter === '待诊断' && ch.last_diagnosed_at) return false;
      // 搜索过滤
      if (q && !ch.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [chapters, activeFilter, searchQuery]);

  // 搜索态显示全部结果；非搜索态分页切片
  const visibleChapters = searchQuery.trim()
    ? filteredChapters
    : filteredChapters.slice(0, visibleCount);
  const hasMore = !searchQuery.trim() && filteredChapters.length > visibleCount;

  const handleLoadMore = () => {
    setVisibleCount((c) => c + UI_LIMITS.CHAPTER_LIST_LOAD_MORE);
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    // 退出搜索态时重置分页
    if (!text.trim()) {
      setVisibleCount(UI_LIMITS.CHAPTER_LIST_INITIAL);
    }
  };

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterRow}
        contentContainerStyle={styles.filterContent}
      >
        {FILTERS.map((f) => (
          <TouchableOpacity accessibilityRole="button"
            key={f}
            style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
            onPress={() => setActiveFilter(f)}
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
          >
            <Text style={[styles.filterChipText, activeFilter === f && styles.filterChipTextActive]}>
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {chapters.length > UI_LIMITS.CHAPTER_LIST_INITIAL && (
        <View style={styles.searchBox}>
          <TextInput
            accessibilityLabel="搜索章节"
            accessibilityHint="输入关键词搜索章节标题"
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={handleSearchChange}
            placeholder="搜索章节标题"
            placeholderTextColor={colors.textTertiary}
          />
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>章节列表</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="追加章节"
            accessibilityHint="从文件导入章节追加到作品"
            style={styles.importButton}
            onPress={() => router.push({
              pathname: '/import-confirm',
              params: { manuscriptId, manuscriptTitle },
            })}
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
          >
            <Text style={styles.importButtonText}>导入</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="新建章节"
            accessibilityHint="创建一个新章节"
            style={styles.addButton}
            onPress={() => setShowCreateModal(true)}
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
          >
            <Text style={styles.addButtonText}>+ 新建</Text>
          </TouchableOpacity>
        </View>
      </View>

      {filteredChapters.length === 0 ? (
        chapters.length === 0 ? (
          <EmptyState
            icon={<Icon name="create" size={48} color={colors.textTertiary} />}
            title="还没有章节"
            description="创建你的第一个章节，开始写作之旅"
            ctaText="新建章节"
            onCtaPress={() => setShowCreateModal(true)}
          />
        ) : (
          <EmptyState
            icon={<Icon name="search" size={48} color={colors.textTertiary} />}
            title="未找到匹配的章节"
            description={`当前筛选「${activeFilter}」下没有章节，试试切换其它筛选条件`}
            ctaText="查看全部章节"
            onCtaPress={() => setActiveFilter('全部')}
          />
        )
      ) : (
        <View>
        {visibleChapters.map((chapter, index) => {
          const statusInfo = chapterStatusDisplay[chapter.status];
          const isDiagnosed = chapter.last_diagnosed_at !== null;
          const diagSnapshot: ChapterDiagnosisSnapshot | undefined = chapterDiagnoses[chapter.id];
          const showDiagResult = diagSnapshot && diagSnapshot.syndromeCount > 0;

          return (
            <TouchableOpacity accessibilityRole="button"
              key={chapter.id}
              style={styles.chapterCard}
              onPress={() => handleChapterPress(chapter)}
              hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
            >
              <View style={styles.chapterInfo}>
                <View style={styles.chapterIndex}>
                  <Text style={styles.chapterIndexText}>{index + 1}</Text>
                </View>
                <View style={styles.chapterContent}>
                  <Text style={styles.chapterTitle} numberOfLines={1}>
                    {chapter.title}
                  </Text>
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
                        <Icon name="checkmark" size={10} color={colors.success} />
                        <Text style={styles.diagnosedText}>已诊断</Text>
                      </View>
                    )}
                  </View>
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
              <TouchableOpacity accessibilityRole="button"
                style={styles.analyzeButton}
                onPress={() => onStartAnalysis?.(chapter.id)}
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              >
                <Text style={styles.analyzeButtonText}>分析</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })}
        {hasMore && (
          <TouchableOpacity accessibilityRole="button" style={styles.loadMoreBtn} onPress={handleLoadMore} activeOpacity={0.7} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
            <Text style={styles.loadMoreText}>
              加载更多（剩余 {filteredChapters.length - visibleCount} 章）
            </Text>
          </TouchableOpacity>
        )}
        </View>
      )}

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
              accessibilityLabel="章节标题"
              accessibilityHint="输入新章节的标题"
              style={styles.textInput}
              value={newChapterTitle}
              onChangeText={setNewChapterTitle}
              placeholder="输入章节标题"
              placeholderTextColor={colors.textDisabled}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowCreateModal(false)}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.modalBtnCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={handleCreateChapter}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.modalBtnConfirmText}>创建</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}



function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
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
  searchBox: {
    marginBottom: spacing.base,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md2,
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.bgSubtle,
  },
  loadMoreBtn: {
    paddingVertical: spacing.md2,
    alignItems: 'center',
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.base,
    borderStyle: 'dashed',
  },
  loadMoreText: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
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
    backgroundColor: colors.successSoft,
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
    color: colors.successActive,
    fontWeight: '500',
  },
  diagSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  diagCount: {
    fontSize: 11,
    fontWeight: '600',
    backgroundColor: colors.overlaySubtle,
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
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
  },
  analyzeButtonText: {
    fontSize: typography.md.fontSize,
    color: colors.success,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlayStrong,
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
  headerActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  importButton: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.sm,
  },
  importButtonText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  });
}

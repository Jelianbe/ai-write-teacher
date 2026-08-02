import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listManuscripts, listChapters } from '@/db/dao/basic-dao';
import { listAttachedFiles } from '@/db/dao/file-dao';
import { buildMentionPath } from '@/services/mention-parser';
import type { Manuscript, Chapter, RefType, AttachedFile } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { Icon } from '@/components/shared/Icon';
import { SkeletonList } from '@/components/shared/Skeleton';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';
import { UI_LIMITS } from '@/config/shared-constants';

interface ReferencePickerProps {
  visible: boolean;
  onClose: () => void;
  /** 原有模式：选择后回调 refType + refId + title */
  onSelect?: (refType: RefType, refId: string, title: string) => void;
  /** mention 模式：选择后回调路径文本，如 "@W001/C003" */
  onSelectMention?: (mentionPath: string, title: string) => void;
  /** 模式：默认为原有模式，'mention' 时使用 onSelectMention */
  mode?: 'default' | 'mention';
}

export function ReferencePicker({ visible, onClose, onSelect, onSelectMention, mode = 'default' }: ReferencePickerProps) {
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [worksExpandedId, setWorksExpandedId] = useState<string | null>(null);
  const [filesExpandedIds, setFilesExpandedIds] = useState<Set<string>>(new Set());
  const [chaptersMap, setChaptersMap] = useState<Record<string, Chapter[]>>({});
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [visibleCountMap, setVisibleCountMap] = useState<Record<string, number>>({});
  const [activeTab, setActiveTab] = useState<'works' | 'files'>('works');
  const [filesMap, setFilesMap] = useState<Record<string, AttachedFile[]>>({});
  const [loadingFiles, setLoadingFiles] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(colors), [colors]);

  // 搜索防抖：避免每次按键触发全文扫描
  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [searchQuery]);

  useEffect(() => {
    if (visible) {
      loadManuscripts();
      loadFiles();
    }
  }, [visible]);

  const loadManuscripts = async () => {
    const list = await listManuscripts();
    setManuscripts(list);
  };

  const loadFiles = async () => {
    const mList = await listManuscripts();
    setLoadingFiles(true);
    const map: Record<string, AttachedFile[]> = {};
    for (const m of mList) {
      const files = await listAttachedFiles(m.id);
      if (files.length > 0) {
        map[m.id] = files;
      }
    }
    setFilesMap(map);
    setLoadingFiles(false);
  };

  const handleToggleWorksExpand = async (manuscriptId: string) => {
    if (worksExpandedId === manuscriptId) {
      setWorksExpandedId(null);
      return;
    }
    setWorksExpandedId(manuscriptId);
    if (!chaptersMap[manuscriptId]) {
      setLoadingChapters(true);
      const chapters = await listChapters(manuscriptId);
      setChaptersMap((prev) => ({ ...prev, [manuscriptId]: chapters }));
      setVisibleCountMap((prev) => ({ ...prev, [manuscriptId]: UI_LIMITS.CHAPTER_LIST_INITIAL }));
      setLoadingChapters(false);
    } else if (!visibleCountMap[manuscriptId]) {
      setVisibleCountMap((prev) => ({ ...prev, [manuscriptId]: UI_LIMITS.CHAPTER_LIST_INITIAL }));
    }
  };

  const handleToggleFilesExpand = (manuscriptId: string) => {
    setFilesExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(manuscriptId)) {
        next.delete(manuscriptId);
      } else {
        next.add(manuscriptId);
      }
      return next;
    });
  };

  const handleLoadMore = useCallback((manuscriptId: string) => {
    setVisibleCountMap((prev) => ({
      ...prev,
      [manuscriptId]: (prev[manuscriptId] || UI_LIMITS.CHAPTER_LIST_INITIAL) + UI_LIMITS.CHAPTER_LIST_LOAD_MORE,
    }));
  }, []);

  const filteredChapters = useMemo(() => {
    if (!debouncedQuery.trim()) return chaptersMap;
    const query = debouncedQuery.toLowerCase();
    const filtered: Record<string, Chapter[]> = {};
    for (const [manuscriptId, chapters] of Object.entries(chaptersMap)) {
      const matches = chapters.filter(
        (ch) =>
          ch.title.toLowerCase().includes(query) ||
          ch.content.toLowerCase().includes(query)
      );
      if (matches.length > 0) {
        filtered[manuscriptId] = matches;
      }
    }
    return filtered;
  }, [chaptersMap, debouncedQuery]);

  const handleSelectManuscript = (manuscript: Manuscript) => {
    if (mode === 'mention' && onSelectMention) {
      // 查找作品的 sort_order
      const workOrder = manuscripts.findIndex(m => m.id === manuscript.id);
      if (workOrder >= 0) {
        const mentionPath = buildMentionPath(workOrder);
        onSelectMention(mentionPath, manuscript.title);
      }
    } else if (onSelect) {
      onSelect('manuscript', manuscript.id, manuscript.title);
    }
    onClose();
  };

  const handleSelectChapter = (manuscript: Manuscript, chapter: Chapter) => {
    if (mode === 'mention' && onSelectMention) {
      const workOrder = manuscripts.findIndex(m => m.id === manuscript.id);
      const chapters = chaptersMap[manuscript.id] || [];
      const chapterOrder = chapters.findIndex(c => c.id === chapter.id);
      if (workOrder >= 0 && chapterOrder >= 0) {
        const mentionPath = buildMentionPath(workOrder, 'chapter', chapterOrder);
        onSelectMention(mentionPath, `${manuscript.title} · ${chapter.title}`);
      }
    } else if (onSelect) {
      onSelect('chapter', chapter.id, `${manuscript.title} · ${chapter.title}`);
    }
    onClose();
  };

  const handleSelectFile = (file: AttachedFile) => {
    if (mode === 'mention' && onSelectMention) {
      // 找到文件所属的作品
      const workOrder = manuscripts.findIndex(m => m.id === file.book_id);
      const files = filesMap[file.book_id] || [];
      const fileOrder = files.findIndex(f => f.id === file.id);
      if (workOrder >= 0 && fileOrder >= 0) {
        const mentionPath = buildMentionPath(workOrder, 'file', fileOrder);
        onSelectMention(mentionPath, `【素材】${file.file_name}`);
      }
    } else if (onSelect) {
      onSelect('file', file.id, `【素材】${file.file_name}`);
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity accessibilityRole="button"
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity accessibilityRole="button"
          style={[styles.bottomSheet, { paddingBottom: Math.max(spacing.xl, insets.bottom) }]}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>选择引用</Text>
          <Text style={styles.subtitle}>选择要分析的作品、章节或素材文件</Text>

          {/* Tab 切换 */}
          <View style={styles.tabBar}>
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityLabel="作品与章节"
              accessibilityHint="切换到作品与章节列表"
              accessibilityState={{ selected: activeTab === 'works' }}
              style={[styles.tabBtn, activeTab === 'works' && styles.tabBtnActive]}
              onPress={() => setActiveTab('works')}
              activeOpacity={0.8}
              hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            >
              <Text style={[styles.tabText, activeTab === 'works' && styles.tabTextActive]}>作品</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityLabel="素材文件"
              accessibilityHint="切换到素材文件列表"
              accessibilityState={{ selected: activeTab === 'files' }}
              style={[styles.tabBtn, activeTab === 'files' && styles.tabBtnActive]}
              onPress={() => setActiveTab('files')}
              activeOpacity={0.8}
              hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            >
              <Text style={[styles.tabText, activeTab === 'files' && styles.tabTextActive]}>素材</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.searchContainer}>
            <Icon name="search" size={16} color={colors.textDisabled} />
            <TextInput
              accessibilityLabel="搜索引用"
              accessibilityHint={activeTab === 'works' ? '输入关键词搜索作品或章节' : '输入关键词搜索素材文件'}
              style={styles.searchInput}
              placeholder={activeTab === 'works' ? '搜索章节标题...' : '搜索素材文件...'}
              placeholderTextColor={colors.textDisabled}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery && (
              <TouchableOpacity accessibilityRole="button" onPress={() => setSearchQuery('')} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}>
                <Icon name="close" size={16} color={colors.textDisabled} />
              </TouchableOpacity>
            )}
          </View>

          {activeTab === 'works' ? (
            manuscripts.length === 0 ? (
              <EmptyState
                icon={<Icon name="library" size={48} color={colors.textTertiary} />}
                title="还没有作品"
                description="去书架页创建你的第一部作品"
              />
            ) : (
              <ScrollView style={styles.listContainer}>
                {manuscripts.map((m, mIndex) => {
                  const mentionPath = buildMentionPath(mIndex);
                  return (
                  <View key={m.id}>
                    <TouchableOpacity accessibilityRole="button"
                      style={styles.manuscriptRow}
                      onPress={() => handleToggleWorksExpand(m.id)}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    >
                      <View style={styles.manuscriptInfo}>
                        <Text style={styles.manuscriptTitle}>{m.title}</Text>
                        {mode === 'mention' && (
                          <Text style={styles.mentionPath}>{mentionPath}</Text>
                        )}
                        {m.genre ? (
                          <Text style={styles.manuscriptGenre}>{m.genre}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.chevron}>
                        {worksExpandedId === m.id ? '▼' : '▶'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity accessibilityRole="button"
                      style={styles.selectAllBtn}
                      onPress={() => handleSelectManuscript(m)}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    >
                      <Text style={styles.selectAllText}>引用整本书</Text>
                    </TouchableOpacity>

                    {worksExpandedId === m.id && (
                          <View style={styles.chapterList}>
                            {loadingChapters ? (
                              <SkeletonList count={4} lines={1} />
                            ) : (() => {
                              const allChapters = debouncedQuery.trim()
                                ? filteredChapters[m.id]
                                : chaptersMap[m.id];
                              if (!allChapters || allChapters.length === 0) {
                                return (
                                  <Text style={styles.noChapters}>
                                    {debouncedQuery.trim() ? '未找到匹配章节' : '暂无章节'}
                                  </Text>
                                );
                              }
                              const isSearching = debouncedQuery.trim().length > 0;
                              const visibleCount = isSearching
                                ? allChapters.length
                                : Math.min(
                                    allChapters.length,
                                    visibleCountMap[m.id] || UI_LIMITS.CHAPTER_LIST_INITIAL
                                  );
                              const visibleChapters = allChapters.slice(0, visibleCount);
                              const hasMore = !isSearching && visibleCount < allChapters.length;
                              return (
                                <>
                                  {visibleChapters.map((ch, chIndex) => {
                                    const chPath = buildMentionPath(mIndex, 'chapter', chIndex);
                                    return (
                                    <TouchableOpacity accessibilityRole="button"
                                      key={ch.id}
                                      style={styles.chapterRow}
                                      onPress={() => handleSelectChapter(m, ch)}
                                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                                    >
                                      <View style={styles.chapterInfo}>
                                        <Text style={styles.chapterTitle} numberOfLines={1}>{ch.title}</Text>
                                        {mode === 'mention' && (
                                          <Text style={styles.mentionPathSmall}>{chPath}</Text>
                                        )}
                                      </View>
                                      <Text style={styles.chapterWords}>{ch.word_count} 字</Text>
                                    </TouchableOpacity>
                                  );})}
                                  {hasMore && (
                                    <TouchableOpacity accessibilityRole="button"
                                      style={styles.loadMoreBtn}
                                      onPress={() => handleLoadMore(m.id)}
                                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                                    >
                                      <Text style={styles.loadMoreText}>
                                        加载更多（{allChapters.length - visibleCount} 章未显示）
                                      </Text>
                                    </TouchableOpacity>
                                  )}
                                </>
                              );
                            })()}
                          </View>
                        )}
                  </View>
                );})}
              </ScrollView>
            )
          ) : (
            /* 素材文件 Tab */
            loadingFiles ? (
              <SkeletonList count={4} lines={1} />
            ) : Object.keys(filesMap).length === 0 ? (
              <EmptyState
                icon={<Icon name="attach" size={48} color={colors.textTertiary} />}
                title="还没有素材文件"
                description="去素材页添加你的第一个素材文件"
              />
            ) : (
              <ScrollView style={styles.listContainer}>
                {manuscripts.map((m, mIndex) => {
                  const files = filesMap[m.id];
                  if (!files || files.length === 0) return null;
                  const filteredFiles = debouncedQuery.trim()
                    ? files.filter((f) => f.file_name.toLowerCase().includes(debouncedQuery.toLowerCase()))
                    : files;
                  if (filteredFiles.length === 0) return null;
                  const isFilesExpanded = filesExpandedIds.has(m.id);
                  return (
                    <View key={m.id}>
                      <TouchableOpacity accessibilityRole="button"
                        style={styles.manuscriptRow}
                        onPress={() => handleToggleFilesExpand(m.id)}
                        activeOpacity={0.8}
                        hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                      >
                        <View style={styles.manuscriptInfo}>
                          <Text style={styles.manuscriptTitle}>{m.title}</Text>
                          {mode === 'mention' && (
                            <Text style={styles.mentionPath}>{buildMentionPath(mIndex)}</Text>
                          )}
                        </View>
                        <Text style={styles.chevron}>
                          {isFilesExpanded ? '▼' : '▶'}
                        </Text>
                      </TouchableOpacity>
                      {isFilesExpanded && filteredFiles.map((f, fIndex) => {
                        const fPath = buildMentionPath(mIndex, 'file', fIndex);
                        return (
                        <TouchableOpacity accessibilityRole="button"
                          key={f.id}
                          style={styles.chapterRow}
                          onPress={() => handleSelectFile(f)}
                          hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                        >
                          <View style={styles.chapterInfo}>
                            <Text style={styles.chapterTitle} numberOfLines={1}>{f.file_name}</Text>
                            {mode === 'mention' && (
                              <Text style={styles.mentionPathSmall}>{fPath}</Text>
                            )}
                          </View>
                          <Text style={styles.chapterWords}>{f.file_role}</Text>
                        </TouchableOpacity>
                      );})}
                    </View>
                  );
                })}
              </ScrollView>
            )
          )}

          <TouchableOpacity accessibilityRole="button" style={styles.cancelBtn} onPress={onClose} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
            <Text style={styles.cancelText}>取消</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlayStrong,
      justifyContent: 'flex-end',
    },
    bottomSheet: {
      backgroundColor: colors.bgCard,
      borderTopLeftRadius: radius.xxl,
      borderTopRightRadius: radius.xxl,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl - spacing.md,
      maxHeight: '75%',
    },
    handle: {
      width: spacing.xxxl,
      height: spacing.sm,
      borderRadius: spacing.xs,
      backgroundColor: colors.bgMuted,
      alignSelf: 'center',
      marginBottom: spacing.base,
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    subtitle: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: spacing.md,
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: spacing.lg,
      marginBottom: spacing.base,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl,
      gap: spacing.md,
    },
    searchIcon: {
      fontSize: 16,
    },
    searchInput: {
      flex: 1,
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
    },
    searchClear: {
      fontSize: 16,
      color: colors.textDisabled,
      paddingHorizontal: spacing.sm,
    },
    listContainer: {
      maxHeight: 400,
    },
    manuscriptRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md + spacing.sm2,
      borderBottomWidth: 1,
      borderBottomColor: colors.bgSubtle,
    },
    manuscriptInfo: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md2,
    },
    manuscriptTitle: {
      fontSize: 15,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    mentionPath: {
      fontSize: typography.sm.fontSize,
      color: colors.brand,
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.sm2,
      paddingVertical: 1,
      borderRadius: radius.sm,
      overflow: 'hidden',
    },
    mentionPathSmall: {
      fontSize: typography.xs.fontSize,
      color: colors.brand,
      marginLeft: spacing.sm,
    },
    manuscriptGenre: {
      fontSize: typography.md.fontSize,
      color: colors.brand,
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.sm2,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      overflow: 'hidden',
    },
    chevron: {
      fontSize: 10,
      color: colors.textDisabled,
      marginLeft: spacing.md,
    },
    selectAllBtn: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md2,
      backgroundColor: colors.bgSubtle,
    },
    selectAllText: {
      fontSize: typography.md.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
    chapterList: {
      backgroundColor: colors.bgSubtle,
    },
    noChapters: {
      padding: spacing.lg,
      fontSize: typography.md.fontSize,
      color: colors.textDisabled,
      textAlign: 'center',
    },
    chapterRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.xxl - spacing.md,
      paddingVertical: spacing.base,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    chapterInfo: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
    },
    chapterTitle: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
    },
    chapterWords: {
      fontSize: typography.md.fontSize,
      color: colors.textDisabled,
    },
    loadMoreBtn: {
      paddingVertical: spacing.base,
      alignItems: 'center',
      backgroundColor: colors.bgSubtle,
    },
    loadMoreText: {
      fontSize: typography.md.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
    emptyState: {
      padding: spacing.xxxl - spacing.md,
      alignItems: 'center',
    },
    emptyText: {
      fontSize: 15,
      color: colors.textTertiary,
      marginBottom: spacing.sm,
    },
    emptyHint: {
      fontSize: typography.md.fontSize,
      color: colors.textDisabled,
    },
    tabBar: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginHorizontal: spacing.lg,
      marginBottom: spacing.base,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl,
      padding: spacing.sm2,
      gap: spacing.sm2,
    },
    tabBtn: {
      flex: 1,
      paddingVertical: spacing.md,
      borderRadius: radius.lg,
      alignItems: 'center',
    },
    tabBtnActive: {
      backgroundColor: colors.bgCard,
      ...shadows.card,
      elevation: 2,
    },
    tabText: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      fontWeight: '500',
    },
    tabTextActive: {
      color: colors.textPrimary,
      fontWeight: '600',
    },
    cancelBtn: {
      marginHorizontal: spacing.lg,
      marginTop: spacing.base,
      paddingVertical: spacing.md + spacing.sm2,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl,
      alignItems: 'center',
    },
    cancelText: {
      fontSize: 15,
      color: colors.textSecondary,
      fontWeight: '500',
    },
  });
}
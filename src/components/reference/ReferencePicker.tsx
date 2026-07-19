import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { listManuscripts, listChapters } from '@/db/dao/basic-dao';
import type { Manuscript, Chapter, RefType } from '@/types/db';
import { EmptyState } from '@/components/shared/EmptyState';
import { colors, spacing, radius, typography } from '@/config/theme';
import { UI_LIMITS } from '@/config/shared-constants';

interface ReferencePickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (refType: RefType, refId: string, title: string) => void;
}

export function ReferencePicker({ visible, onClose, onSelect }: ReferencePickerProps) {
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [chaptersMap, setChaptersMap] = useState<Record<string, Chapter[]>>({});
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [visibleCountMap, setVisibleCountMap] = useState<Record<string, number>>({});
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    }
  }, [visible]);

  const loadManuscripts = async () => {
    const list = await listManuscripts();
    setManuscripts(list);
  };

  const handleToggleExpand = async (manuscriptId: string) => {
    if (expandedId === manuscriptId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(manuscriptId);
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
    onSelect('manuscript', manuscript.id, manuscript.title);
    onClose();
  };

  const handleSelectChapter = (manuscript: Manuscript, chapter: Chapter) => {
    onSelect('chapter', chapter.id, `${manuscript.title} · ${chapter.title}`);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          style={styles.bottomSheet}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>选择引用</Text>
          <Text style={styles.subtitle}>选择要分析的作品或章节</Text>

          <View style={styles.searchContainer}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="搜索章节标题..."
              placeholderTextColor={colors.textDisabled}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Text style={styles.searchClear}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {manuscripts.length === 0 ? (
            <EmptyState
              icon="📚"
              title="还没有作品"
              description="去书架页创建你的第一部作品"
            />
          ) : (
            <ScrollView style={styles.listContainer}>
              {manuscripts.map((m) => (
                <View key={m.id}>
                  <TouchableOpacity
                    style={styles.manuscriptRow}
                    onPress={() => handleToggleExpand(m.id)}
                  >
                    <View style={styles.manuscriptInfo}>
                      <Text style={styles.manuscriptTitle}>{m.title}</Text>
                      {m.genre ? (
                        <Text style={styles.manuscriptGenre}>{m.genre}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.chevron}>
                      {expandedId === m.id ? '▼' : '▶'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.selectAllBtn}
                    onPress={() => handleSelectManuscript(m)}
                  >
                    <Text style={styles.selectAllText}>引用整本书</Text>
                  </TouchableOpacity>

                  {expandedId === m.id && (
                        <View style={styles.chapterList}>
                          {loadingChapters ? (
                            <ActivityIndicator style={styles.loader} color={colors.brand} />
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
                                {visibleChapters.map((ch) => (
                                  <TouchableOpacity
                                    key={ch.id}
                                    style={styles.chapterRow}
                                    onPress={() => handleSelectChapter(m, ch)}
                                  >
                                    <Text style={styles.chapterTitle} numberOfLines={1}>{ch.title}</Text>
                                    <Text style={styles.chapterWords}>{ch.word_count} 字</Text>
                                  </TouchableOpacity>
                                ))}
                                {hasMore && (
                                  <TouchableOpacity
                                    style={styles.loadMoreBtn}
                                    onPress={() => handleLoadMore(m.id)}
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
              ))}
            </ScrollView>
          )}

          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>取消</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  loader: {
    padding: spacing.lg,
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
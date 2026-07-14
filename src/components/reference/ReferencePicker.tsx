import { useEffect, useState, useMemo } from 'react';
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
      setLoadingChapters(false);
    }
  };

  const filteredChapters = useMemo(() => {
    if (!searchQuery.trim()) return chaptersMap;
    const query = searchQuery.toLowerCase();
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
  }, [chaptersMap, searchQuery]);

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
              placeholderTextColor="#9ca3af"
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
                            <ActivityIndicator style={styles.loader} color="#6366f1" />
                          ) : (() => {
                            const chapters = searchQuery.trim()
                              ? filteredChapters[m.id]
                              : chaptersMap[m.id];
                            if (!chapters || chapters.length === 0) {
                              return (
                                <Text style={styles.noChapters}>
                                  {searchQuery.trim() ? '未找到匹配章节' : '暂无章节'}
                                </Text>
                              );
                            }
                            return chapters.map((ch) => (
                              <TouchableOpacity
                                key={ch.id}
                                style={styles.chapterRow}
                                onPress={() => handleSelectChapter(m, ch)}
                              >
                                <Text style={styles.chapterTitle}>{ch.title}</Text>
                                <Text style={styles.chapterWords}>{ch.word_count} 字</Text>
                              </TouchableOpacity>
                            ));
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
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingBottom: 24,
    maxHeight: '75%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e5e7eb',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 8,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    gap: 8,
  },
  searchIcon: {
    fontSize: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#1f2937',
  },
  searchClear: {
    fontSize: 16,
    color: '#9ca3af',
    paddingHorizontal: 4,
  },
  listContainer: {
    maxHeight: 400,
  },
  manuscriptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  manuscriptInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  manuscriptTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1f2937',
  },
  manuscriptGenre: {
    fontSize: 12,
    color: '#6366f1',
    backgroundColor: '#eef2ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  chevron: {
    fontSize: 10,
    color: '#9ca3af',
    marginLeft: 8,
  },
  selectAllBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f9fafb',
  },
  selectAllText: {
    fontSize: 13,
    color: '#6366f1',
    fontWeight: '500',
  },
  chapterList: {
    backgroundColor: '#fafafa',
  },
  loader: {
    padding: 16,
  },
  noChapters: {
    padding: 16,
    fontSize: 13,
    color: '#9ca3af',
    textAlign: 'center',
  },
  chapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  chapterTitle: {
    fontSize: 14,
    color: '#374151',
  },
  chapterWords: {
    fontSize: 12,
    color: '#9ca3af',
  },
  emptyState: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#6b7280',
    marginBottom: 4,
  },
  emptyHint: {
    fontSize: 13,
    color: '#9ca3af',
  },
  cancelBtn: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 14,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
});
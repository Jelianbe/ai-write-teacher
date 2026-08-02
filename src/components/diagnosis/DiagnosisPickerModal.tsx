import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { listManuscripts, listChapters } from '@/db/dao/basic-dao';
import type { Manuscript, Chapter } from '@/types/db';
import { UI_LIMITS } from '@/config/shared-constants';

const PICKER_TEXT = {
  title: '选择要诊断的章节',
  subtitle: '选择一个章节进行写作分析',
  emptyText: '还没有作品',
  emptyLink: '去书架创建 →',
  noChapters: '暂无章节',
  cancel: '取消',
  alertTitle: '内容太短',
  alertMessage: '章节内容少于 100 字，请先编辑章节',
};

const PICKER_LAYOUT = {
  handleWidth: 40,
  handleHeight: 4,
  modalMaxHeight: '75%' as const,
  listMaxHeight: 400,
  wordThreshold: 100,
};

interface DiagnosisPickerModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function DiagnosisPickerModal({ visible, onClose }: DiagnosisPickerModalProps) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const router = useRouter();
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [chaptersMap, setChaptersMap] = useState<Record<string, Chapter[]>>({});
  const [visibleCountMap, setVisibleCountMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (visible) {
      loadManuscriptsForDiagnosis();
    }
  }, [visible]);

  const loadManuscriptsForDiagnosis = async () => {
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
      const chapters = await listChapters(manuscriptId);
      setChaptersMap((prev) => ({ ...prev, [manuscriptId]: chapters }));
      setVisibleCountMap((prev) => ({ ...prev, [manuscriptId]: UI_LIMITS.CHAPTER_LIST_INITIAL }));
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

  const handleStartDiagnosis = async (manuscriptId: string, chapter: Chapter) => {
    onClose();

    if (chapter.content.trim().length < PICKER_LAYOUT.wordThreshold) {
      Alert.alert(PICKER_TEXT.alertTitle, PICKER_TEXT.alertMessage);
      return;
    }

    router.push({
      pathname: '/chat',
      params: {
        startDiagnosis: 'true',
        chapterId: chapter.id,
        manuscriptId,
      },
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity accessibilityRole="button"
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity accessibilityRole="button"
          style={[styles.modalContent, { paddingBottom: Math.max(spacing.xl, insets.bottom) }]}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>{PICKER_TEXT.title}</Text>
          <Text style={styles.modalSubtitle}>{PICKER_TEXT.subtitle}</Text>

          {manuscripts.length === 0 ? (
            <View style={styles.modalEmpty}>
              <Text style={styles.modalEmptyText}>{PICKER_TEXT.emptyText}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => { onClose(); router.push('/bookshelf'); }}>
                <Text style={styles.modalEmptyLink}>{PICKER_TEXT.emptyLink}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView style={styles.modalList}>
              {manuscripts.map((m) => (
                <View key={m.id}>
                  <TouchableOpacity accessibilityRole="button"
                    style={styles.modalManuscriptRow}
                    onPress={() => handleToggleExpand(m.id)}
                  >
                    <Text style={styles.modalManuscriptTitle}>{m.title}</Text>
                    <Text style={styles.modalChevron}>{expandedId === m.id ? '▼' : '▶'}</Text>
                  </TouchableOpacity>

                  {expandedId === m.id && (
                    <View style={styles.modalChapterList}>
                      {chaptersMap[m.id]?.length === 0 ? (
                        <Text style={styles.modalNoChapters}>{PICKER_TEXT.noChapters}</Text>
                      ) : (
                        (() => {
                          const allChapters = chaptersMap[m.id] || [];
                          const visibleCount = Math.min(
                            allChapters.length,
                            visibleCountMap[m.id] || UI_LIMITS.CHAPTER_LIST_INITIAL
                          );
                          const visibleChapters = allChapters.slice(0, visibleCount);
                          const hasMore = visibleCount < allChapters.length;
                          return (
                            <>
                              {visibleChapters.map((ch) => (
                                <TouchableOpacity accessibilityRole="button"
                                  key={ch.id}
                                  style={styles.modalChapterRow}
                                  onPress={() => handleStartDiagnosis(m.id, ch)}
                                  hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
                                >
                                  <View style={styles.modalChapterInfo}>
                                    <Text style={styles.modalChapterTitle} numberOfLines={1}>{ch.title}</Text>
                                    <Text style={styles.modalChapterWords}>{ch.word_count} 字</Text>
                                  </View>
                                  <Text style={styles.modalChapterArrow}>›</Text>
                                </TouchableOpacity>
                              ))}
                              {hasMore && (
                                <TouchableOpacity accessibilityRole="button"
                                  style={styles.modalLoadMoreBtn}
                                  onPress={() => handleLoadMore(m.id)}
                                >
                                  <Text style={styles.modalLoadMoreText}>
                                    加载更多（{allChapters.length - visibleCount} 章未显示）
                                  </Text>
                                </TouchableOpacity>
                              )}
                            </>
                          );
                        })()
                      )}
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          )}

          <TouchableOpacity accessibilityRole="button" style={styles.modalCancelBtn} onPress={onClose} hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}>
            <Text style={styles.modalCancelText}>{PICKER_TEXT.cancel}</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlayStrong,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    maxHeight: PICKER_LAYOUT.modalMaxHeight,
  },
  modalHandle: {
    width: PICKER_LAYOUT.handleWidth,
    height: PICKER_LAYOUT.handleHeight,
    borderRadius: radius.xs,
    backgroundColor: colors.borderSolid,
    alignSelf: 'center',
    marginBottom: spacing.base,
  },
  modalTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  modalSubtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  modalList: {
    maxHeight: PICKER_LAYOUT.listMaxHeight,
    paddingHorizontal: spacing.lg,
  },
  modalManuscriptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xl2,
    borderBottomWidth: 1,
    borderBottomColor: colors.bgTint,
  },
  modalManuscriptTitle: {
    fontSize: typography.bodyBase.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  modalChevron: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  modalChapterList: {
    backgroundColor: colors.bgSoftest,
    paddingLeft: spacing.lg,
  },
  modalNoChapters: {
    padding: spacing.lg,
    fontSize: typography.headingXs.fontSize,
    color: colors.textDisabled,
  },
  modalChapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSolid,
  },
  modalChapterInfo: {
    flex: 1,
  },
  modalChapterTitle: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  modalChapterWords: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  modalChapterArrow: {
    fontSize: typography.xl.fontSize,
    color: colors.brand,
  },
  modalLoadMoreBtn: {
    paddingVertical: spacing.base,
    alignItems: 'center',
  },
  modalLoadMoreText: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  modalEmpty: {
    padding: spacing.xxl,
    alignItems: 'center',
  },
  modalEmptyText: {
    fontSize: typography.bodyBase.fontSize,
    color: colors.textTertiary,
    marginBottom: spacing.md,
  },
  modalEmptyLink: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  modalCancelBtn: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.base,
    paddingVertical: spacing.xl2,
    backgroundColor: colors.bgTint,
    borderRadius: radius.xl,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: typography.bodyBase.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  });
}

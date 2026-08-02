import { useEffect, useState, useCallback, useMemo } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChatStore } from '@/store/chat-store';
import { useBookStore } from '@/store/book-store';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { ProgressCard } from '@/components/profile/ProgressCard';
import { getProgressSummary } from '@/services/progress-service';
import type { ProgressSummary } from '@/services/progress-service';
import { createManuscript } from '@/db/dao/basic-dao';
import { EmptyState } from '@/components/shared/EmptyState';
import { SkeletonList } from '@/components/shared/Skeleton';
import { perf } from '@/services/performance';
import { logWarn } from '@/services/error-logger';
import { colors, spacing, radius, typography } from '@/config/theme';
import { formatWordCount, AVATAR_COLORS } from '@/config/shared-constants';
import { Icon } from '@/components/shared/Icon';
import { showToast } from '@/store/toast-store';

/** 书架页文案 */
const SHELF_TEXT = {
  navbarTitle: '书架',
  searchHint: '搜索功能即将上线',
  emptyTitle: '还没有作品',
  emptyDesc: '点击「新建」创建你的第一部作品，或导入已有文件开始写作之旅',
  emptyCta: '新建作品',
  uncategorized: '未分类',
  alertTitle: '提示',
  alertInputRequired: '请输入作品标题',
  alertFailure: '失败',
  alertCreateFailed: '创建失败',
  modalTitle: '新建作品',
  modalLabelTitle: '标题',
  modalLabelDesc: '简介',
  modalLabelGenre: '类型',
  modalCancel: '取消',
  modalCreate: '创建',
  placeholderTitle: '输入作品标题',
  placeholderDesc: '一句话介绍你的作品',
  placeholderGenre: '如：奇幻、都市、言情',
} as const;

/** 书架页格式化辅助 */
function formatChapterCount(n: number): string {
  return `${n}章`;
}
function formatChapterDiagnosed(n: number): string {
  return `${n}章已诊断`;
}

/** 作品卡片图标背景色轮换（复用 AVATAR_COLORS 前 3 项） */
const BOOK_ICON_STYLES = [
  { backgroundColor: AVATAR_COLORS[0] },
  { backgroundColor: AVATAR_COLORS[1] },
  { backgroundColor: AVATAR_COLORS[2] },
] as const;

export default function BookshelfPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { action } = useLocalSearchParams<{ action?: string }>();
  const { currentSessionId } = useChatStore();
  const {
    manuscripts,
    loadManuscripts,
    addManuscript,
    chaptersCache,
    version,
  } = useBookStore();
  const [progress, setProgress] = useState<ProgressSummary | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newGenre, setNewGenre] = useState('');
  const [loading, setLoading] = useState(true);

  const containerPaddingTop = useMemo(
    () => insets.top + spacing.lg,
    [insets.top]
  );

  // 初次挂载加载（currentSessionId 从 store 实时读取，避免依赖变化导致重复加载）
  useEffect(() => {
    loadBookshelfData();
    if (action === 'create') {
      setShowCreateModal(true);
    }
  }, []);

  // 每次页面获得焦点时刷新（覆盖从 project-settings 返回等场景）
  // skipFirst=true 避免挂载时与 useEffect 双重触发导致屏闪
  useFocusRefresh(() => {
    loadBookshelfData();
  }, [version], true);

  const loadBookshelfData = useCallback(async () => {
    const perfMark = 'bookshelf:loadAll';
    perf.mark(perfMark);
    setLoading(true);
    try {
      await loadManuscripts();
      const sessionId = useChatStore.getState().currentSessionId;
      if (sessionId) {
        const summary = await getProgressSummary(sessionId);
        setProgress(summary);
      }
    } catch (e) {
      logWarn('[bookshelf] 加载书架数据失败', {
        context: { error: e instanceof Error ? e.message : 'unknown' },
      });
    } finally {
      setLoading(false);
      perf.measure('bookshelf:loadAll', perfMark);
    }
  }, [loadManuscripts]);

  const handleProgressPress = () => {
    if (!currentSessionId) return;
    router.push({ pathname: '/progress-detail', params: { sessionId: currentSessionId } });
  };

  const handleCreateManuscript = async () => {
    if (!newTitle.trim()) {
      Alert.alert(SHELF_TEXT.alertTitle, SHELF_TEXT.alertInputRequired);
      return;
    }
    try {
      const id = await createManuscript({
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
        genre: newGenre.trim() || undefined,
      });
      // 乐观推入 store 缓存，避免全量刷新
      addManuscript({
        id,
        title: newTitle.trim(),
        description: newDescription.trim() || '',
        genre: newGenre.trim() || '',
        language: '中文',
        status: 'active',
        sort_order: 0,
        created_at: Date.now() / 1000,
        updated_at: Date.now() / 1000,
      });
      setShowCreateModal(false);
      setNewTitle('');
      setNewDescription('');
      setNewGenre('');
    } catch (e) {
      Alert.alert(SHELF_TEXT.alertFailure, e instanceof Error ? e.message : SHELF_TEXT.alertCreateFailed);
    }
  };

  const handleManuscriptPress = (manuscript: typeof manuscripts[number]) => {
    router.push({
      pathname: '/manuscript-detail',
      params: { manuscriptId: manuscript.id, title: manuscript.title },
    });
  };


  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: containerPaddingTop }]}>
      {/* Navbar: 搜索 + 标题 + 新建 */}
      <View style={styles.navbar}>
        <TouchableOpacity accessibilityRole="button"
          style={styles.navbarBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={() => showToast(SHELF_TEXT.searchHint, 'info')}
        >
          <Icon name="search" size={18} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.navbarTitle}>{SHELF_TEXT.navbarTitle}</Text>
        <TouchableOpacity accessibilityRole="button"
          style={styles.navbarAddBtn}
          onPress={() => setShowCreateModal(true)}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.navbarAddIcon}>+</Text>
        </TouchableOpacity>
      </View>

      {progress ? (
        <ProgressCard summary={progress} onPress={handleProgressPress} />
      ) : null}

      {loading ? (
        <SkeletonList count={4} />
      ) : manuscripts.length === 0 ? (
        <EmptyState
          icon={<Icon name="library" size={48} color={colors.textTertiary} />}
          title={SHELF_TEXT.emptyTitle}
          description={SHELF_TEXT.emptyDesc}
          ctaText={SHELF_TEXT.emptyCta}
          onCtaPress={() => setShowCreateModal(true)}
        />
      ) : (
        manuscripts.map((m, i) => {
          const msChapters = chaptersCache[m.id] || [];
          const chapterCount = msChapters.length || 0;
          const totalWords = msChapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0);
          const diagnosedCount = msChapters.filter((ch) => ch.last_diagnosed_at !== null).length;

          return (
            <TouchableOpacity accessibilityRole="button"
              key={m.id}
              style={styles.manuscriptCard}
              onPress={() => handleManuscriptPress(m)}
              activeOpacity={0.7}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.cardIcon, BOOK_ICON_STYLES[i % BOOK_ICON_STYLES.length]]}>
                  <Icon name="book" size={16} color={colors.textOnBrand} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.manuscriptTitle} numberOfLines={1}>{m.title}</Text>
                  <Text style={styles.manuscriptDesc}>{m.genre || SHELF_TEXT.uncategorized}</Text>
                </View>
              </View>
              <View style={styles.cardDivider} />
              <View style={styles.cardStats}>
                <Text style={styles.cardStatsText}>{formatChapterCount(chapterCount)}</Text>
                <Text style={styles.cardStatsDot}>·</Text>
                <Text style={styles.cardStatsText}>
                  {formatWordCount(totalWords)}
                </Text>
                {diagnosedCount > 0 && (
                  <>
                    <Text style={styles.cardStatsDot}>·</Text>
                    <Text style={[styles.cardStatsText, styles.cardStatsHighlight]}>
                      {formatChapterDiagnosed(diagnosedCount)}
                    </Text>
                  </>
                )}
              </View>
            </TouchableOpacity>
          );
        }))}

      <Modal
        visible={showCreateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{SHELF_TEXT.modalTitle}</Text>

            <Text style={styles.inputLabel}>{SHELF_TEXT.modalLabelTitle}</Text>
            <TextInput
              accessibilityLabel="作品标题"
              accessibilityHint="输入新作品的标题"
              style={styles.textInput}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder={SHELF_TEXT.placeholderTitle}
              placeholderTextColor={colors.textDisabled}
              autoFocus
            />

            <Text style={styles.inputLabel}>{SHELF_TEXT.modalLabelDesc}</Text>
            <TextInput
              accessibilityLabel="作品简介"
              accessibilityHint="输入新作品的简介描述"
              style={[styles.textInput, styles.textArea]}
              value={newDescription}
              onChangeText={setNewDescription}
              placeholder={SHELF_TEXT.placeholderDesc}
              placeholderTextColor={colors.textDisabled}
              multiline
              numberOfLines={3}
            />

            <Text style={styles.inputLabel}>{SHELF_TEXT.modalLabelGenre}</Text>
            <TextInput
              accessibilityLabel="作品体裁"
              accessibilityHint="输入作品的体裁类型"
              style={styles.textInput}
              value={newGenre}
              onChangeText={setNewGenre}
              placeholder={SHELF_TEXT.placeholderGenre}
              placeholderTextColor={colors.textDisabled}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setShowCreateModal(false)}
              >
                <Text style={styles.modalBtnCancelText}>{SHELF_TEXT.modalCancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnConfirm]}
                onPress={handleCreateManuscript}
              >
                <Text style={styles.modalBtnConfirmText}>{SHELF_TEXT.modalCreate}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: spacing.lg,
    backgroundColor: colors.bgApp,
    paddingBottom: spacing.xxl,
  },

  // ── Navbar ──
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.md,
    marginBottom: spacing.lg,
  },
  navbarBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  navbarSearchIcon: {
    fontSize: 18,
  },
  navbarTitle: {
    fontSize: typography.headingSm.fontSize,
    fontWeight: typography.headingSm.fontWeight,
    lineHeight: typography.headingSm.lineHeight,
    color: colors.textPrimary,
  },
  navbarAddBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.base,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  navbarAddIcon: {
    fontSize: 18,
    color: colors.textOnBrand,
    fontWeight: '600',
  },

  // ── 作品卡片 ──
  manuscriptCard: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg2,
    marginBottom: spacing.base,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.base,
  },
  cardIcon: {
    width: spacing.xxl,
    height: spacing.xxl,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconPurple: {
    backgroundColor: AVATAR_COLORS[0],
  },
  iconBlue: {
    backgroundColor: AVATAR_COLORS[1],
  },
  iconGreen: {
    backgroundColor: AVATAR_COLORS[2],
  },
  cardIconText: {
    fontSize: 16,
  },
  cardInfo: {
    flex: 1,
    minWidth: 0,
  },
  manuscriptTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    lineHeight: typography.headingXs.lineHeight,
    color: colors.textPrimary,
  },
  manuscriptDesc: {
    fontSize: typography.md.fontSize,
    lineHeight: typography.md.lineHeight,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  cardDivider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.base,
  },
  cardStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardStatsText: {
    fontSize: typography.sm.fontSize,
    lineHeight: typography.sm.lineHeight,
    color: colors.textTertiary,
  },
  cardStatsDot: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
  },
  cardStatsHighlight: {
    color: colors.success,
    fontWeight: '500',
  },

  // ── 新建弹窗 ──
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
    fontSize: typography.headingSm.fontSize,
    fontWeight: typography.headingSm.fontWeight,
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
    borderColor: colors.border,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.bgSubtle,
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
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
    color: colors.textPrimary,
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
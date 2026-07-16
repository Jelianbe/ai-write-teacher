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
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useChatStore } from '@/store/chat-store';
import { useBookStore } from '@/store/book-store';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { ProgressCard } from '@/components/profile/ProgressCard';
import { getProgressSummary } from '@/services/progress-service';
import type { ProgressSummary } from '@/services/progress-service';
import { createManuscript } from '@/db/dao/basic-dao';
import { EmptyState } from '@/components/shared/EmptyState';
import { perf } from '@/services/performance';
import { colors, spacing, radius, typography } from '@/config/theme';

export default function BookshelfPage() {
  const router = useRouter();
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

  // 初次挂载加载
  useEffect(() => {
    loadBookshelfData();
  }, [currentSessionId]);

  // 每次页面获得焦点时刷新（覆盖从 create-project / project-settings 返回等场景）
  useFocusRefresh(() => {
    loadBookshelfData();
  }, [currentSessionId, version]);

  const loadBookshelfData = useCallback(async () => {
    const perfMark = 'bookshelf:loadAll';
    perf.mark(perfMark);
    setLoading(true);
    try {
      await loadManuscripts();
      if (currentSessionId) {
        const summary = await getProgressSummary(currentSessionId);
        setProgress(summary);
      }
    } catch (e) {
      console.warn('书架数据加载失败', e);
    } finally {
      setLoading(false);
      perf.measure('bookshelf:loadAll', perfMark);
    }
  }, [currentSessionId, loadManuscripts]);

  const handleProgressPress = () => {
    if (!currentSessionId) return;
    router.push({ pathname: '/progress-detail', params: { sessionId: currentSessionId } });
  };

  const handleCreateManuscript = async () => {
    if (!newTitle.trim()) {
      Alert.alert('提示', '请输入作品标题');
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
      Alert.alert('失败', e instanceof Error ? e.message : '创建失败');
    }
  };

  const handleManuscriptPress = (manuscript: typeof manuscripts[number]) => {
    router.push({
      pathname: '/manuscript-detail',
      params: { manuscriptId: manuscript.id, title: manuscript.title },
    });
  };

  // 图标颜色轮换
  const BOOK_ICON_COLORS = [
    styles.iconPurple,
    styles.iconBlue,
    styles.iconGreen,
  ] as const;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Navbar: 搜索 + 标题 + 新建 */}
      <View style={styles.navbar}>
        <TouchableOpacity
          style={styles.navbarBtn}
          activeOpacity={0.7}
          onPress={() => Alert.alert('搜索', '搜索功能即将上线')}
        >
          <Text style={styles.navbarSearchIcon}>🔍</Text>
        </TouchableOpacity>
        <Text style={styles.navbarTitle}>书架</Text>
        <TouchableOpacity
          style={styles.navbarAddBtn}
          onPress={() => router.push('/create-project')}
          activeOpacity={0.7}
        >
          <Text style={styles.navbarAddIcon}>+</Text>
        </TouchableOpacity>
      </View>

      {progress ? (
        <ProgressCard summary={progress} onPress={handleProgressPress} />
      ) : null}

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={colors.brand} />
        </View>
      ) : manuscripts.length === 0 ? (
        <EmptyState
          icon="📚"
          title="还没有作品"
          description="点击「新建」创建你的第一部作品，或导入已有文件开始写作之旅"
          ctaText="新建作品"
          onCtaPress={() => router.push('/create-project')}
        />
      ) : (
        manuscripts.map((m, i) => {
          const msChapters = chaptersCache[m.id] || [];
          const chapterCount = msChapters.length || 0;
          const totalWords = msChapters.reduce((sum, ch) => sum + (ch.word_count || 0), 0);
          const diagnosedCount = msChapters.filter((ch) => ch.last_diagnosed_at !== null).length;

          return (
            <TouchableOpacity
              key={m.id}
              style={styles.manuscriptCard}
              onPress={() => handleManuscriptPress(m)}
              activeOpacity={0.7}
            >
              <View style={styles.cardHeader}>
                <View style={[styles.cardIcon, BOOK_ICON_COLORS[i % BOOK_ICON_COLORS.length]]}>
                  <Text style={styles.cardIconText}>📖</Text>
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.manuscriptTitle} numberOfLines={1}>{m.title}</Text>
                  <Text style={styles.manuscriptDesc}>{m.genre || '未分类'}</Text>
                </View>
              </View>
              <View style={styles.cardDivider} />
              <View style={styles.cardStats}>
                <Text style={styles.cardStatsText}>{chapterCount}章</Text>
                <Text style={styles.cardStatsDot}>·</Text>
                <Text style={styles.cardStatsText}>
                  {totalWords >= 10000
                    ? `${(totalWords / 10000).toFixed(1)}万字`
                    : `${totalWords.toLocaleString()}字`}
                </Text>
                {diagnosedCount > 0 && (
                  <>
                    <Text style={styles.cardStatsDot}>·</Text>
                    <Text style={[styles.cardStatsText, styles.cardStatsHighlight]}>
                      {diagnosedCount}章已诊断
                    </Text>
                  </>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      )}

      <Modal
        visible={showCreateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>新建作品</Text>

            <Text style={styles.inputLabel}>标题</Text>
            <TextInput
              style={styles.textInput}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="输入作品标题"
              placeholderTextColor="#9ca3af"
              autoFocus
            />

            <Text style={styles.inputLabel}>简介</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              value={newDescription}
              onChangeText={setNewDescription}
              placeholder="一句话介绍你的作品"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
            />

            <Text style={styles.inputLabel}>类型</Text>
            <TextInput
              style={styles.textInput}
              value={newGenre}
              onChangeText={setNewGenre}
              placeholder="如：奇幻、都市、言情"
              placeholderTextColor="#9ca3af"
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
                onPress={handleCreateManuscript}
              >
                <Text style={styles.modalBtnConfirmText}>创建</Text>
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
    paddingVertical: spacing.md,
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
    backgroundColor: '#D2CCFF',
  },
  iconBlue: {
    backgroundColor: '#CCE6FF',
  },
  iconGreen: {
    backgroundColor: '#E5EAFF',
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

  // ── 加载 / 空状态 ──
  loadingContainer: {
    padding: spacing.xxxl,
    alignItems: 'center',
  },

  // ── 新建弹窗 ──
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
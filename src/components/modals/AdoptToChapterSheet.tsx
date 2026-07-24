import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { listChapters, adoptContentToChapter } from '@/db/dao/basic-dao';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface ChapterOption {
  id: string;
  title: string;
}

type InsertMode = 'replace' | 'append';

interface AdoptToChapterSheetProps {
  visible: boolean;
  onClose: () => void;
  content: string;
  manuscriptId: string;
  manuscriptTitle: string;
  defaultChapterId?: string;
  onAdopted: () => void;
}

export function AdoptToChapterSheet({
  visible,
  onClose,
  content,
  manuscriptId,
  manuscriptTitle,
  defaultChapterId,
  onAdopted,
}: AdoptToChapterSheetProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [chapters, setChapters] = useState<ChapterOption[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [insertMode, setInsertMode] = useState<InsertMode>('replace');
  const [chapterContent, setChapterContent] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (visible) {
      loadChapters();
    }
  }, [visible, manuscriptId]);

  const loadChapters = async () => {
    const list = await listChapters(manuscriptId);
    const opts = list.map((c) => ({ id: c.id, title: c.title }));
    setChapters(opts);
    const defaultId = defaultChapterId || (opts[0]?.id ?? null);
    setSelectedChapterId(defaultId);
    if (defaultId) {
      const ch = list.find((c) => c.id === defaultId);
      setChapterContent(ch?.content || '');
    }
  };

  const handleSelectChapter = (id: string) => {
    setSelectedChapterId(id);
  };

  const getPreviewContent = (): string => {
    if (insertMode === 'replace') return content;
    return chapterContent ? `${chapterContent}\n\n${content}` : content;
  };

  const handleConfirm = async () => {
    if (!selectedChapterId) {
      Alert.alert('提示', '请选择目标章节');
      return;
    }
    setLoading(true);
    try {
      const newContent = getPreviewContent();
      await adoptContentToChapter(selectedChapterId, newContent);
      onAdopted();
      onClose();
    } catch (e) {
      Alert.alert('采纳失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity accessibilityRole="button"
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity accessibilityRole="button"
          style={styles.bottomSheet}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>采纳到章节</Text>
          <Text style={styles.subtitle}>将 AI 改写保存到《{manuscriptTitle}》</Text>

          {/* 章节选择 */}
          <Text style={styles.fieldLabel}>目标章节</Text>
          <ScrollView style={styles.chapterList} showsVerticalScrollIndicator={false}>
            {chapters.map((ch) => (
              <TouchableOpacity accessibilityRole="radio"
                key={ch.id}
                accessibilityLabel={ch.title}
                accessibilityHint="选择此章节作为采纳目标"
                accessibilityState={{ checked: selectedChapterId === ch.id }}
                style={[
                  styles.chapterItem,
                  selectedChapterId === ch.id && styles.chapterItemActive,
                ]}
                onPress={() => handleSelectChapter(ch.id)}
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              >
                <Text
                  style={[
                    styles.chapterItemText,
                    selectedChapterId === ch.id && styles.chapterItemTextActive,
                  ]}
                >
                  {ch.title}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* 插入方式 */}
          <Text style={styles.fieldLabel}>插入方式</Text>
          <View style={styles.modeRow}>
            <TouchableOpacity accessibilityRole="radio"
              accessibilityLabel="替换全部内容"
              accessibilityHint="用 AI 改写内容替换章节原有内容"
              accessibilityState={{ checked: insertMode === 'replace' }}
              style={[styles.modeChip, insertMode === 'replace' && styles.modeChipActive]}
              onPress={() => setInsertMode('replace')}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            >
              <Text
                style={[
                  styles.modeChipText,
                  insertMode === 'replace' && styles.modeChipTextActive,
                ]}
              >
                替换全部
              </Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="radio"
              accessibilityLabel="追加到末尾"
              accessibilityHint="将 AI 改写内容追加到章节末尾"
              accessibilityState={{ checked: insertMode === 'append' }}
              style={[styles.modeChip, insertMode === 'append' && styles.modeChipActive]}
              onPress={() => setInsertMode('append')}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            >
              <Text
                style={[
                  styles.modeChipText,
                  insertMode === 'append' && styles.modeChipTextActive,
                ]}
              >
                追加到末尾
              </Text>
            </TouchableOpacity>
          </View>

          {/* 预览 */}
          <Text style={styles.fieldLabel}>预览</Text>
          <ScrollView style={styles.previewBox}>
            <Text style={styles.previewText} numberOfLines={6}>
              {getPreviewContent()}
            </Text>
          </ScrollView>

          {/* 操作按钮 */}
          <View style={styles.actionRow}>
            <TouchableOpacity accessibilityRole="button" style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
              onPress={handleConfirm}
              disabled={loading}
            >
              <Text style={styles.confirmText}>
                {loading ? '保存中...' : '确认采纳'}
              </Text>
            </TouchableOpacity>
          </View>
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
    backgroundColor: colors.bgApp,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    maxHeight: '80%',
  },
  handle: {
    width: spacing.xxxl,
    height: 4,
    borderRadius: radius.xs,
    backgroundColor: colors.borderSolid,
    alignSelf: 'center',
    marginBottom: spacing.base,
  },
  title: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  fieldLabel: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
    marginBottom: spacing.md,
    marginTop: spacing.md,
  },
  chapterList: {
    maxHeight: 120,
  },
  chapterItem: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.bgSoftest,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  chapterItemActive: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },
  chapterItemText: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
  },
  chapterItemTextActive: {
    fontWeight: '600',
    color: colors.brand,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  modeChip: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.bgSoftest,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: 'center',
  },
  modeChipActive: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
  },
  modeChipText: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
  },
  modeChipTextActive: {
    color: colors.brand,
    fontWeight: '600',
  },
  previewBox: {
    maxHeight: 100,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  previewText: {
    fontSize: typography.sm.fontSize,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.base,
    marginTop: spacing.lg2,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: colors.bgTint,
    borderRadius: radius.xl,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: typography.lg.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 14,
    backgroundColor: colors.brand,
    borderRadius: radius.xl,
    alignItems: 'center',
  },
  confirmBtnDisabled: {
    opacity: 0.6,
  },
  confirmText: {
    fontSize: typography.lg.fontSize,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
  });
}
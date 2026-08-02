import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { pickDocument, readFileContent, parseDocument } from '@/services/file-parser';
import { listChapters, createChaptersBatch } from '@/db/dao/basic-dao';
import { ImportSuccessSheet } from '@/components/reference/ImportSuccessSheet';
import { EmptyState } from '@/components/shared/EmptyState';
import { colors, spacing, radius, typography, iconSize } from '@/config/theme';

interface ParsedChapter {
  title: string;
  content: string;
  exists: boolean;
}

export default function ImportConfirmPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { manuscriptId, manuscriptTitle } = useLocalSearchParams<{ manuscriptId: string; manuscriptTitle: string }>();
  const [parsedChapters, setParsedChapters] = useState<ParsedChapter[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedChapters, setSelectedChapters] = useState<Set<number>>(new Set());
  const [showSuccessSheet, setShowSuccessSheet] = useState(false);
  const [importedCount, setImportedCount] = useState(0);

  const containerPaddingTop = useMemo(
    () => insets.top,
    [insets.top]
  );

  useEffect(() => {
    if (!manuscriptId) {
      router.back();
    }
  }, [manuscriptId, router]);

  const loadExistingChapters = async (): Promise<Set<string>> => {
    if (!manuscriptId) return new Set();
    const chapters = await listChapters(manuscriptId);
    return new Set(chapters.map(c => c.title.trim()));
  };

  const handlePickFile = async () => {
    try {
      setLoading(true);
      const result = await pickDocument();
      if (!result || result.canceled) {
        setLoading(false);
        return;
      }
      const doc = result.assets?.[0];
      if (!doc || !doc.uri) {
        throw new Error('文件读取失败');
      }
      const content = await readFileContent(doc.uri);
      await processContent(content, doc.name);
    } catch (err) {
      Alert.alert('错误', err instanceof Error ? err.message : '文件处理失败');
    } finally {
      setLoading(false);
    }
  };

  const processContent = async (content: string, fileName: string) => {
    const existingTitles = await loadExistingChapters();
    const parsed = parseDocument(content, fileName);
    const chapters: ParsedChapter[] = parsed.chapters.map(ch => ({
      title: ch.title,
      content: ch.content,
      exists: existingTitles.has(ch.title.trim()),
    }));
    setParsedChapters(chapters);
    const newIndices = chapters.map((ch, i) => ch.exists ? -1 : i).filter(i => i !== -1);
    setSelectedChapters(new Set(newIndices));
  };

  const handleToggleSelect = (index: number) => {
    const chapter = parsedChapters[index];
    if (chapter.exists) return;
    setSelectedChapters(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const newIndices = parsedChapters.map((ch, i) => ch.exists ? -1 : i).filter(i => i !== -1);
    setSelectedChapters(new Set(newIndices));
  };

  const handleDeselectAll = () => {
    setSelectedChapters(new Set());
  };

  const handleConfirm = async () => {
    if (selectedChapters.size === 0) {
      Alert.alert('提示', '请至少选择一个章节');
      return;
    }
    if (!manuscriptId) return;

    setLoading(true);
    try {
      const chaptersToImport = Array.from(selectedChapters)
        .sort((a, b) => a - b)
        .map(i => ({ title: parsedChapters[i].title, content: parsedChapters[i].content }));

      const count = await createChaptersBatch(manuscriptId, chaptersToImport);
      setImportedCount(count);
      setShowSuccessSheet(true);
    } catch (err) {
      Alert.alert('导入失败', err instanceof Error ? err.message : '未知错误');
    } finally {
      setLoading(false);
    }
  };

  const newChapterCount = parsedChapters.filter(ch => !ch.exists).length;

  return (
    <View style={[styles.container, { paddingTop: containerPaddingTop }]}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button"
          accessibilityLabel="返回"
          accessibilityHint="返回作品详情页"
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={iconSize.lg} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>追加章节</Text>
        <View style={styles.headerPlaceholder} />
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>选择导入方式</Text>
          <Text style={styles.sectionDesc}>将新章节追加到「{manuscriptTitle}」</Text>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="选择文件"
            accessibilityHint="从本地文件选择要导入的章节内容"
            style={styles.fileBtn}
            onPress={handlePickFile}
            disabled={loading}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          >
            {loading ? (
              <ActivityIndicator color={colors.brand} />
            ) : (
              <>
                <Text style={styles.fileIcon}>📁</Text>
                <Text style={styles.fileText}>选择文件</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {parsedChapters.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>章节列表</Text>
              <View style={styles.selectActions}>
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel="全选"
                  accessibilityHint="选中所有新章节"
                  style={styles.selectBtn}
                  onPress={handleSelectAll}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Text style={styles.selectBtnText}>全选</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel="取消"
                  accessibilityHint="取消所有选中"
                  style={styles.selectBtn}
                  onPress={handleDeselectAll}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Text style={styles.selectBtnText}>取消</Text>
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.sectionDesc}>
              已存在的章节会被标记，默认不选中（共 {parsedChapters.length} 章，{newChapterCount} 章新增）
            </Text>
            <View style={styles.chapterList}>
              {parsedChapters.map((ch, index) => {
                const isSelected = selectedChapters.has(index);
                const isDisabled = ch.exists;
                return (
                  <TouchableOpacity accessibilityRole={isDisabled ? 'none' : 'checkbox'}
                    key={index}
                    accessibilityLabel={isDisabled ? `${ch.title}（已存在）` : `${ch.title}`}
                    accessibilityHint={isDisabled ? '该章节已存在，无法选中' : '点击选中该章节'}
                    accessibilityState={{ checked: isSelected }}
                    style={[styles.chapterRow, isDisabled && styles.chapterRowDisabled]}
                    onPress={() => handleToggleSelect(index)}
                    disabled={isDisabled}
                    hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                  >
                    <View style={[styles.checkbox, isSelected && styles.checkboxChecked, isDisabled && styles.checkboxDisabled]}>
                      {isSelected && <Text style={styles.checkboxIcon}>✓</Text>}
                    </View>
                    <View style={styles.chapterInfo}>
                      <Text style={styles.chapterTitle}>{ch.title}</Text>
                      <Text style={styles.chapterWords}>{ch.content.length} 字</Text>
                    </View>
                    {ch.exists && (
                      <Text style={styles.existsBadge}>已存在</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {parsedChapters.length === 0 && !loading && (
          <EmptyState icon="📖" title="还没有选择文件" description="点击上方按钮选择要导入的文件" />
        )}
      </ScrollView>

      {parsedChapters.length > 0 && (
        <View style={styles.footer}>
          <Text style={styles.footerInfo}>已选 {selectedChapters.size} 章</Text>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="确认导入"
            accessibilityHint={`将选中的 ${selectedChapters.size} 个章节追加到作品`}
            style={[styles.confirmBtn, selectedChapters.size === 0 && styles.confirmBtnDisabled]}
            onPress={handleConfirm}
            disabled={selectedChapters.size === 0 || loading}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          >
            <Text style={styles.confirmBtnText}>确认导入</Text>
          </TouchableOpacity>
        </View>
      )}

      <ImportSuccessSheet
        visible={showSuccessSheet}
        onClose={() => {
          setShowSuccessSheet(false);
          router.replace({
            pathname: '/manuscript-detail',
            params: { manuscriptId, title: manuscriptTitle },
          });
        }}
        chapterCount={importedCount}
        manuscriptTitle={manuscriptTitle || ''}
        manuscriptId={manuscriptId || ''}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md2,
    borderBottomWidth: 1,
    borderBottomColor: colors.bgTint,
  },
  backBtn: {
    width: spacing.xl,
    height: spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  headerPlaceholder: {
    width: spacing.xl,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  section: {
    marginBottom: spacing.lg2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  sectionDesc: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    marginBottom: spacing.base,
  },
  fileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.base,
    paddingVertical: spacing.lg2,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.brand,
    borderStyle: 'dashed',
  },
  fileIcon: {
    fontSize: typography.title.fontSize,
  },
  fileText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.brand,
  },
  selectActions: {
    flexDirection: 'row',
    gap: spacing.base,
  },
  selectBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.sm,
  },
  selectBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
  },
  chapterList: {
    gap: spacing.sm,
  },
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.base,
    backgroundColor: colors.bgSoftest,
    borderRadius: radius.lg,
    gap: spacing.base,
  },
  chapterRowDisabled: {
    opacity: 0.5,
  },
  checkbox: {
    width: spacing.lg,
    height: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.borderSolid,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  checkboxDisabled: {
    borderColor: colors.borderSoft,
  },
  checkboxIcon: {
    fontSize: typography.base.fontSize,
    color: colors.bgApp,
    fontWeight: '600',
  },
  chapterInfo: {
    flex: 1,
  },
  chapterTitle: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  chapterWords: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  existsBadge: {
    fontSize: typography.xs.fontSize,
    color: colors.textDisabled,
    backgroundColor: colors.bgMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    paddingBottom: spacing.xxl,
    backgroundColor: colors.bgApp,
    borderTopWidth: 1,
    borderTopColor: colors.bgTint,
  },
  footerInfo: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  confirmBtn: {
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.base,
    backgroundColor: colors.brand,
    borderRadius: radius.xl,
  },
  confirmBtnDisabled: {
    backgroundColor: colors.brandDisabled,
  },
  confirmBtnText: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
});
import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ImportSuccessSheet } from '@/components/reference/ImportSuccessSheet';
import { colors, spacing, radius, typography } from '@/config/theme';

interface ChapterItem {
  id: string;
  title: string;
  wordCount: number;
  isNew: boolean;
  disabled?: boolean;
}

// DEV-ONLY: Mock 章节数据，后续接入真实稿件解析结果
const MOCK_CHAPTERS: ChapterItem[] = [
  { id: '1', title: '第1章 · 序幕', wordCount: 2340, isNew: true },
  { id: '2', title: '第2章 · 启程', wordCount: 3210, isNew: true },
  { id: '3', title: '第3章 · 夜雨来访', wordCount: 2890, isNew: true },
  { id: '4', title: '第4章 · 告别', wordCount: 1760, isNew: false, disabled: true },
  { id: '5', title: '第5章 · 穿越星云', wordCount: 4120, isNew: true },
  { id: '6', title: '第6章 · 新世界', wordCount: 3560, isNew: true },
];

const ENCODINGS = ['自动检测', 'UTF-8', 'GBK'] as const;
const SPLIT_OPTIONS = ['按标题分割', '按空行分割', '自定义正则'] as const;
/** 尚未实现的分割方式 */
const SPLIT_WIP = new Set<string>(['按空行分割', '自定义正则']);

export default function ImportConfirmPage() {
  const router = useRouter();
  const { manuscriptId, title: manuscriptTitle } = useLocalSearchParams<{
    manuscriptId?: string;
    title?: string;
  }>();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    new Set(MOCK_CHAPTERS.filter((c) => !c.disabled).map((c) => c.id)),
  );
  const [encoding, setEncoding] = useState<string>('自动检测');
  const [splitMode, setSplitMode] = useState<string>('按标题分割');
  const [showSuccess, setShowSuccess] = useState(false);

  const handleToggleAll = () => {
    const selectable = MOCK_CHAPTERS.filter((c) => !c.disabled).map((c) => c.id);
    if (selectable.length === selectedIds.size) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectable));
    }
  };

  const handleToggleChapter = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const handleImport = () => {
    if (selectedIds.size === 0) {
      Alert.alert('提示', '请至少选择一个章节');
      return;
    }
    setShowSuccess(true);
  };

  const totalSelectable = MOCK_CHAPTERS.filter((c) => !c.disabled).length;
  const allSelected = selectedIds.size === totalSelectable;

  return (
    <View style={styles.container}>
      {/* Navbar */}
      <View style={styles.navbar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.navBackBtn}>
          <Text style={styles.navBackText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>导入章节</Text>
        <View style={styles.navSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Info banner */}
        <View style={styles.infoBanner}>
          <Text style={styles.infoIcon}>ℹ️</Text>
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>检测到 12 个章节</Text>
            <Text style={styles.infoDesc}>请勾选需要导入的章节，已有章节将被跳过</Text>
          </View>
        </View>

        {/* Select all */}
        <View style={styles.section}>
          <TouchableOpacity style={styles.selectAllRow} onPress={handleToggleAll}>
            <View style={[styles.checkbox, allSelected && styles.checkboxChecked]}>
              {allSelected && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.selectAllText}>全选</Text>
            <Text style={styles.selectAllCount}>{totalSelectable} 章节可导入</Text>
          </TouchableOpacity>

          {/* Chapter list */}
          {MOCK_CHAPTERS.map((chapter) => (
            <TouchableOpacity
              key={chapter.id}
              style={[styles.chapterRow, chapter.disabled && styles.chapterRowDisabled]}
              onPress={() => !chapter.disabled && handleToggleChapter(chapter.id)}
              activeOpacity={chapter.disabled ? 1 : 0.7}
            >
              <View
                style={[
                  styles.checkbox,
                  selectedIds.has(chapter.id) && styles.checkboxChecked,
                  chapter.disabled && styles.checkboxDisabled,
                ]}
              >
                {selectedIds.has(chapter.id) && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <View style={styles.chapterInfo}>
                <Text style={[styles.chapterTitle, chapter.disabled && styles.chapterTitleDisabled]} numberOfLines={1}>
                  {chapter.title}
                </Text>
                <Text style={styles.chapterWords}>{chapter.wordCount.toLocaleString()}字</Text>
              </View>
              <View style={[styles.chapterTag, chapter.disabled ? styles.tagExists : styles.tagNew]}>
                <Text style={[styles.chapterTagText, chapter.disabled ? styles.tagExistsText : styles.tagNewText]}>
                  {chapter.disabled ? '已存在' : '新章节'}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* 导入设置 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>导入设置</Text>

          {/* 编码 */}
          <Text style={styles.settingLabel}>编码格式</Text>
          <View style={styles.chipGroup}>
            {ENCODINGS.map((e) => (
              <TouchableOpacity
                key={e}
                style={[styles.chip, encoding === e && styles.chipActive]}
                onPress={() => setEncoding(e)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, encoding === e && styles.chipTextActive]}>
                  {e}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 分割方式 */}
          <Text style={styles.settingLabel}>章节分割</Text>
          <View style={styles.chipGroup}>
            {SPLIT_OPTIONS.map((s) => {
              const isWip = SPLIT_WIP.has(s);
              return (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.chip,
                    splitMode === s && styles.chipActive,
                    isWip && styles.chipWip,
                  ]}
                  onPress={() => {
                    if (isWip) {
                      Alert.alert('提示', `「${s}」功能开发中`);
                      return;
                    }
                    setSplitMode(s);
                  }}
                  activeOpacity={isWip ? 0.5 : 0.7}
                >
                  <Text
                    style={[
                      styles.chipText,
                      splitMode === s && styles.chipTextActive,
                      isWip && styles.chipTextWip,
                    ]}
                  >
                    {s}
                  </Text>
                  {isWip && (
                    <View style={styles.chipWipTag}>
                      <Text style={styles.chipWipTagText}>开发中</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Bottom bar */}
      <View style={styles.bottomBar}>
        <Text style={styles.bottomCount}>已选择 {selectedIds.size} 章</Text>
        <TouchableOpacity style={styles.importBtn} onPress={handleImport} activeOpacity={0.8}>
          <Text style={styles.importBtnText}>导入 {selectedIds.size} 章</Text>
        </TouchableOpacity>
      </View>

      {/* Success sheet */}
      <ImportSuccessSheet
        visible={showSuccess}
        onClose={() => setShowSuccess(false)}
        chapterCount={selectedIds.size}
        manuscriptTitle={(manuscriptTitle as string) || '星辰之下'}
        manuscriptId={(manuscriptId as string) || '1'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  navbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.bgApp,
  },
  navBackBtn: {
    paddingVertical: spacing.sm,
  },
  navBackText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  navTitle: {
    fontSize: typography.headingSm.fontSize,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
  },
  navSpacer: {
    width: spacing.xxl,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: 100,
  },
  infoBanner: {
    flexDirection: 'row',
    backgroundColor: colors.brandSoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    gap: spacing.base,
  },
  infoIcon: {
    fontSize: 20,
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.brand,
    marginBottom: spacing.xs,
  },
  infoDesc: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.textSecondary,
    marginBottom: spacing.base,
  },
  selectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.base,
    paddingHorizontal: spacing.sm,
    gap: spacing.base,
  },
  selectAllText: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  selectAllCount: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    marginLeft: 'auto',
  },
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    padding: spacing.base,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.base,
  },
  chapterRowDisabled: {
    opacity: 0.5,
  },
  chapterInfo: {
    flex: 1,
    minWidth: 0,
  },
  chapterTitle: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  chapterTitleDisabled: {
    color: colors.textDisabled,
  },
  chapterWords: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
  chapterTag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  chapterTagText: {
    fontSize: typography.sm.fontSize,
    fontWeight: '500',
  },
  tagNew: {
    backgroundColor: 'rgba(64, 176, 139, 0.12)',
  },
  tagNewText: {
    fontSize: typography.sm.fontSize,
    color: colors.success,
    fontWeight: '500',
  },
  tagExists: {
    backgroundColor: colors.bgMuted,
  },
  tagExistsText: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
    fontWeight: '500',
  },
  checkbox: {
    width: spacing.lg2,
    height: spacing.lg2,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  checkboxDisabled: {
    backgroundColor: colors.bgMuted,
    borderColor: colors.border,
  },
  checkmark: {
    fontSize: 12,
    color: colors.textOnBrand,
    fontWeight: '700',
  },
  settingLabel: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textSecondary,
    marginBottom: spacing.md,
    marginTop: spacing.base,
  },
  chipGroup: {
    flexDirection: 'row',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.bgSubtle,
  },
  chipActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  chipText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.brand,
  },
  chipWip: {
    opacity: 0.55,
    borderColor: colors.border,
    backgroundColor: colors.bgMuted,
  },
  chipTextWip: {
    color: colors.textDisabled,
  },
  chipWipTag: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: '#FFF3CD',
  },
  chipWipTagText: {
    fontSize: typography.xs.fontSize,
    color: '#856404',
    fontWeight: '500',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    backgroundColor: colors.bgApp,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  bottomCount: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  importBtn: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.lg2,
    paddingVertical: spacing.lg2,
    borderRadius: radius.xl,
  },
  importBtnText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
});

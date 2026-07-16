import { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';

export interface ImportChapterItem {
  id: string;
  title: string;
  wordCount: number;
  encoding: string;
  status: 'new' | 'exists' | 'duplicate';
}

interface ImportChapterListProps {
  chapters: ImportChapterItem[];
  onSelectionChange?: (selectedIds: string[]) => void;
  maxSelectable?: number;
}

export function ImportChapterList({
  chapters,
  onSelectionChange,
  maxSelectable,
}: ImportChapterListProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(chapters.filter((c) => c.status === 'new').map((c) => c.id)),
  );

  const toggleChapter = useCallback(
    (id: string, status: ImportChapterItem['status']) => {
      if (status === 'exists') return; // 已存在的不可选
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          if (maxSelectable && next.size >= maxSelectable) return prev;
          next.add(id);
        }
        onSelectionChange?.(Array.from(next));
        return next;
      });
    },
    [maxSelectable, onSelectionChange],
  );

  const toggleAll = useCallback(() => {
    const selectable = chapters.filter((c) => c.status !== 'exists');
    const allSelected = selectable.every((c) => selectedIds.has(c.id));
    let next: Set<string>;
    if (allSelected) {
      next = new Set<string>();
    } else {
      next = new Set(selectable.map((c) => c.id));
    }
    setSelectedIds(next);
    onSelectionChange?.(Array.from(next));
  }, [chapters, selectedIds, onSelectionChange]);

  return (
    <View style={styles.container}>
      {/* Select all bar */}
      <View style={styles.selectAllBar}>
        <TouchableOpacity style={styles.selectAllBtn} onPress={toggleAll} activeOpacity={0.7}>
          <Text style={styles.selectAllText}>
            {chapters.filter((c) => c.status === 'new' && selectedIds.has(c.id)).length ===
            chapters.filter((c) => c.status !== 'exists').length
              ? '取消全选'
              : '全选'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.countText}>
          已选 {selectedIds.size} / {chapters.filter((c) => c.status !== 'exists').length} 章
        </Text>
      </View>

      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {chapters.map((chapter) => {
          const isSelected = selectedIds.has(chapter.id);
          const isExists = chapter.status === 'exists';
          const isDuplicate = chapter.status === 'duplicate';

          let statusLabel = '新';
          let statusColor = colors.success;
          if (isExists) {
            statusLabel = '存在';
            statusColor = colors.textDisabled;
          } else if (isDuplicate) {
            statusLabel = '重复';
            statusColor = colors.warning;
          }

          return (
            <TouchableOpacity
              key={chapter.id}
              style={[styles.chapterItem, isSelected && styles.chapterItemSelected]}
              onPress={() => toggleChapter(chapter.id, chapter.status)}
              disabled={isExists}
              activeOpacity={0.7}
            >
              <View style={[styles.checkbox, isSelected && styles.checkboxChecked]}>
                {isSelected && <Text style={styles.checkIcon}>✓</Text>}
              </View>
              <View style={styles.chapterInfo}>
                <Text style={[styles.chapterTitle, isExists && styles.chapterTitleDisabled]} numberOfLines={1}>
                  {chapter.title}
                </Text>
                <View style={styles.chapterMeta}>
                  <Text style={styles.metaText}>{chapter.wordCount.toLocaleString()} 字</Text>
                  <Text style={styles.metaSep}>·</Text>
                  <Text style={styles.metaText}>{chapter.encoding}</Text>
                </View>
              </View>
              <View style={[styles.statusTag, { backgroundColor: isExists ? colors.bgSubtle : statusColor + '18' }]}>
                <Text style={[styles.statusTagText, { color: statusColor }]}>{statusLabel}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  selectAllBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  selectAllBtn: {
    paddingVertical: spacing.sm,
  },
  selectAllText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  countText: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  chapterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.base,
    paddingHorizontal: spacing.base,
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    marginBottom: spacing.md,
    gap: spacing.base,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  chapterItemSelected: {
    borderColor: colors.brand,
    backgroundColor: colors.brandSoft,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.bgMuted,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: colors.brand,
    borderColor: colors.brand,
  },
  checkIcon: {
    fontSize: 12,
    color: colors.textOnBrand,
    fontWeight: '700',
  },
  chapterInfo: {
    flex: 1,
    minWidth: 0,
  },
  chapterTitle: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    fontWeight: '500',
    marginBottom: spacing.xs,
  },
  chapterTitleDisabled: {
    color: colors.textDisabled,
  },
  chapterMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metaText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  metaSep: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
  },
  statusTag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    flexShrink: 0,
  },
  statusTagText: {
    fontSize: typography.xs.fontSize,
    fontWeight: '600',
  },
});

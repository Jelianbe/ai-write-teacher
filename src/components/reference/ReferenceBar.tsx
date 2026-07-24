import { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { RefType } from '@/types/db';
import { useReferenceQuery } from '@/hooks/useReferenceQuery';
import { useReferenceMutation } from '@/hooks/useReferenceMutation';
import { Icon } from '@/components/shared/Icon';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface ReferenceBarProps {
  sessionId: string;
  onPressPicker: () => void;
  onReferencesChanged: (changeHint?: string) => void;
}

const REF_BAR_TEXT = {
  icon: 'library',
  placeholder: '点击添加作品或章节引用',
  primaryLabel: '主引用',
  addRef: '+ 添加引用',
  removeIcon: 'close',
  arrowUp: '▲',
  arrowDown: '▼',
  refTypeLabels: { chapter: '章节', work: '作品', file: '素材' } as Record<string, string>,
  mainLabel: (type: string) => `${type === 'chapter' ? '章节' : type === 'file' ? '素材' : '作品'}（主引用）`,
  activeOpacity: 0.7,
  selectAll: '全选',
  deselectAll: '取消',
  deleteSelected: '删除选中',
  selectedCount: (count: number) => `已选 ${count} 项`,
} as const;

export function ReferenceBar({ sessionId, onPressPicker, onReferencesChanged }: ReferenceBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [selectedRefs, setSelectedRefs] = useState<Set<string>>(new Set());
  const { references, primaryRef } = useReferenceQuery(sessionId);
  const { setPrimary, remove } = useReferenceMutation(sessionId, {
    onSuccess: () => onReferencesChanged(),
  });
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const otherRefs = references.filter(r => r.is_primary !== 1);
  const isSelectMode = selectedRefs.size > 0;

  const refKey = (ref: { ref_type: RefType; ref_id: string }) => `${ref.ref_type}-${ref.ref_id}`;

  const handleSetPrimary = async (refType: RefType, refId: string) => {
    const target = references.find(r => r.ref_type === refType && r.ref_id === refId);
    await setPrimary(refType, refId);
    if (target) {
      onReferencesChanged(`已切换到：${target.title}`);
    }
  };

  const handleRemove = async (refType: RefType, refId: string) => {
    const target = references.find(r => r.ref_type === refType && r.ref_id === refId);
    await remove(refType, refId);
    if (target) {
      onReferencesChanged(`已移除引用：${target.title}`);
    }
  };

  const handleToggleSelect = (ref: { ref_type: RefType; ref_id: string }) => {
    const key = refKey(ref);
    setSelectedRefs(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const allKeys = new Set(references.map(r => refKey(r)));
    setSelectedRefs(allKeys);
  };

  const handleDeselectAll = () => {
    setSelectedRefs(new Set());
  };

  const handleDeleteSelected = async () => {
    for (const key of selectedRefs) {
      const [refType, refId] = key.split('-') as [RefType, string];
      await remove(refType, refId);
    }
    setSelectedRefs(new Set());
    onReferencesChanged(`已批量删除 ${selectedRefs.size} 项引用`);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity accessibilityRole="button"
        style={styles.mainRow}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={REF_BAR_TEXT.activeOpacity}
        hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
      >
        <Icon name={REF_BAR_TEXT.icon} size={typography.xl.fontSize} color={colors.textPrimary} />
        {primaryRef ? (
          <View style={styles.mainInfo}>
            <Text style={styles.mainLabel} numberOfLines={1}>
              {REF_BAR_TEXT.mainLabel(primaryRef.ref_type)}
            </Text>
            <Text style={styles.mainTitle} numberOfLines={1}>
              {primaryRef.title || '未命名'}
            </Text>
          </View>
        ) : (
          <Text style={styles.placeholder}>{REF_BAR_TEXT.placeholder}</Text>
        )}
        {otherRefs.length > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>+{otherRefs.length}</Text>
          </View>
        )}
        <Text style={styles.arrow}>{expanded ? REF_BAR_TEXT.arrowUp : REF_BAR_TEXT.arrowDown}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.expandedSection}>
          {isSelectMode && (
            <View style={styles.actionBar}>
              <TouchableOpacity accessibilityRole="button"
                accessibilityLabel={REF_BAR_TEXT.deselectAll}
                accessibilityHint="取消所有选中的引用"
                style={styles.actionBtn}
                onPress={handleDeselectAll}
                activeOpacity={REF_BAR_TEXT.activeOpacity}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Text style={styles.actionBtnText}>{REF_BAR_TEXT.deselectAll}</Text>
              </TouchableOpacity>
              <Text style={styles.selectedCountText}>{REF_BAR_TEXT.selectedCount(selectedRefs.size)}</Text>
              <TouchableOpacity accessibilityRole="button"
                accessibilityLabel={REF_BAR_TEXT.deleteSelected}
                accessibilityHint="删除所有选中的引用"
                style={[styles.actionBtn, styles.deleteBtn]}
                onPress={handleDeleteSelected}
                activeOpacity={REF_BAR_TEXT.activeOpacity}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Text style={[styles.actionBtnText, styles.deleteBtnText]}>{REF_BAR_TEXT.deleteSelected}</Text>
              </TouchableOpacity>
            </View>
          )}
          {references.map((ref) => {
            const isSelected = selectedRefs.has(refKey(ref));
            return (
              <View key={`${ref.ref_type}-${ref.ref_id}`} style={[styles.refRow, isSelected && styles.refRowSelected]}>
                <TouchableOpacity accessibilityRole="checkbox"
                  accessibilityLabel={isSelected ? '取消选中' : '选中此引用'}
                  accessibilityHint={isSelected ? '取消选中该引用项' : '选中该引用项以便批量操作'}
                  accessibilityState={{ checked: isSelected }}
                  style={[styles.checkbox, isSelected && styles.checkboxChecked]}
                  onPress={() => handleToggleSelect(ref)}
                  activeOpacity={REF_BAR_TEXT.activeOpacity}
                  hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                >
                  {isSelected && <Icon name="checkmark" size={typography.base.fontSize} color={colors.bgApp} />}
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel={`设为主引用：${ref.title}`}
                  accessibilityHint={isSelectMode ? '点击复选框选中，再次点击取消' : '点击设为主引用'}
                  style={styles.refInfo}
                  onPress={isSelectMode ? () => handleToggleSelect(ref) : () => handleSetPrimary(ref.ref_type, ref.ref_id)}
                  activeOpacity={REF_BAR_TEXT.activeOpacity}
                  hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
                >
                  <Text style={styles.refTypeTag}>
                    {REF_BAR_TEXT.refTypeLabels[ref.ref_type] || ref.ref_type}
                  </Text>
                  <Text style={styles.refTitle} numberOfLines={1}>
                    {ref.title}
                  </Text>
                  {ref.is_primary === 1 && (
                    <Text style={styles.primaryBadge}>{REF_BAR_TEXT.primaryLabel}</Text>
                  )}
                </TouchableOpacity>
                {!isSelectMode && (
                  <TouchableOpacity accessibilityRole="button"
                    accessibilityLabel={`移除引用：${ref.title}`}
                    accessibilityHint="从当前对话中移除该引用"
                    onPress={() => handleRemove(ref.ref_type, ref.ref_id)}
                    style={styles.removeBtn}
                    activeOpacity={REF_BAR_TEXT.activeOpacity}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Icon name={REF_BAR_TEXT.removeIcon} size={typography.base.fontSize} color={colors.textDisabled} />
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
          {!isSelectMode && references.length > 1 && (
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel={REF_BAR_TEXT.selectAll}
              accessibilityHint="选中所有引用以便批量删除"
              style={styles.selectAllBtn}
              onPress={handleSelectAll}
              activeOpacity={REF_BAR_TEXT.activeOpacity}
              hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            >
              <Text style={styles.selectAllText}>{REF_BAR_TEXT.selectAll}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel={REF_BAR_TEXT.addRef}
            accessibilityHint="打开引用选择器添加新引用"
            style={styles.addRefBtn}
            onPress={onPressPicker}
            activeOpacity={REF_BAR_TEXT.activeOpacity}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          >
            <Text style={styles.addRefText}>{REF_BAR_TEXT.addRef}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      backgroundColor: colors.bgApp,
      borderBottomWidth: 1,
      borderBottomColor: colors.bgTint,
    },
    mainRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: spacing.md2,
      gap: spacing.md2,
    },
    icon: {
      fontSize: typography.xl.fontSize,
    },
    mainInfo: {
      flex: 1,
    },
    mainLabel: {
      fontSize: typography.sm.fontSize,
      color: colors.brand,
      fontWeight: '500',
      marginBottom: 1,
    },
    mainTitle: {
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    placeholder: {
      flex: 1,
      fontSize: typography.base.fontSize,
      color: colors.textDisabled,
    },
    badge: {
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.xl,
    },
    badgeText: {
      fontSize: typography.md.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
    arrow: {
      fontSize: typography.md.fontSize,
      color: colors.textDisabled,
    },
    expandedSection: {
      borderTopWidth: 1,
      borderTopColor: colors.bgTint,
      paddingHorizontal: 14,
      paddingVertical: spacing.md,
      backgroundColor: colors.bgSubtle,
      gap: spacing.md,
    },
    refRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    refInfo: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.sm2,
    },
    refTypeTag: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      backgroundColor: colors.borderSolid,
      paddingHorizontal: spacing.sm2,
      paddingVertical: 1,
      borderRadius: radius.sm,
      overflow: 'hidden',
    },
    refTitle: {
      flex: 1,
      fontSize: typography.headingXs.fontSize,
      color: colors.textSecondary,
    },
    primaryBadge: {
      fontSize: typography.xs.fontSize,
      color: colors.brand,
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.sm2,
      paddingVertical: 1,
      borderRadius: radius.sm,
      overflow: 'hidden',
      fontWeight: '500',
    },
    removeBtn: {
      width: spacing.xl,
      height: spacing.xl,
      justifyContent: 'center',
      alignItems: 'center',
    },
    removeText: {
      fontSize: typography.base.fontSize,
      color: colors.textDisabled,
    },
    addRefBtn: {
      paddingVertical: spacing.md2,
      alignItems: 'center',
      backgroundColor: colors.bgApp,
      borderRadius: radius.base,
      borderWidth: 1,
      borderColor: colors.borderSolid,
      borderStyle: 'dashed',
    },
    addRefText: {
      fontSize: typography.headingXs.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
    actionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm2,
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.bgCard,
      borderRadius: radius.base,
      borderWidth: 1,
      borderColor: colors.brandSoft,
    },
    actionBtn: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    actionBtnText: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    deleteBtn: {
      backgroundColor: colors.dangerBg,
      borderRadius: radius.sm,
    },
    deleteBtnText: {
      color: colors.danger,
    },
    selectedCountText: {
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      fontWeight: '600',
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
    checkboxIcon: {
      fontSize: typography.base.fontSize,
      color: colors.bgApp,
      fontWeight: '600',
    },
    refRowSelected: {
      backgroundColor: colors.brandSoft,
      borderRadius: radius.sm,
    },
    selectAllBtn: {
      paddingVertical: spacing.sm2,
      alignItems: 'center',
      backgroundColor: colors.bgSubtle,
    },
    selectAllText: {
      fontSize: typography.base.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
  });
}
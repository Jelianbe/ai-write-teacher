import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { RefType } from '@/types/db';
import { useReferenceQuery } from '@/hooks/useReferenceQuery';
import { useReferenceMutation } from '@/hooks/useReferenceMutation';
import { colors, spacing, radius, typography } from '@/config/theme';

interface ReferenceBarProps {
  sessionId: string;
  onPressPicker: () => void;
  onReferencesChanged: (changeHint?: string) => void;
}

const REF_BAR_TEXT = {
  icon: '📚',
  placeholder: '点击添加作品或章节引用',
  primaryLabel: '主引用',
  addRef: '+ 添加引用',
  removeIcon: '✕',
  arrowUp: '▲',
  arrowDown: '▼',
  refTypeLabels: { chapter: '章节', work: '作品' } as Record<string, string>,
  mainLabel: (type: string) => `${type === 'chapter' ? '章节' : '作品'}（主引用）`,
  activeOpacity: 0.7,
} as const;

export function ReferenceBar({ sessionId, onPressPicker, onReferencesChanged }: ReferenceBarProps) {
  const [expanded, setExpanded] = useState(false);
  const { references, primaryRef } = useReferenceQuery(sessionId);
  const { setPrimary, remove } = useReferenceMutation(sessionId, {
    onSuccess: () => onReferencesChanged(),
  });

  const otherRefs = references.filter(r => r.is_primary !== 1);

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

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.mainRow}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={REF_BAR_TEXT.activeOpacity}
      >
        <Text style={styles.icon}>{REF_BAR_TEXT.icon}</Text>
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
          {references.map((ref) => (
            <View key={`${ref.ref_type}-${ref.ref_id}`} style={styles.refRow}>
              <TouchableOpacity
                style={styles.refInfo}
                onPress={() => handleSetPrimary(ref.ref_type, ref.ref_id)}
                activeOpacity={REF_BAR_TEXT.activeOpacity}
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
              <TouchableOpacity
                onPress={() => handleRemove(ref.ref_type, ref.ref_id)}
                style={styles.removeBtn}
                activeOpacity={REF_BAR_TEXT.activeOpacity}
              >
                <Text style={styles.removeText}>{REF_BAR_TEXT.removeIcon}</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity
            style={styles.addRefBtn}
            onPress={onPressPicker}
            activeOpacity={REF_BAR_TEXT.activeOpacity}
          >
            <Text style={styles.addRefText}>{REF_BAR_TEXT.addRef}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
});
import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';
import { getPresetTemplate } from '@/data/card-templates';
import type { CharacterCard } from '@/types/db';

interface CardListItemProps {
  card: CharacterCard;
  fieldSummary?: string; // 核心字段摘要，如 "17岁 · 安静偏执"
  onPress: () => void;
  onLongPress?: () => void;
}

export function CardListItem({ card, fieldSummary, onPress, onLongPress }: CardListItemProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const templateMeta = getPresetTemplate(card.template_id);
  const templateLabel = templateMeta?.label ?? (card.template_id === 'custom' ? '自定义' : card.template_id);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${templateLabel}：${card.name}`}
      accessibilityHint="点击进入卡片详情"
      style={styles.container}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.7}
    >
      <View style={styles.headerRow}>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{templateLabel}</Text>
        </View>
        <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textDisabled} />
      </View>

      <Text style={styles.name} numberOfLines={1}>
        {card.name || '未命名卡片'}
      </Text>

      {fieldSummary ? (
        <Text style={styles.summary} numberOfLines={2}>
          {fieldSummary}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      backgroundColor: colors.bgCard,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.base,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    tag: {
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.xl,
    },
    tagText: {
      fontSize: typography.sm.fontSize,
      color: colors.brand,
      fontWeight: '600',
    },
    name: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    summary: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      lineHeight: 20,
    },
  });
}

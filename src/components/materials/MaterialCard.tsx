import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';

export interface MaterialItemData {
  id: string;
  name: string;
  type: 'pdf' | 'image' | 'bookmark' | 'text';
  typeLabel: string;
  size?: string;
  relatedChapter?: string;
  timeAgo: string;
}

interface MaterialCardProps {
  item: MaterialItemData;
  onPress?: (item: MaterialItemData) => void;
  onLongPress?: (item: MaterialItemData) => void;
}

const TYPE_ICONS: Record<string, string> = {
  pdf: '📄',
  image: '🖼️',
  bookmark: '🔖',
  text: '📝',
};

const TYPE_COLORS: Record<string, string> = {
  pdf: '#D2CCFF',
  image: '#CCFFCC',
  bookmark: '#CCE6FF',
  text: '#FFECCC',
};

export function MaterialCard({ item, onPress, onLongPress }: MaterialCardProps) {
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => onPress?.(item)}
      onLongPress={() => onLongPress?.(item)}
      activeOpacity={0.7}
      delayLongPress={600}
    >
      <View style={[styles.iconBox, { backgroundColor: TYPE_COLORS[item.type] }]}>
        <Text style={styles.iconText}>{TYPE_ICONS[item.type]}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
        <View style={styles.meta}>
          <Text style={styles.metaText}>
            {item.typeLabel}
            {item.size ? ` · ${item.size}` : ''}
          </Text>
          {item.relatedChapter ? (
            <>
              <Text style={styles.dot}>·</Text>
              <Text style={styles.metaText}>关联{item.relatedChapter}</Text>
            </>
          ) : null}
          <Text style={styles.dot}>·</Text>
          <Text style={styles.metaText}>{item.timeAgo}</Text>
        </View>
      </View>
      <Text style={styles.arrow}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.base,
  },
  iconBox: {
    width: spacing.xxl + spacing.sm,
    height: spacing.xxl + spacing.sm,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconText: {
    fontSize: 18,
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  metaText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  dot: {
    fontSize: typography.sm.fontSize,
    color: colors.textDisabled,
  },
  arrow: {
    fontSize: 16,
    color: colors.textDisabled,
    flexShrink: 0,
  },
});

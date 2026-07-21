import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';

interface BreadcrumbItem {
  label: string;
  onPress?: () => void;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
}

/**
 * 面包屑导航：用于项目详情页等场景
 * 例：[{label:'书架', onPress:gotoBookshelf}, {label:'我的作品'}]
 */
export function Breadcrumb({ items }: BreadcrumbProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  if (items.length === 0) return null;
  return (
    <View style={styles.container}>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <View key={`${item.label}-${index}`} style={styles.itemWrapper}>
            <TouchableOpacity accessibilityRole="button"
              disabled={!item.onPress || isLast}
              onPress={item.onPress}
              activeOpacity={0.6}
              hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
            >
              <Text
                style={[
                  styles.text,
                  isLast && styles.textActive,
                  !!item.onPress && !isLast && styles.textClickable,
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
            {!isLast && <Text style={styles.separator}>/</Text>}
          </View>
        );
      })}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      paddingVertical: spacing.sm,
      marginBottom: spacing.sm,
    },
    itemWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    text: {
      fontSize: typography.md.fontSize,
      color: colors.textTertiary,
    },
    textClickable: {
      color: colors.brand,
    },
    textActive: {
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    separator: {
      fontSize: iconSize.md,
      color: colors.textDisabled,
      marginHorizontal: spacing.sm,
    },
  });
}

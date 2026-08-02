import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';
import { Breadcrumb } from './Breadcrumb';

export interface PageHeaderAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

export interface PageHeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  breadcrumbs?: string[];
  rightAction?: PageHeaderAction;
}

export function PageHeader({
  title,
  showBack = true,
  onBack,
  breadcrumbs,
  rightAction,
}: PageHeaderProps) {
  const router = useRouter();
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(colors, insets.top), [colors, insets.top]);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.navRow}>
        {showBack ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="返回"
            accessibilityHint="返回上一页"
            onPress={handleBack}
            style={styles.backBtn}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={iconSize.lg} color={colors.textPrimary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.backBtn} />
        )}

        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>

        {rightAction ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={rightAction.label}
            accessibilityHint={`执行${rightAction.label}操作`}
            onPress={rightAction.onPress}
            disabled={rightAction.disabled}
            style={[styles.rightBtn, rightAction.disabled && styles.rightBtnDisabled]}
            activeOpacity={0.7}
            hitSlop={{ top: 10, bottom: 10, left: 0, right: 0 }}
          >
            <Text style={[styles.rightBtnText, rightAction.disabled && styles.rightBtnTextDisabled]}>
              {rightAction.label}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.backBtn} />
        )}
      </View>

      {breadcrumbs && breadcrumbs.length > 0 && (
        <View style={styles.breadcrumbRow}>
          <Breadcrumb
            items={breadcrumbs.map((label) => ({
              label,
              onPress: undefined,
            }))}
          />
        </View>
      )}
    </View>
  );
}

function getStyles(colors: ThemeColors, safeTop: number) {
  return StyleSheet.create({
    container: {
      backgroundColor: colors.bgApp,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
      paddingTop: safeTop + spacing.base,
      paddingHorizontal: 0,
    },
    navRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      paddingBottom: spacing.sm,
    },
    backBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      flex: 1,
      textAlign: 'center',
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      paddingHorizontal: spacing.sm,
    },
    rightBtn: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.base,
      minWidth: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rightBtnDisabled: {
      opacity: 0.5,
    },
    rightBtnText: {
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.brand,
    },
    rightBtnTextDisabled: {
      color: colors.textDisabled,
    },
    breadcrumbRow: {
      paddingHorizontal: spacing.lg,
      paddingTop: 0,
      paddingBottom: spacing.sm,
    },
  });
}

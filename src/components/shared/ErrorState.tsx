import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Icon } from './Icon';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryText?: string;
}

export function ErrorState({
  title = '出错了',
  description = '加载失败，请检查网络后重试',
  onRetry,
  retryText = '重试',
}: ErrorStateProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.container}>
      <Icon name="⚠" size={48} color={colors.danger} />
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      {onRetry && (
        <TouchableOpacity accessibilityRole="button"
          style={styles.retryButton}
          onPress={onRetry}
          activeOpacity={0.8}
          hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
        >
          <Text style={styles.retryText}>{retryText}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xxxl,
      gap: spacing.md,
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      marginTop: spacing.md,
    },
    description: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      lineHeight: typography.base.lineHeight,
    },
    retryButton: {
      marginTop: spacing.lg,
      paddingHorizontal: spacing.xxl,
      paddingVertical: spacing.base,
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
    },
    retryText: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
  });
}

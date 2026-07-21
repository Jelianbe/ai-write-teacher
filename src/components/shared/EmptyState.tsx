import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from './Icon';

interface EmptyStateProps {
  icon?: string | React.ReactNode;
  title: string;
  description?: string;
  ctaText?: string;
  onCtaPress?: () => void;
  secondaryCtaText?: string;
  onSecondaryCtaPress?: () => void;
  variant?: 'default' | 'gradient';
}

export function EmptyState({
  icon,
  title,
  description,
  ctaText,
  onCtaPress,
  secondaryCtaText,
  onSecondaryCtaPress,
  variant = 'default',
}: EmptyStateProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const defaultIcon = <Icon name="file-tray" size={48} color={colors.textTertiary} />;
  const actualIcon = icon !== undefined ? icon : defaultIcon;
  return (
    <View style={[styles.container, variant === 'gradient' && styles.gradientContainer]}>
      {actualIcon !== undefined && (
        typeof actualIcon === 'string'
          ? <Text style={styles.icon}>{actualIcon}</Text>
          : <View style={styles.iconWrapper}>{actualIcon}</View>
      )}
      <Text style={styles.title}>{title}</Text>
      {description && <Text style={styles.description}>{description}</Text>}
      <View style={styles.actions}>
        {ctaText && onCtaPress && (
          <TouchableOpacity accessibilityRole="button" style={styles.ctaButton} onPress={onCtaPress} activeOpacity={0.8} hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}>
            <Text style={styles.ctaText}>{ctaText}</Text>
          </TouchableOpacity>
        )}
        {secondaryCtaText && onSecondaryCtaPress && (
          <TouchableOpacity accessibilityRole="button"
            style={styles.secondaryButton}
            onPress={onSecondaryCtaPress}
            activeOpacity={0.7}
            hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
          >
            <Text style={styles.secondaryButtonText}>{secondaryCtaText}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xxxl - spacing.md,
    },
    gradientContainer: {
      backgroundColor: colors.brandSoft,
    },
    icon: {
      fontSize: spacing.huge,
      marginBottom: spacing.lg,
      opacity: 0.8,
    },
    iconWrapper: {
      marginBottom: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: spacing.md,
      textAlign: 'center',
    },
    description: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      lineHeight: typography.base.lineHeight,
      marginBottom: spacing.xxl - spacing.md,
    },
    ctaButton: {
      backgroundColor: colors.brand,
      paddingHorizontal: spacing.xxl - spacing.md,
      paddingVertical: spacing.base,
      borderRadius: radius.xl,
    },
    ctaText: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.base,
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    secondaryButton: {
      backgroundColor: colors.bgApp,
      paddingHorizontal: spacing.xxl - spacing.md,
      paddingVertical: spacing.base,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    secondaryButtonText: {
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.textSecondary,
    },
  });
}

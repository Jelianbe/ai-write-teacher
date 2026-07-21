import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { radius, spacing, typography, useThemeColors, type ThemeColors } from '@/config/theme';

const WELCOME_TEXT = {
  avatar: '月',
  title: '你好，我是月笙',
  subtitle: '你的专属写作教练，随时帮你诊断和提升写作',
} as const;

const WELCOME_LAYOUT = {
  avatarSize: 72,
  avatarFontSize: 28,
} as const;

export function ChatWelcome() {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.welcomeSection}>
      <View style={styles.welcomeAvatar}>
        <Text style={styles.welcomeAvatarText}>{WELCOME_TEXT.avatar}</Text>
      </View>
      <Text style={styles.welcomeTitle}>{WELCOME_TEXT.title}</Text>
      <Text style={styles.welcomeSubtitle}>{WELCOME_TEXT.subtitle}</Text>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    welcomeSection: {
      alignItems: 'center',
      paddingVertical: spacing.xxxl,
      paddingHorizontal: spacing.xl,
    },
    welcomeAvatar: {
      width: WELCOME_LAYOUT.avatarSize,
      height: WELCOME_LAYOUT.avatarSize,
      borderRadius: radius.full,
      backgroundColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
    },
    welcomeAvatarText: {
      fontSize: WELCOME_LAYOUT.avatarFontSize,
      fontWeight: '700',
      color: colors.textOnBrand,
    },
    welcomeTitle: {
      fontSize: typography.xl.fontSize,
      fontWeight: typography.xl.fontWeight,
      lineHeight: typography.xl.lineHeight,
      color: colors.textPrimary,
      marginBottom: spacing.sm,
    },
    welcomeSubtitle: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textTertiary,
      textAlign: 'center',
    },
  });
}

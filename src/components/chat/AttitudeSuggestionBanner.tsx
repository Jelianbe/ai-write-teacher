import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { AttitudeSuggestion } from '@/store/modal-store';
import { getAttitudeLabel } from '@/services/attitude-advisor.service';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface AttitudeSuggestionBannerProps {
  suggestion: AttitudeSuggestion;
  onAccept: () => void;
  onDismiss: () => void;
}

const BANNER_TEXT = {
  upgradeTitle: '建议提升指导强度',
  downgradeTitle: '建议调整为轻松模式',
  switchTo: (label: string) => `切换到${label}`,
  dismiss: '暂不',
  upgradeIcon: 'arrow-up',
  downgradeIcon: 'arrow-down',
  activeOpacity: { accept: 0.8, dismiss: 0.7 },
} as const;

const BANNER_LAYOUT = {
  buttonPaddingH: 14,
  buttonPaddingV: spacing.sm2,
  dismissButtonBg: 'rgba(255,255,255,0.5)',
} as const;

export function AttitudeSuggestionBanner({
  suggestion,
  onAccept,
  onDismiss,
}: AttitudeSuggestionBannerProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const isUpgrade = suggestion.direction === 'upgrade';
  const targetLabel = getAttitudeLabel(suggestion.targetLevel);

  return (
    <View style={[styles.banner, isUpgrade ? styles.upgradeBanner : styles.downgradeBanner]}>
      <View style={styles.iconCol}>
        <Icon name={isUpgrade ? BANNER_TEXT.upgradeIcon : BANNER_TEXT.downgradeIcon} size={typography.xxl.fontSize + 2} color={colors.textPrimary} />
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>
          {isUpgrade ? BANNER_TEXT.upgradeTitle : BANNER_TEXT.downgradeTitle}
        </Text>
        <Text style={styles.reason} numberOfLines={2}>
          {suggestion.reason}
        </Text>
        <View style={styles.actions}>
          <TouchableOpacity accessibilityRole="button"
            style={styles.acceptButton}
            onPress={onAccept}
            activeOpacity={BANNER_TEXT.activeOpacity.accept}
            hitSlop={{ top: 7, bottom: 7, left: 0, right: 0 }}
          >
            <Text style={styles.acceptText}>{BANNER_TEXT.switchTo(targetLabel)}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button"
            style={styles.dismissButton}
            onPress={onDismiss}
            activeOpacity={BANNER_TEXT.activeOpacity.dismiss}
            hitSlop={{ top: 7, bottom: 7, left: 0, right: 0 }}
          >
            <Text style={styles.dismissText}>{BANNER_TEXT.dismiss}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    banner: {
      flexDirection: 'row',
      padding: spacing.base,
      marginHorizontal: spacing.base,
      marginTop: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      gap: spacing.md2,
    },
    upgradeBanner: {
      backgroundColor: colors.resultBg.partial,
      borderColor: colors.warningBorder,
    },
    downgradeBanner: {
      backgroundColor: colors.infoSoft,
      borderColor: colors.infoBorder,
    },
    iconCol: {
      justifyContent: 'flex-start',
      paddingTop: spacing.xs,
    },
    icon: {
      fontSize: typography.xxl.fontSize + 2, /* 22 */
    },
    content: {
      flex: 1,
      gap: spacing.sm2,
    },
    title: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    reason: {
      fontSize: typography.headingXs.fontSize,
      color: colors.textSecondary,
      lineHeight: typography.headingXs.lineHeight,
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.md2,
      marginTop: spacing.xs,
    },
    acceptButton: {
      paddingHorizontal: BANNER_LAYOUT.buttonPaddingH,
      paddingVertical: BANNER_LAYOUT.buttonPaddingV,
      backgroundColor: colors.textPrimary,
      borderRadius: radius.md,
    },
    acceptText: {
      fontSize: typography.headingXs.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
    dismissButton: {
      paddingHorizontal: BANNER_LAYOUT.buttonPaddingH,
      paddingVertical: BANNER_LAYOUT.buttonPaddingV,
      backgroundColor: BANNER_LAYOUT.dismissButtonBg,
      borderRadius: radius.md,
    },
    dismissText: {
      fontSize: typography.headingXs.fontSize,
      fontWeight: '500',
      color: colors.textSecondary,
    },
  });
}

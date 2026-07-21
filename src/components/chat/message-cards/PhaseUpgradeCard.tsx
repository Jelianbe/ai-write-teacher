import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';
import {
  PHASE_UPGRADE_LABELS,
  PHASE_DEFAULT_LABEL,
  getPhaseUnlockDescription,
  getPhaseEncourageText,
} from '@/config/phase-constants';
import type { TeachingPhase } from '@/types/db';
import { Icon } from '@/components/shared/Icon';

interface PhaseUpgradeCardProps {
  fromPhase: TeachingPhase;
  toPhase: TeachingPhase;
  onContinue: () => void;
  onViewProfile?: () => void;
}

export function PhaseUpgradeCard({
  toPhase,
  onContinue,
  onViewProfile,
}: PhaseUpgradeCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.card}>
      <View style={styles.iconContainer}>
        <Icon name="happy" size={CARD.iconFontSize} color={colors.brand} />
      </View>

      <Text style={styles.title}>进入新阶段！</Text>

      <View style={styles.phaseContainer}>
        <Text style={styles.phaseLabel}>
          {PHASE_UPGRADE_LABELS[toPhase] || PHASE_DEFAULT_LABEL}
        </Text>
      </View>

      <Text style={styles.unlockText}>
        {getPhaseUnlockDescription(toPhase)}
      </Text>

      <Text style={styles.encourageText}>
        {getPhaseEncourageText(toPhase)}
      </Text>

      <View style={styles.buttonRow}>
        <TouchableOpacity accessibilityRole="button"
          style={styles.continueButton}
          onPress={onContinue}
          activeOpacity={0.8}
          hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}
        >
          <Text style={styles.continueButtonText}>开始新阶段</Text>
        </TouchableOpacity>

        {onViewProfile && (
          <TouchableOpacity accessibilityRole="button"
            style={styles.viewProfileButton}
            onPress={onViewProfile}
            activeOpacity={0.8}
            hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}
          >
            <Text style={styles.viewProfileButtonText}>查看学员画像</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const CARD = {
  iconSize: 64,
  iconFontSize: 32,
  buttonTextSize: 15,
  buttonPaddingVertical: 14,
  /** 卡片内子元素间距 */
  gap: 14,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.bgApp,
      borderRadius: radius.xl2,
      padding: spacing.xl,
      marginHorizontal: spacing.lg,
      marginVertical: spacing.md,
      alignItems: 'center',
      gap: CARD.gap,
      borderWidth: 1,
      borderColor: colors.borderSolid,
      ...shadows.cardElevated,
    },
    iconContainer: {
      width: CARD.iconSize,
      height: CARD.iconSize,
      borderRadius: CARD.iconSize / 2,
      backgroundColor: colors.resultBg.partial,
      alignItems: 'center',
      justifyContent: 'center',
    },
    icon: {
      fontSize: CARD.iconFontSize,
    },
    title: {
      fontSize: typography.xxl.fontSize,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    phaseContainer: {
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md2,
      borderRadius: radius.xl,
    },
    phaseLabel: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.brand,
    },
    unlockText: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: typography.base.lineHeight,
    },
    encourageText: {
      fontSize: typography.headingXs.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      fontStyle: 'italic',
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.base,
      width: '100%',
      marginTop: spacing.sm,
    },
    continueButton: {
      flex: 1,
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
      paddingVertical: CARD.buttonPaddingVertical,
      alignItems: 'center',
    },
    continueButtonText: {
      fontSize: CARD.buttonTextSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
    viewProfileButton: {
      flex: 1,
      backgroundColor: colors.bgApp,
      borderWidth: 1,
      borderColor: colors.brand,
      borderRadius: radius.xl,
      paddingVertical: CARD.buttonPaddingVertical,
      alignItems: 'center',
    },
    viewProfileButtonText: {
      fontSize: CARD.buttonTextSize,
      fontWeight: '600',
      color: colors.brand,
    },
  });
}
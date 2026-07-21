import { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
} from 'react-native';
import attitudeRhythm from '@/config/attitude-rhythm.json';
import type { AttitudeLevel } from '@/types/db';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface AttitudeIndicatorProps {
  currentAttitude: AttitudeLevel;
  onSelect: (attitude: AttitudeLevel) => void;
}

const ATTITUDE_ORDER: AttitudeLevel[] = ['doubao', 'yuesheng', 'sensei'];

const ATTITUDE_TEXT = {
  sheetTitle: '选择态度档位',
  checkmark: 'checkmark',
  activeOpacity: 0.7,
} as const;

export function AttitudeIndicator({
  currentAttitude,
  onSelect,
}: AttitudeIndicatorProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const attitudeColors = useMemo<Record<string, string>>(
    () => ({
      green: colors.success,
      yellow: colors.warning,
      red: colors.danger,
    }),
    [colors]
  );
  const [isSheetVisible, setIsSheetVisible] = useState(false);

  const currentConfig = attitudeRhythm.attitudes[currentAttitude];
  const currentColor = attitudeColors[currentConfig?.color] ?? colors.textDisabled;
  const currentLabel = currentConfig?.label ?? currentAttitude;

  const handleSelect = (attitude: AttitudeLevel) => {
    onSelect(attitude);
    setIsSheetVisible(false);
  };

  return (
    <>
      {/* 顶部指示器 */}
      <TouchableOpacity accessibilityRole="button"
        style={styles.indicator}
        onPress={() => setIsSheetVisible(true)}
        activeOpacity={ATTITUDE_TEXT.activeOpacity}
        hitSlop={{ top: 7, bottom: 7, left: 2, right: 2 }}
      >
        <View style={[styles.colorDot, { backgroundColor: currentColor }]} />
        <Text style={styles.indicatorLabel}>{currentLabel}</Text>
      </TouchableOpacity>

      {/* 底部浮层 */}
      <Modal
        visible={isSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsSheetVisible(false)}
      >
        <Pressable accessibilityRole="button"
          style={styles.overlay}
          onPress={() => setIsSheetVisible(false)}
        >
          <Pressable accessibilityRole="button"
            style={styles.sheet}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.sheetTitle}>{ATTITUDE_TEXT.sheetTitle}</Text>
            {ATTITUDE_ORDER.map((attitude) => {
              const config = attitudeRhythm.attitudes[attitude];
              const color = attitudeColors[config?.color] ?? colors.textDisabled;
              const isActive = attitude === currentAttitude;
              return (
                <TouchableOpacity accessibilityRole="button"
                  key={attitude}
                  style={[styles.option, isActive && styles.optionActive]}
                  onPress={() => handleSelect(attitude)}
                  activeOpacity={ATTITUDE_TEXT.activeOpacity}
                >
                  <View style={[styles.colorDot, { backgroundColor: color }]} />
                  <View style={styles.optionContent}>
                    <Text style={styles.optionLabel}>{config?.label}</Text>
                    <Text style={styles.optionDesc}>{config?.toneDescription}</Text>
                  </View>
                  {isActive && <Icon name={ATTITUDE_TEXT.checkmark} size={typography.xl.fontSize} color={colors.brand} />}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

/** 态度选择器布局常量 */
const ATTITUDE_LAYOUT = {
  indicatorPaddingH: spacing.base,
  indicatorPaddingV: spacing.sm2,
  dotSize: 10,
  badgeBorderRadius: radius.xxl,
  sheetBorderRadius: radius.xxxl,
  sheetPadding: spacing.lg2,
  sheetPaddingBottom: 36,
  optionPaddingV: 14,
  optionPaddingH: spacing.lg,
  optionGap: spacing.base,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    indicator: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: ATTITUDE_LAYOUT.indicatorPaddingH,
      paddingVertical: ATTITUDE_LAYOUT.indicatorPaddingV,
      backgroundColor: colors.bgTint,
      borderRadius: ATTITUDE_LAYOUT.badgeBorderRadius,
      gap: spacing.sm2,
    },
    colorDot: {
      width: ATTITUDE_LAYOUT.dotSize,
      height: ATTITUDE_LAYOUT.dotSize,
      borderRadius: ATTITUDE_LAYOUT.dotSize / 2,
    },
    indicatorLabel: {
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlayMedium,
    },
    sheet: {
      backgroundColor: colors.bgApp,
      borderTopLeftRadius: ATTITUDE_LAYOUT.sheetBorderRadius,
      borderTopRightRadius: ATTITUDE_LAYOUT.sheetBorderRadius,
      padding: ATTITUDE_LAYOUT.sheetPadding,
      paddingBottom: ATTITUDE_LAYOUT.sheetPaddingBottom,
    },
    sheetTitle: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.lg,
      textAlign: 'center',
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: ATTITUDE_LAYOUT.optionPaddingV,
      paddingHorizontal: ATTITUDE_LAYOUT.optionPaddingH,
      borderRadius: radius.lg,
      marginBottom: spacing.md,
      backgroundColor: colors.bgSoftest,
      gap: ATTITUDE_LAYOUT.optionGap,
    },
    optionActive: {
      backgroundColor: colors.brandSoft,
      borderWidth: 1,
      borderColor: colors.brand,
    },
    optionContent: {
      flex: 1,
    },
    optionLabel: {
      fontSize: typography.lg.fontSize,
      fontWeight: '500',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    optionDesc: {
      fontSize: typography.headingXs.fontSize,
      color: colors.textTertiary,
    },
    checkmark: {
      fontSize: typography.xl.fontSize,
      color: colors.brand,
      fontWeight: '600',
    },
  });
}

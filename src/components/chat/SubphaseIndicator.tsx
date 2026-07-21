import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { TeachingSubphase } from '@/types/db';
import { spacing, radius, typography, useThemeColors } from '@/config/theme';

interface SubphaseIndicatorProps {
  subphase: TeachingSubphase | null;
}

const SUBPHASE_LABELS: Record<TeachingSubphase, string> = {
  DIAGNOSIS: '诊断中',
  PRACTICE: '练习中',
  FEEDBACK: '反馈中',
};

const SUBPHASE_LAYOUT = {
  dotSize: 8,
  diagnosisBg: '#dbeafe',
  practiceBg: '#ffedd5',
} as const;

export function SubphaseIndicator({ subphase }: SubphaseIndicatorProps) {
  const { colors } = useThemeColors();
  const subphaseColors = useMemo<Record<TeachingSubphase, { bg: string; text: string; dot: string }>>(
    () => ({
      DIAGNOSIS: { bg: SUBPHASE_LAYOUT.diagnosisBg, text: colors.info, dot: colors.info },
      PRACTICE: { bg: SUBPHASE_LAYOUT.practiceBg, text: colors.warning, dot: colors.warning },
      FEEDBACK: { bg: colors.resultBg.passed, text: colors.success, dot: colors.success },
    }),
    [colors]
  );

  if (!subphase) return null;

  const subColors = subphaseColors[subphase];

  return (
    <View style={[styles.container, { backgroundColor: subColors.bg }]}>
      <View style={[styles.dot, { backgroundColor: subColors.dot }]} />
      <Text style={[styles.label, { color: subColors.text }]}>{SUBPHASE_LABELS[subphase]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm2,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm2,
    borderRadius: radius.xxl,
  },
  dot: {
    width: SUBPHASE_LAYOUT.dotSize,
    height: SUBPHASE_LAYOUT.dotSize,
    borderRadius: SUBPHASE_LAYOUT.dotSize / 2,
  },
  label: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: '500',
  },
});
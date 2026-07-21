import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { Severity } from '@/types/db';
import type { TeachingState } from '@/types/profile';
import { spacing, radius, typography, useThemeColors } from '@/config/theme';

interface SyndromeTagProps {
  name: string;
  severity: Severity;
  size?: 'sm' | 'md';
  /** P0-3: 教学状态（显示状态色点） */
  teachingState?: TeachingState;
}

export function SyndromeTag({ name, severity, size = 'md', teachingState }: SyndromeTagProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(), []);
  const severityColors = useMemo<Record<Severity, string>>(
    () => ({
      L1: colors.severity.L1,
      L2: colors.severity.L2,
      L3: colors.severity.L3,
    }),
    [colors]
  );
  const teachingStateColors = useMemo<Record<TeachingState, string>>(
    () => ({
      identified: colors.warning,
      in_progress: colors.info,
      consolidating: colors.success,
      mastered: colors.textDisabled,
    }),
    [colors]
  );

  const color = severityColors[severity];
  const isSmall = size === 'sm';
  // P0-3: 优先使用教学状态颜色，否则使用严重度颜色
  const dotColor = teachingState ? teachingStateColors[teachingState] : color;

  return (
    <View
      style={[
        styles.container,
        isSmall && styles.containerSm,
        { borderColor: color, backgroundColor: `${color}15` },
      ]}
    >
      <View
        style={[
          styles.dot,
          isSmall && styles.dotSm,
          { backgroundColor: dotColor },
        ]}
      />
      <Text
        style={[
          styles.name,
          isSmall && styles.nameSm,
          { color },
        ]}
        numberOfLines={1}
      >
        {name}
      </Text>
      <Text
        style={[
          styles.level,
          isSmall && styles.levelSm,
          { color },
        ]}
      >
        {severity}
      </Text>
    </View>
  );
}

/** 症候标签布局常量 */
const SYNDROME_TAG_LAYOUT = {
  dotSize: 6,
  dotSizeSm: 5,
} as const;

function getStyles() {
  return StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
  },
  containerSm: {
    paddingHorizontal: spacing.sm2,
    paddingVertical: spacing.xs,
    gap: spacing.xs + 1, /* 3 */
  },
  dot: {
    width: SYNDROME_TAG_LAYOUT.dotSize,
    height: SYNDROME_TAG_LAYOUT.dotSize,
    borderRadius: SYNDROME_TAG_LAYOUT.dotSize / 2,
  },
  dotSm: {
    width: SYNDROME_TAG_LAYOUT.dotSizeSm,
    height: SYNDROME_TAG_LAYOUT.dotSizeSm,
    borderRadius: SYNDROME_TAG_LAYOUT.dotSizeSm / 2,
  },
  name: {
    fontSize: typography.md.fontSize,
    fontWeight: '500',
    maxWidth: 100,
  },
  nameSm: {
    fontSize: typography.sm.fontSize,
    maxWidth: 80,
  },
  level: {
    fontSize: typography.sm.fontSize,
    fontWeight: '600',
  },
  levelSm: {
    fontSize: typography.xs.fontSize,
  },
  });
}

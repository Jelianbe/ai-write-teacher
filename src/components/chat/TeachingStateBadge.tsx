import { View, Text, StyleSheet } from 'react-native';
import type { TeachingState } from '@/types/profile';
import { colors, spacing } from '@/config/theme';

const STATE_CONFIG: Record<TeachingState, { color: string; label: string }> = {
  identified: {
    color: colors.warning,
    label: '刚识别',
  },
  in_progress: {
    color: colors.info,
    label: '训练中',
  },
  consolidating: {
    color: colors.success,
    label: '趋稳中',
  },
  mastered: {
    color: colors.textDisabled,
    label: '已掌握',
  },
};

const BADGE_LAYOUT = {
  sizes: {
    sm: { dotSize: 6, fontSize: 10 },
    md: { dotSize: 8, fontSize: 11 },
    lg: { dotSize: 10, fontSize: 12 },
  },
} as const;

interface TeachingStateBadgeProps {
  state: TeachingState;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

export function TeachingStateBadge({
  state,
  size = 'md',
  showLabel = false,
}: TeachingStateBadgeProps) {
  const config = STATE_CONFIG[state];
  const sizeConfig = BADGE_LAYOUT.sizes[size];

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.dot,
          {
            width: sizeConfig.dotSize,
            height: sizeConfig.dotSize,
            borderRadius: sizeConfig.dotSize / 2,
            backgroundColor: config.color,
          },
        ]}
      />
      {showLabel && (
        <Text style={[styles.label, { fontSize: sizeConfig.fontSize }]}>
          {config.label}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    // 尺寸通过 props 动态设置
  },
  label: {
    color: colors.textTertiary,
    fontWeight: '500',
  },
});
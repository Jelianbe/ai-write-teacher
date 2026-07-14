import { View, Text, StyleSheet } from 'react-native';
import type { TeachingState } from '../types/profile';

interface TeachingStateBadgeProps {
  /** 教学状态 */
  state: TeachingState;

  /** 尺寸 */
  size?: 'sm' | 'md' | 'lg';

  /** 是否显示文字标签 */
  showLabel?: boolean;
}

const STATE_CONFIG: Record<TeachingState, { color: string; label: string }> = {
  identified: {
    color: '#fbbf24', // 黄色
    label: '刚识别',
  },
  in_progress: {
    color: '#3b82f6', // 蓝色
    label: '训练中',
  },
  consolidating: {
    color: '#22c55e', // 绿色
    label: '趋稳中',
  },
  mastered: {
    color: '#94a3b8', // 灰色
    label: '已掌握',
  },
};

const SIZE_CONFIG = {
  sm: { dotSize: 6, fontSize: 10 },
  md: { dotSize: 8, fontSize: 11 },
  lg: { dotSize: 10, fontSize: 12 },
};

export function TeachingStateBadge({
  state,
  size = 'md',
  showLabel = false,
}: TeachingStateBadgeProps) {
  const config = STATE_CONFIG[state];
  const sizeConfig = SIZE_CONFIG[size];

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
    gap: 4,
  },
  dot: {
    // 尺寸通过 props 动态设置
  },
  label: {
    color: '#64748b',
    fontWeight: '500',
  },
});
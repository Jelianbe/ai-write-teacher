import { View, Text, StyleSheet } from 'react-native';
import type { Severity } from '../types/db';
import type { TeachingState } from '../types/profile';

const SEVERITY_COLORS: Record<Severity, string> = {
  L1: '#22c55e',
  L2: '#f59e0b',
  L3: '#ef4444',
};

const TEACHING_STATE_COLORS: Record<TeachingState, string> = {
  identified: '#fbbf24', // 黄色
  in_progress: '#3b82f6', // 蓝色
  consolidating: '#22c55e', // 绿色
  mastered: '#94a3b8', // 灰色
};

interface SyndromeTagProps {
  name: string;
  severity: Severity;
  size?: 'sm' | 'md';
  /** P0-3: 教学状态（显示状态色点） */
  teachingState?: TeachingState;
}

export function SyndromeTag({ name, severity, size = 'md', teachingState }: SyndromeTagProps) {
  const color = SEVERITY_COLORS[severity];
  const isSmall = size === 'sm';
  // P0-3: 优先使用教学状态颜色，否则使用严重度颜色
  const dotColor = teachingState ? TEACHING_STATE_COLORS[teachingState] : color;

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

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    gap: 4,
  },
  containerSm: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotSm: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  name: {
    fontSize: 12,
    fontWeight: '500',
    maxWidth: 100,
  },
  nameSm: {
    fontSize: 11,
    maxWidth: 80,
  },
  level: {
    fontSize: 11,
    fontWeight: '600',
  },
  levelSm: {
    fontSize: 10,
  },
});

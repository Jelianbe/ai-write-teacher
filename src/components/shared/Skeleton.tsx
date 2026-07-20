import { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, type ViewStyle } from 'react-native';
import { colors } from '@/config/theme';

interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Skeleton({ width = '100%', height = 16, borderRadius = 8, style }: SkeletonProps) {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 1000, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 1000, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  const opacity = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={[{ width, height }, style]}>
      <Animated.View
        style={[
          styles.skeleton,
          { width: '100%', height: '100%', borderRadius, opacity },
        ]}
      />
    </View>
  );
}

/** 骨架屏列表项 */
export function SkeletonListItem({ lines = 2 }: { lines?: number }) {
  return (
    <View style={styles.listItem}>
      <Skeleton width={40} height={40} borderRadius={20} />
      <View style={styles.listItemContent}>
        <Skeleton width="60%" height={16} />
        {lines > 1 && <Skeleton width="90%" height={14} style={{ marginTop: 8 }} />}
      </View>
    </View>
  );
}

/** 骨架屏卡片 */
export function SkeletonCard() {
  return (
    <View style={styles.card}>
      <Skeleton width="70%" height={20} />
      <Skeleton width="100%" height={14} style={{ marginTop: 12 }} />
      <Skeleton width="90%" height={14} style={{ marginTop: 8 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: colors.borderSoft,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  listItemContent: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
});
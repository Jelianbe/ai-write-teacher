import { useEffect, useRef, useMemo } from 'react';
import { View, Animated, StyleSheet, type ViewStyle } from 'react-native';
import { spacing, radius, useThemeColors, type ThemeColors } from '@/config/theme';

interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Skeleton({ width = '100%', height = 16, borderRadius = 8, style }: SkeletonProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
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
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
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
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.card}>
      <Skeleton width="70%" height={20} />
      <Skeleton width="100%" height={14} style={{ marginTop: 12 }} />
      <Skeleton width="90%" height={14} style={{ marginTop: 8 }} />
    </View>
  );
}

/** 骨架屏列表（批量渲染 N 个 SkeletonListItem） */
interface SkeletonListProps {
  count?: number; // 默认 5
  lines?: number; // 透传给 SkeletonListItem，默认 2
}
export function SkeletonList({ count = 5, lines = 2 }: SkeletonListProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.skeletonListContainer}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonListItem key={i} lines={lines} />
      ))}
    </View>
  );
}

/** 骨架屏图表（矩形容器 + 几条横向条） */
interface SkeletonChartProps {
  height?: number; // 默认 200
}
export function SkeletonChart({ height = 200 }: SkeletonChartProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={[styles.skeletonChartContainer, { height }]}>
      <Skeleton width="60%" height={20} />
      <View style={styles.skeletonChartBars}>
        <Skeleton width="100%" height={12} />
        <Skeleton width="90%" height={12} />
        <Skeleton width="75%" height={12} />
      </View>
    </View>
  );
}

/** 骨架屏详情页（标题 + 段落 + 卡片组合） */
export function SkeletonDetail() {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.skeletonDetailContainer} testID="skeleton-detail">
      <Skeleton width="50%" height={24} />
      <Skeleton width="100%" height={16} style={{ marginTop: spacing.base }} />
      <Skeleton width="100%" height={16} style={{ marginTop: spacing.md }} />
      <Skeleton width="80%" height={16} style={{ marginTop: spacing.md }} />
      <View style={{ height: spacing.base }} />
      <SkeletonCard />
      <View style={{ height: spacing.base }} />
      <SkeletonCard />
    </View>
  );
}

/** 骨架屏表单页（几个输入框样式的块） */
export function SkeletonForm() {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.skeletonFormContainer}>
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={48} borderRadius={radius.base} style={{ marginTop: spacing.md }} />
      <View style={{ height: spacing.base }} />
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={48} borderRadius={radius.base} style={{ marginTop: spacing.md }} />
      <View style={{ height: spacing.base }} />
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={48} borderRadius={radius.base} style={{ marginTop: spacing.md }} />
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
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
    skeletonListContainer: {
      paddingHorizontal: spacing.lg,
    },
    skeletonChartContainer: {
      backgroundColor: colors.bgCard,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.base,
      justifyContent: 'flex-start',
    },
    skeletonChartBars: {
      gap: spacing.md,
      flex: 1,
      justifyContent: 'center',
    },
    skeletonDetailContainer: {
      padding: spacing.lg,
    },
    skeletonFormContainer: {
      padding: spacing.lg,
    },
  });
}

import { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
} from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';

interface DiagnosisSkeletonProps {
  visible?: boolean;
}

export function DiagnosisSkeleton({ visible = true }: DiagnosisSkeletonProps) {
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [visible, shimmerAnim]);

  if (!visible) return null;

  const shimmerOpacity = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  const bars = [
    { width: '82%', delay: 0 },
    { width: '70%', delay: 400 },
    { width: '90%', delay: 800 },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.dot} />
        <Text style={styles.headerText}>月笙正在分析...</Text>
      </View>

      {bars.map((bar, i) => (
        <Animated.View
          key={i}
          style={[styles.bar, { width: bar.width as string | undefined, opacity: shimmerOpacity }]}
        />
      ))}

      <View style={styles.tagRow}>
        <Animated.View style={[styles.tag, { opacity: shimmerOpacity }]} />
        <Animated.View style={[styles.tagShort, { opacity: shimmerOpacity }]} />
        <Animated.View style={[styles.tagMedium, { opacity: shimmerOpacity }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.brandSoft,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand,
  },
  headerText: {
    fontSize: typography.md.fontSize,
    color: colors.textBrand,
    fontWeight: '500',
  },
  bar: {
    height: 10,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    opacity: 0.35,
  },
  tagRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  tag: {
    width: 60,
    height: 22,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    opacity: 0.22,
  },
  tagShort: {
    width: 40,
    height: 22,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    opacity: 0.22,
  },
  tagMedium: {
    width: 80,
    height: 22,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    opacity: 0.22,
  },
});

/**
 * AI 思考中指示器
 *
 * 在 isStreaming 且 streamingContent 为空时显示，
 * 给用户"AI 正在处理"的明确反馈，减少等待焦虑。
 */
import { useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

const THINKING_TEXT = {
  default: '正在思考…',
  diagnosis: '正在诊断…',
  editing: '正在批注…',
} as const;

interface ThinkingIndicatorProps {
  /** 模式：影响提示文案 */
  mode?: 'default' | 'diagnosis' | 'editing';
}

export function ThinkingIndicator({ mode = 'default' }: ThinkingIndicatorProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const dot1Opacity = useRef(new Animated.Value(0.3)).current;
  const dot2Opacity = useRef(new Animated.Value(0.3)).current;
  const dot3Opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const createDotAnimation = (value: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration: 400,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0.3,
            duration: 400,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );

    const anim1 = createDotAnimation(dot1Opacity, 0);
    const anim2 = createDotAnimation(dot2Opacity, 200);
    const anim3 = createDotAnimation(dot3Opacity, 400);

    anim1.start();
    anim2.start();
    anim3.start();

    return () => {
      anim1.stop();
      anim2.stop();
      anim3.stop();
    };
  }, [dot1Opacity, dot2Opacity, dot3Opacity]);

  const text = THINKING_TEXT[mode];

  return (
    <View style={styles.container}>
      <View style={styles.bubble}>
        <View style={styles.dotsRow}>
          <Animated.View style={[styles.dot, { opacity: dot1Opacity }]} />
          <Animated.View style={[styles.dot, { opacity: dot2Opacity }]} />
          <Animated.View style={[styles.dot, { opacity: dot3Opacity }]} />
        </View>
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm2,
    },
    bubble: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm2,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl2,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md2,
    },
    dotsRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: radius.full,
      backgroundColor: colors.textTertiary,
    },
    text: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      fontWeight: '500',
    },
  });
}

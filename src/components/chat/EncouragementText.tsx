import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Icon } from '@/components/shared/Icon';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

/** 教练鼓励文案池（常数数组，无需后端） */
export const ENCOURAGEMENTS = [
  '坚持练习，进步在不知不觉中发生',
  '每一次修改都是向更好的自己迈进',
  '写作是一场马拉松，你已经跑得很棒了',
  '相信自己，你的文字有独特的力量',
  '不怕慢，就怕站。继续加油！',
  '今天的努力，是明天作品的光芒',
  '每个好作家都曾是不断修改的初学者',
  '你的坚持，终将开花结果',
  '勇敢地写下第一句，世界会因你而不同',
  '好作品是改出来的，你已经走在正确的路上',
  '相信自己，你比昨天更好了',
  '写作没有捷径，但你有月笙陪你',
  '每个字都是砖石，你在建造自己的文学殿堂',
  '继续写下去，故事还在等你完成',
  '你的进步，月笙都看在眼里',
] as const;

interface EncouragementTextProps {
  /** 可选：指定固定文案，否则随机 */
  text?: string;
  /** 随机种子，用于稳定随机结果 */
  seed?: number;
}

/** 基于种子获取稳定随机鼓励文案 */
function getEncouragementBySeed(seed: number): string {
  const index = seed % ENCOURAGEMENTS.length;
  return ENCOURAGEMENTS[index];
}

export function EncouragementText({ text, seed }: EncouragementTextProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const message = useMemo(() => {
    if (text) return text;
    const s = seed ?? Date.now();
    return getEncouragementBySeed(s);
  }, [text, seed]);

  return (
    <View style={styles.container}>
      <Icon name="💬" size={14} color={colors.success} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.sm,
      backgroundColor: colors.successSoft,
      borderRadius: radius.lg,
      marginVertical: spacing.sm,
    },
    icon: {
      fontSize: 14,
    },
    text: {
      fontSize: typography.sm.fontSize,
      color: colors.success,
      fontWeight: '500',
      flex: 1,
    },
  });
}
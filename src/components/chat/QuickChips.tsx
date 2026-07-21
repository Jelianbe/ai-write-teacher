import { useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

interface QuickChip {
  id: string;
  label: string;
  prompt: string;
}

const DEFAULT_CHIPS: QuickChip[] = [
  { id: 'rhythm', label: '诊断节奏问题', prompt: '请帮我诊断本章的节奏问题' },
  { id: 'dialogue', label: '优化对话描写', prompt: '请分析对话描写的优劣' },
  { id: 'logic', label: '检查逻辑漏洞', prompt: '请检查叙事逻辑是否有漏洞' },
];

interface QuickChipsProps {
  chips?: QuickChip[];
  onSelect: (chip: QuickChip) => void;
}

export function QuickChips({ chips = DEFAULT_CHIPS, onSelect }: QuickChipsProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.container}
      >
        {chips.map((chip) => (
          <TouchableOpacity accessibilityRole="button"
            key={chip.id}
            style={styles.chip}
            onPress={() => onSelect(chip)}
            activeOpacity={0.7}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
          >
            <Text style={styles.chipLabel}>{chip.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrapper: {
      height: 56,
      justifyContent: 'center',
    },
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.brandSoft,
      borderRadius: radius.xl,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderWidth: 1,
      borderColor: colors.brand,
      height: 40,
      flexShrink: 0,
    },
    chipLabel: {
      fontSize: typography.md.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
  });
}


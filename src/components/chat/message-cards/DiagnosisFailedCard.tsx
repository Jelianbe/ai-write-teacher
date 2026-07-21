import { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';
import { UI_LIMITS } from '@/config/shared-constants';
import { Icon } from '@/components/shared/Icon';

/** 默认诊断失败建议列表（未通过 props 传入时使用） */
export const DEFAULT_DIAGNOSIS_SUGGESTIONS = [
  '上传一段你最近写的文章',
  '描述你写作时卡住的场景',
  '具体说说遇到的问题',
] as const;

interface DiagnosisFailedCardProps {
  failureCount: number;
  suggestions?: string[];
  onAddContent: () => void;
  onContinueChat: () => void;
}

export function DiagnosisFailedCard({
  failureCount,
  suggestions = [],
  onAddContent,
  onContinueChat,
}: DiagnosisFailedCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const displaySuggestions: string[] = suggestions.length > 0 ? suggestions : [...DEFAULT_DIAGNOSIS_SUGGESTIONS];

  return (
    <View style={styles.card}>
      <View style={styles.iconContainer}>
        <Icon name="search" size={CARD.iconFontSize} color={colors.textTertiary} />
      </View>

      <Text style={styles.title}>未检测到明显问题</Text>
      <Text style={styles.message}>
        你可以尝试补充更多写作内容或具体描述遇到的问题。
      </Text>

      {displaySuggestions.length > 0 && (
        <View style={styles.suggestionsSection}>
          <Text style={styles.suggestionsTitle}>建议：</Text>
          <ScrollView style={styles.suggestionsList}>
            {displaySuggestions.map((suggestion, index) => (
              <View key={index} style={styles.suggestionItem}>
                <Text style={styles.suggestionBullet}>•</Text>
                <Text style={styles.suggestionText}>{suggestion}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.buttonRow}>
        <TouchableOpacity accessibilityRole="button"
          style={styles.addContentButton}
          onPress={onAddContent}
          activeOpacity={0.8}
          hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}
        >
          <Text style={styles.addContentButtonText}>补充内容</Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          style={styles.continueButton}
          onPress={onContinueChat}
          activeOpacity={0.8}
          hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}
        >
          <Text style={styles.continueButtonText}>继续对话</Text>
        </TouchableOpacity>
      </View>

      {failureCount >= UI_LIMITS.FAILURE_WARNING_THRESHOLD && (
        <Text style={styles.hint}>
          提示：多次诊断失败后建议主动描述问题
        </Text>
      )}
    </View>
  );
}

/** 卡片布局常量 */
const CARD = {
  iconSize: 56,
  iconFontSize: 28,
  suggestionsListMaxHeight: 100,
  buttonTextSize: 15,
  buttonPaddingVertical: 14,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.bgApp,
      borderRadius: radius.xl2,
      padding: spacing.xl,
      marginHorizontal: spacing.lg,
      marginVertical: spacing.md,
      alignItems: 'center',
      gap: spacing.base,
      borderWidth: 1,
      borderColor: colors.borderSolid,
      ...shadows.cardElevated,
    },
    iconContainer: {
      width: CARD.iconSize,
      height: CARD.iconSize,
      borderRadius: CARD.iconSize / 2,
      backgroundColor: colors.bgTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    icon: {
      fontSize: CARD.iconFontSize,
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    message: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      lineHeight: typography.base.lineHeight,
    },
    suggestionsSection: {
      width: '100%',
      backgroundColor: colors.suggestBg,
      borderRadius: radius.xl,
      padding: spacing.base,
      gap: spacing.md,
    },
    suggestionsTitle: {
      fontSize: typography.md.fontSize,
      fontWeight: '600',
      color: colors.suggestTitle,
    },
    suggestionsList: {
      maxHeight: CARD.suggestionsListMaxHeight,
    },
    suggestionItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm2,
      marginTop: spacing.sm,
    },
    suggestionBullet: {
      fontSize: typography.headingXs.fontSize,
      color: colors.suggestBullet,
    },
    suggestionText: {
      flex: 1,
      fontSize: typography.headingXs.fontSize,
      color: colors.suggestText,
      lineHeight: typography.headingXs.lineHeight,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.base,
      width: '100%',
    },
    addContentButton: {
      flex: 1,
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
      paddingVertical: CARD.buttonPaddingVertical,
      alignItems: 'center',
    },
    addContentButtonText: {
      fontSize: CARD.buttonTextSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
    continueButton: {
      flex: 1,
      backgroundColor: colors.bgApp,
      borderWidth: 1,
      borderColor: colors.borderSolid,
      borderRadius: radius.xl,
      paddingVertical: CARD.buttonPaddingVertical,
      alignItems: 'center',
    },
    continueButtonText: {
      fontSize: CARD.buttonTextSize,
      fontWeight: '600',
      color: colors.textTertiary,
    },
    hint: {
      fontSize: typography.sm.fontSize,
      color: colors.textDisabled,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
  });
}
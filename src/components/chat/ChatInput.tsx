import { useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

const INPUT_TEXT = {
  placeholderGlobal: '和月笙聊聊...',
  placeholderManuscript: '描述你遇到的写作问题...',
  plusIcon: '+',
  atIcon: '@',
  sendIcon: 'arrow-up',
  activeOpacity: { normal: 0.7, send: 0.8 },
} as const;

const INPUT_LAYOUT = {
  iconButtonSize: 28,
  sendButtonSize: 36,
  inputHeight: 36,
  iconSize: 18,
} as const;

interface ChatInputProps {
  input: string;
  isStreaming: boolean;
  onInputChange: (text: string) => void;
  onSend: () => void;
  onUploadFile: () => void;
  onMention: () => void;
  /** 入口标识：'manuscript' 显示诊断模式占位符 */
  entryPoint?: string;
}

export function ChatInput({
  input,
  isStreaming,
  onInputChange,
  onSend,
  onUploadFile,
  onMention,
  entryPoint,
}: ChatInputProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const placeholder = entryPoint === 'manuscript'
    ? INPUT_TEXT.placeholderManuscript
    : INPUT_TEXT.placeholderGlobal;
  return (
    <View style={styles.inputBar}>
      {/* + 按钮 (secondary) */}
      <TouchableOpacity accessibilityRole="button"
        style={styles.plusButton}
        onPress={onUploadFile}
        activeOpacity={INPUT_TEXT.activeOpacity.normal}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.plusIcon}>{INPUT_TEXT.plusIcon}</Text>
      </TouchableOpacity>

      {/* @ 按钮 (ghost) */}
      <TouchableOpacity accessibilityRole="button"
        accessibilityLabel="添加引用"
        accessibilityHint="打开引用选择器，选择要引用的作品或章节"
        style={styles.atButton}
        onPress={onMention}
        activeOpacity={INPUT_TEXT.activeOpacity.normal}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Text style={styles.atIcon}>{INPUT_TEXT.atIcon}</Text>
      </TouchableOpacity>

      {/* 圆角输入框 */}
      <TextInput
        accessibilityLabel="消息输入框"
        accessibilityHint="输入要发送给月笙的消息"
        style={styles.input}
        value={input}
        onChangeText={onInputChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        multiline
        editable={!isStreaming}
      />

      {/* 圆形品牌色发送按钮 */}
      <TouchableOpacity accessibilityRole="button"
        style={[
          styles.sendButton,
          (!input.trim() || isStreaming) && styles.sendButtonDisabled,
        ]}
        onPress={onSend}
        disabled={!input.trim() || isStreaming}
        activeOpacity={INPUT_TEXT.activeOpacity.send}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      >
        <Icon name={INPUT_TEXT.sendIcon} size={INPUT_LAYOUT.iconSize} color={colors.textOnBrand} />
      </TouchableOpacity>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    inputBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      backgroundColor: colors.bgApp,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.md,
    },
    plusButton: {
      width: INPUT_LAYOUT.iconButtonSize,
      height: INPUT_LAYOUT.iconButtonSize,
      borderRadius: radius.base,
      backgroundColor: colors.bgOverlayL1,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    plusIcon: {
      fontSize: INPUT_LAYOUT.iconSize,
      color: colors.textPrimary,
      fontWeight: '300',
      lineHeight: typography.xl.lineHeight,
    },
    atButton: {
      width: INPUT_LAYOUT.iconButtonSize,
      height: INPUT_LAYOUT.iconButtonSize,
      borderRadius: radius.base,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    atIcon: {
      fontSize: INPUT_LAYOUT.iconSize,
      color: colors.textSecondary,
      fontWeight: '500',
      lineHeight: typography.xl.lineHeight,
    },
    input: {
      flex: 1,
      height: INPUT_LAYOUT.inputHeight,
      paddingHorizontal: spacing.lg,
      fontSize: typography.base.fontSize,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.full,
      color: colors.textPrimary,
      minWidth: 0,
      paddingVertical: 0,
      textAlignVertical: 'center',
    },
    sendButton: {
      width: INPUT_LAYOUT.sendButtonSize,
      height: INPUT_LAYOUT.sendButtonSize,
      borderRadius: radius.full,
      backgroundColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    sendButtonDisabled: {
      backgroundColor: colors.brandDisabled,
    },
    sendIcon: {
      fontSize: INPUT_LAYOUT.iconSize,
      color: colors.textOnBrand,
      fontWeight: '600',
    },
  });
}

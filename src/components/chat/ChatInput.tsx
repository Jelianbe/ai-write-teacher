import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';

const INPUT_TEXT = {
  placeholder: '输入你的问题...',
  plusIcon: '+',
  atIcon: '@',
  sendIcon: '↑',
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
}

export function ChatInput({
  input,
  isStreaming,
  onInputChange,
  onSend,
  onUploadFile,
}: ChatInputProps) {
  return (
    <View style={styles.inputBar}>
      {/* + 按钮 (secondary) */}
      <TouchableOpacity
        style={styles.plusButton}
        onPress={onUploadFile}
        activeOpacity={INPUT_TEXT.activeOpacity.normal}
      >
        <Text style={styles.plusIcon}>{INPUT_TEXT.plusIcon}</Text>
      </TouchableOpacity>

      {/* @ 按钮 (ghost) */}
      <TouchableOpacity
        style={styles.atButton}
        onPress={onUploadFile}
        activeOpacity={INPUT_TEXT.activeOpacity.normal}
      >
        <Text style={styles.atIcon}>{INPUT_TEXT.atIcon}</Text>
      </TouchableOpacity>

      {/* 圆角输入框 */}
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={onInputChange}
        placeholder={INPUT_TEXT.placeholder}
        placeholderTextColor={colors.textTertiary}
        multiline
        editable={!isStreaming}
      />

      {/* 圆形品牌色发送按钮 */}
      <TouchableOpacity
        style={[
          styles.sendButton,
          (!input.trim() || isStreaming) && styles.sendButtonDisabled,
        ]}
        onPress={onSend}
        disabled={!input.trim() || isStreaming}
        activeOpacity={INPUT_TEXT.activeOpacity.send}
      >
        <Text style={styles.sendIcon}>{INPUT_TEXT.sendIcon}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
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

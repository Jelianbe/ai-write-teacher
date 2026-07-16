import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';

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
        activeOpacity={0.7}
      >
        <Text style={styles.plusIcon}>+</Text>
      </TouchableOpacity>

      {/* @ 按钮 (ghost) */}
      <TouchableOpacity
        style={styles.atButton}
        onPress={onUploadFile}
        activeOpacity={0.7}
      >
        <Text style={styles.atIcon}>@</Text>
      </TouchableOpacity>

      {/* 圆角输入框 */}
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={onInputChange}
        placeholder="输入你的问题..."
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
        activeOpacity={0.8}
      >
        <Text style={styles.sendIcon}>↑</Text>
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
    width: 28,
    height: 28,
    borderRadius: radius.base,
    backgroundColor: colors.bgOverlayL1,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  plusIcon: {
    fontSize: 18,
    color: colors.textPrimary,
    fontWeight: '300',
    lineHeight: 20,
  },
  atButton: {
    width: 28,
    height: 28,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  atIcon: {
    fontSize: 18,
    color: colors.textSecondary,
    fontWeight: '500',
    lineHeight: 20,
  },
  input: {
    flex: 1,
    height: 36,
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
    width: 36,
    height: 36,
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
    fontSize: 18,
    color: colors.textOnBrand,
    fontWeight: '600',
  },
});

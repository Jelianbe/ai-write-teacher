import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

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
      <TouchableOpacity
        style={styles.uploadButton}
        onPress={onUploadFile}
        activeOpacity={0.7}
      >
        <Text style={styles.uploadIcon}>📎</Text>
      </TouchableOpacity>
      <TextInput
        style={styles.input}
        value={input}
        onChangeText={onInputChange}
        placeholder="输入消息..."
        placeholderTextColor="#9ca3af"
        multiline
        editable={!isStreaming}
      />
      <TouchableOpacity
        style={[
          styles.sendButton,
          (!input.trim() || isStreaming) && styles.sendButtonDisabled,
        ]}
        onPress={onSend}
        disabled={!input.trim() || isStreaming}
      >
        <Text style={styles.sendText}>
          {isStreaming ? '...' : '发送'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    marginRight: 8,
  },
  sendButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: '#6366f1',
    borderRadius: 20,
  },
  sendButtonDisabled: {
    backgroundColor: '#c7d2fe',
  },
  sendText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  uploadButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    marginRight: 8,
  },
  uploadIcon: {
    fontSize: 20,
  },
});

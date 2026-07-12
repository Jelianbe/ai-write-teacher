import { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { useChatStore } from '@/store/chat-store';
import { AttitudeIndicator } from '@/components/AttitudeIndicator';
import type { Message } from '@/types/db';

export default function ChatPage() {
  const {
    messages,
    isStreaming,
    streamingContent,
    error,
    currentAttitude,
    currentPhase,
    initSession,
    sendMessage,
    setAttitude,
    clearError,
  } = useChatStore();

  const [input, setInput] = useState('');
  const flatListRef = useRef<FlatList<Message>>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    initSession();
  }, []);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    await sendMessage(trimmed);
  };

  // 渲染数据：历史消息 + 流式中的临时气泡
  const data: Message[] = [...messages];
  if (isStreaming && streamingContent) {
    data.push({
      id: '__streaming__',
      session_id: '',
      role: 'assistant',
      content: streamingContent,
      timestamp: 0,
    });
  }

  const renderMessage = ({ item }: { item: Message }) => (
    <View
      style={[
        styles.bubble,
        item.role === 'user' ? styles.userBubble : styles.assistantBubble,
      ]}
    >
      <Text style={styles.bubbleText}>{item.content}</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.headerBar}>
        <Text style={styles.phaseLabel}>
          {currentPhase === 'P0_ENGAGE' ? '建立投入' :
           currentPhase === 'P1_WORLD' ? '暴露问题' : '训练循环'}
        </Text>
        <View style={{ flex: 1 }} />
        <AttitudeIndicator
          currentAttitude={currentAttitude}
          onSelect={setAttitude}
        />
      </View>

      <FlatList
        ref={flatListRef}
        data={data}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
      />

      {error && (
        <View style={styles.errorBar}>
          <Text style={styles.errorText} numberOfLines={2}>
            {error}
          </Text>
          <TouchableOpacity onPress={clearError}>
            <Text style={styles.errorClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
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
          onPress={handleSend}
          disabled={!input.trim() || isStreaming}
        >
          <Text style={styles.sendText}>
            {isStreaming ? '...' : '发送'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9f8fb',
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  phaseLabel: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '500',
  },
  list: {
    padding: 16,
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    marginBottom: 8,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#6366f1',
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  bubbleText: {
    fontSize: 15,
    color: '#1f2937',
    lineHeight: 20,
  },
  errorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#fecaca',
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#dc2626',
  },
  errorClose: {
    fontSize: 16,
    color: '#dc2626',
    paddingHorizontal: 8,
  },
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
});

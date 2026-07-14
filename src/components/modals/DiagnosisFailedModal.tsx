import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { colors } from '@/config/theme';

interface DiagnosisFailedModalProps {
  visible: boolean;
  failureCount: number;
  suggestions?: string[];
  onAddContent: () => void;
  onContinueChat: () => void;
  onClose: () => void;
}

export function DiagnosisFailedModal({
  visible,
  failureCount,
  suggestions = [],
  onAddContent,
  onContinueChat,
  onClose,
}: DiagnosisFailedModalProps) {
  const defaultSuggestions = [
    '上传一段你最近写的文章',
    '描述你写作时卡住的场景',
    '具体说说遇到的问题',
  ];

  const displaySuggestions = suggestions.length > 0 ? suggestions : defaultSuggestions;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modal}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.iconContainer}>
            <Text style={styles.icon}>🔍</Text>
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
            <TouchableOpacity
              style={styles.addContentButton}
              onPress={onAddContent}
              activeOpacity={0.8}
            >
              <Text style={styles.addContentButtonText}>补充内容</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.continueButton}
              onPress={onContinueChat}
              activeOpacity={0.8}
            >
              <Text style={styles.continueButtonText}>继续对话</Text>
            </TouchableOpacity>
          </View>

          {failureCount >= 2 && (
            <Text style={styles.hint}>
              提示：多次诊断失败后建议主动描述问题
            </Text>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 14,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 28,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  suggestionsSection: {
    width: '100%',
    backgroundColor: '#fefce8',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  suggestionsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#854d0e',
  },
  suggestionsList: {
    maxHeight: 100,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 4,
  },
  suggestionBullet: {
    fontSize: 13,
    color: '#ca8a04',
    marginTop: 0,
  },
  suggestionText: {
    flex: 1,
    fontSize: 13,
    color: '#713f12',
    lineHeight: 18,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  addContentButton: {
    flex: 1,
    backgroundColor: colors.brand,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addContentButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  continueButton: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  continueButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6b7280',
  },
  hint: {
    fontSize: 11,
    color: '#9ca3af',
    textAlign: 'center',
    marginTop: 4,
  },
});
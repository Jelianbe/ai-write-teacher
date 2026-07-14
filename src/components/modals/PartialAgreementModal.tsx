import { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { colors } from '@/config/theme';
import type { Severity } from '../../types/db';

interface PartialAgreementModalProps {
  visible: boolean;
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  onSubmit: (feedback: string, quickOption?: string) => void;
  onSkip: () => void;
  onClose: () => void;
}

export function PartialAgreementModal({
  visible,
  syndromeName,
  severity,
  onSubmit,
  onSkip,
  onClose,
}: PartialAgreementModalProps) {
  const [feedback, setFeedback] = useState('');
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (visible) {
      // 延迟聚焦输入框
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    } else {
      setFeedback('');
    }
  }, [visible]);

  const quickOptions = [
    { label: '症状描述不准', value: 'symptom_inaccurate' },
    { label: '缺少某个问题', value: 'missing_problem' },
    { label: '严重度不对', value: 'severity_wrong' },
  ];

  const handleQuickOption = (option: string) => {
    onSubmit(option, option);
  };

  const handleSubmit = () => {
    if (feedback.trim()) {
      onSubmit(feedback.trim());
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity
          style={styles.overlayTouch}
          activeOpacity={1}
          onPress={onClose}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modal}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.header}>
              <Text style={styles.title}>请补充不符合的地方</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Text style={styles.closeIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.syndromeName}>
              症候：{syndromeName} ({severity})
            </Text>

            <Text style={styles.message}>
              告诉我哪些描述不准确，我会调整诊断结果。
            </Text>

            <TextInput
              ref={inputRef}
              style={styles.input}
              value={feedback}
              onChangeText={setFeedback}
              placeholder="例如：我觉得问题不严重"
              placeholderTextColor="#9ca3af"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />

            <View style={styles.quickOptions}>
              <Text style={styles.quickOptionsTitle}>快速选项：</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickOptionsList}
              >
                {quickOptions.map((option) => (
                  <TouchableOpacity
                    key={option.value}
                    style={styles.quickOptionButton}
                    onPress={() => handleQuickOption(option.value)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.quickOptionText}>{option.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.skipButton}
                onPress={onSkip}
                activeOpacity={0.8}
              >
                <Text style={styles.skipButtonText}>跳过此症候</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.submitButton,
                  !feedback.trim() && styles.submitButtonDisabled,
                ]}
                onPress={handleSubmit}
                activeOpacity={0.8}
                disabled={!feedback.trim()}
              >
                <Text style={styles.submitButtonText}>提交反馈</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  overlayTouch: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 34,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
  },
  closeButton: {
    padding: 4,
  },
  closeIcon: {
    fontSize: 20,
    color: '#6b7280',
  },
  syndromeName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.brand,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  message: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
  },
  input: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#1f2937',
    minHeight: 80,
  },
  quickOptions: {
    gap: 8,
  },
  quickOptionsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
  },
  quickOptionsList: {
    gap: 8,
    flexDirection: 'row',
  },
  quickOptionButton: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  quickOptionText: {
    fontSize: 13,
    color: '#4b5563',
    fontWeight: '500',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  skipButton: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  skipButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6b7280',
  },
  submitButton: {
    flex: 1,
    backgroundColor: colors.brand,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#d1d5db',
  },
  submitButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
});
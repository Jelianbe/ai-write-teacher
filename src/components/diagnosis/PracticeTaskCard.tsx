import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { SyndromeTag } from './SyndromeTag';
import { PracticeResultIndicator } from './PracticeResultIndicator';
import type { PracticeTask } from '@/store/practice-store';

interface PracticeTaskCardProps {
  task: PracticeTask;
  onSubmit: (content: string) => void;
  onSkip: () => void;
  submitting?: boolean;
  /** P0-2: 训练结果 */
  trainingResult?: 'passed' | 'partial' | 'failed' | null;
  /** P0-2: 结果详情 */
  resultDetails?: string;
  /** P0-2: 关闭结果回调 */
  onDismissResult?: () => void;
  /** P0-2: 重试回调 */
  onRetry?: () => void;
}

export function PracticeTaskCard({
  task,
  onSubmit,
  onSkip,
  submitting = false,
  trainingResult,
  resultDetails,
  onDismissResult,
  onRetry,
}: PracticeTaskCardProps) {
  const [answer, setAnswer] = useState('');

  const handleSubmit = () => {
    const trimmed = answer.trim();
    if (!trimmed || submitting) return;
    onSubmit(trimmed);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.headerIcon}>✏️</Text>
        <Text style={styles.headerTitle}>练习任务</Text>
      </View>

      <View style={styles.syndromeRow}>
        <SyndromeTag name={task.syndromeName} severity={task.severity} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>任务描述</Text>
        <Text style={styles.taskDescription}>{task.taskDescription}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>练习目标</Text>
        <View style={styles.goalBox}>
          <Text style={styles.goalText}>🎯 {task.taskGoal}</Text>
        </View>
      </View>

      <View style={styles.inputSection}>
        <Text style={styles.inputLabel}>你的作答</Text>
        <TextInput
          style={styles.textArea}
          value={answer}
          onChangeText={setAnswer}
          placeholder="在这里写下你的练习答案..."
          placeholderTextColor="#9ca3af"
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          editable={!submitting}
        />
      </View>

      {/* P0-2: 训练结果指示器 */}
      {trainingResult && (
        <PracticeResultIndicator
          result={trainingResult}
          details={resultDetails}
          onDismiss={onDismissResult}
          onRetry={onRetry}
        />
      )}

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.skipButton}
          onPress={onSkip}
          disabled={submitting}
          activeOpacity={0.7}
        >
          <Text style={styles.skipButtonText}>跳过</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.submitButton,
            (!answer.trim() || submitting) && styles.submitButtonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!answer.trim() || submitting}
          activeOpacity={0.7}
        >
          <Text style={styles.submitButtonText}>
            提交作答
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 8,
    marginBottom: 4,
    padding: 14,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIcon: {
    fontSize: 16,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  syndromeRow: {
    flexDirection: 'row',
  },
  section: {
    gap: 4,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4b5563',
  },
  taskDescription: {
    fontSize: 14,
    color: '#1f2937',
    lineHeight: 20,
  },
  goalBox: {
    backgroundColor: '#ecfdf5',
    borderRadius: 8,
    padding: 10,
    paddingHorizontal: 12,
  },
  goalText: {
    fontSize: 13,
    color: '#065f46',
    lineHeight: 18,
  },
  inputSection: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4b5563',
  },
  textArea: {
    minHeight: 80,
    maxHeight: 150,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    color: '#1f2937',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  skipButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
  },
  skipButtonText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  submitButton: {
    paddingHorizontal: 20,
    paddingVertical: 9,
    backgroundColor: '#6366f1',
    borderRadius: 8,
  },
  submitButtonDisabled: {
    backgroundColor: '#c7d2fe',
  },
  submitButtonText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '600',
  },
});

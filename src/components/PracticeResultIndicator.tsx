import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface PracticeResultIndicatorProps {
  /** 训练结果 */
  result: 'passed' | 'partial' | 'failed' | null;

  /** 结果详情（可选，来自AI反馈） */
  details?: string;

  /** 关闭回调 */
  onDismiss?: () => void;

  /** 继续训练回调（未达标时） */
  onRetry?: () => void;
}

const RESULT_CONFIG = {
  passed: {
    icon: '✓',
    color: '#22c55e',
    bg: '#f0fdf4',
    text: '达标！你掌握了这个要点',
  },
  partial: {
    icon: '△',
    color: '#f59e0b',
    bg: '#fffbeb',
    text: '部分达标，方向正确，细节需打磨',
  },
  failed: {
    icon: '✗',
    color: '#ef4444',
    bg: '#fef2f2',
    text: '未达标，建议重新理解要求',
  },
};

export function PracticeResultIndicator({
  result,
  details,
  onDismiss,
  onRetry,
}: PracticeResultIndicatorProps) {
  if (!result) return null;

  const config = RESULT_CONFIG[result];

  return (
    <View style={[styles.container, { backgroundColor: config.bg }]}>
      <View style={styles.header}>
        <Text style={[styles.icon, { color: config.color }]}>
          {config.icon}
        </Text>
        <Text style={[styles.resultText, { color: config.color }]}>
          {config.text}
        </Text>
      </View>

      {details ? (
        <Text style={styles.details}>{details}</Text>
      ) : null}

      <View style={styles.actions}>
        {result === 'failed' && onRetry && (
          <TouchableOpacity
            style={[styles.button, styles.retryButton]}
            onPress={onRetry}
            activeOpacity={0.7}
          >
            <Text style={styles.retryButtonText}>再试一次</Text>
          </TouchableOpacity>
        )}
        {onDismiss && (
          <TouchableOpacity
            style={styles.dismissButton}
            onPress={onDismiss}
            activeOpacity={0.7}
          >
            <Text style={styles.dismissButtonText}>关闭</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  icon: {
    fontSize: 20,
    fontWeight: '700',
  },
  resultText: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  details: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  button: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryButton: {
    backgroundColor: '#ef4444',
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
  },
  dismissButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dismissButtonText: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '500',
  },
});
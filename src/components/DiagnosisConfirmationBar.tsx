import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import type { Severity } from '../types/db';

interface DiagnosisConfirmationBarProps {
  /** 症候ID */
  syndromeId: string;

  /** 症候名称 */
  syndromeName: string;

  /** 严重度 */
  severity: Severity;

  /** 当前确认状态 */
  confirmationStatus: 'pending' | 'confirmed' | 'disputed' | 'partial';

  /** 确认回调 */
  onConfirm: (level: 'confirmed' | 'partial') => void;

  /** 质疑回调 */
  onDispute: () => void;

  /** 是否禁用（正在提交时） */
  disabled?: boolean;
}

export function DiagnosisConfirmationBar({
  syndromeId: _syndromeId,
  syndromeName,
  severity: _severity,
  confirmationStatus,
  onConfirm,
  onDispute,
  disabled = false,
}: DiagnosisConfirmationBarProps) {
  // 已有明确状态时显示结果
  if (confirmationStatus === 'confirmed') {
    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Text style={styles.statusIcon}>✓</Text>
          <Text style={styles.statusText}>已认同</Text>
        </View>
        <Text style={styles.statusHint}>可以开始针对「{syndromeName}」的练习</Text>
      </View>
    );
  }

  if (confirmationStatus === 'partial') {
    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Text style={[styles.statusIcon, styles.partialIcon]}>△</Text>
          <Text style={[styles.statusText, styles.partialText]}>部分认同</Text>
        </View>
        <Text style={styles.statusHint}>建议继续沟通确认</Text>
      </View>
    );
  }

  if (confirmationStatus === 'disputed') {
    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusRow}>
          <Text style={[styles.statusIcon, styles.disputedIcon]}>✗</Text>
          <Text style={[styles.statusText, styles.disputedText]}>已质疑</Text>
        </View>
        <Text style={styles.statusHint}>诊断已标记为不适用</Text>
      </View>
    );
  }

  // pending 状态显示操作按钮
  return (
    <View style={styles.container}>
      <Text style={styles.promptText}>这个诊断符合你的实际情况吗？</Text>
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.button, styles.confirmButton, disabled && styles.buttonDisabled]}
          onPress={() => onConfirm('confirmed')}
          disabled={disabled}
          activeOpacity={0.7}
        >
          {disabled ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.buttonText}>认同</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.partialButton, disabled && styles.buttonDisabled]}
          onPress={() => onConfirm('partial')}
          disabled={disabled}
          activeOpacity={0.7}
        >
          <Text style={[styles.buttonText, styles.partialButtonText]}>部分认同</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.disputeButton, disabled && styles.buttonDisabled]}
          onPress={onDispute}
          disabled={disabled}
          activeOpacity={0.7}
        >
          <Text style={[styles.buttonText, styles.disputeButtonText]}>不认同</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    marginTop: 8,
  },
  promptText: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  button: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 70,
    alignItems: 'center',
  },
  confirmButton: {
    backgroundColor: '#22c55e',
  },
  partialButton: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  disputeButton: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  partialButtonText: {
    color: '#f59e0b',
  },
  disputeButtonText: {
    color: '#ef4444',
  },
  statusContainer: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  statusIcon: {
    fontSize: 16,
    color: '#22c55e',
    fontWeight: '700',
  },
  partialIcon: {
    color: '#f59e0b',
  },
  disputedIcon: {
    color: '#ef4444',
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#22c55e',
  },
  partialText: {
    color: '#f59e0b',
  },
  disputedText: {
    color: '#ef4444',
  },
  statusHint: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
  },
});
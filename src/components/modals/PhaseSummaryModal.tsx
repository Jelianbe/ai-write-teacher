import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { colors } from '@/config/theme';
import type { EvaluationTrend, SyndromeEvaluationDetail } from '../../types/display';

interface PhaseSummaryModalProps {
  visible: boolean;
  result: 'passed' | 'partial' | 'failed';
  resolvedSyndromeCount: number;
  trainingCount: number;
  trend: EvaluationTrend;
  syndromeChanges?: SyndromeEvaluationDetail[];
  onContinueTraining: () => void;
  onViewProfile: () => void;
  onBackToChat: () => void;
  onClose: () => void;
}

export function PhaseSummaryModal({
  visible,
  result,
  resolvedSyndromeCount,
  trainingCount,
  trend,
  syndromeChanges = [],
  onContinueTraining,
  onViewProfile,
  onBackToChat,
  onClose,
}: PhaseSummaryModalProps) {
  const getResultConfig = () => {
    switch (result) {
      case 'passed':
        return {
          icon: '🎉',
          title: '训练达标',
          color: colors.success,
          bgColor: '#dcfce7',
          encourage: '太棒了！你的努力得到了回报，继续保持！',
        };
      case 'partial':
        return {
          icon: '✨',
          title: '部分达标',
          color: colors.warning,
          bgColor: '#fef3c7',
          encourage: '进步明显，还有一些细节可以优化。',
        };
      case 'failed':
        return {
          icon: '💪',
          title: '继续加油',
          color: colors.danger,
          bgColor: '#fee2e2',
          encourage: '别灰心，调整策略后继续努力！',
        };
      default:
        return {
          icon: '📊',
          title: '阶段总结',
          color: colors.info,
          bgColor: '#eef2ff',
          encourage: '总结经验，继续前行。',
        };
    }
  };

  const getTrendLabel = (trend: EvaluationTrend) => {
    switch (trend) {
      case 'improving':
        return '改善';
      case 'worsening':
        return '恶化';
      case 'stable':
        return '稳定';
      default:
        return '未知';
    }
  };

  const config = getResultConfig();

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
          <View style={[styles.iconContainer, { backgroundColor: config.bgColor }]}>
            <Text style={styles.icon}>{config.icon}</Text>
          </View>

          <Text style={styles.title}>{config.title}</Text>
          <Text style={styles.encourage}>{config.encourage}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: config.color }]}>
                {resolvedSyndromeCount}
              </Text>
              <Text style={styles.statLabel}>解决症候数</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: config.color }]}>
                {trainingCount}
              </Text>
              <Text style={styles.statLabel}>练习次数</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: config.color }]}>
                {getTrendLabel(trend)}
              </Text>
              <Text style={styles.statLabel}>进步趋势</Text>
            </View>
          </View>

          {syndromeChanges.length > 0 && (
            <View style={styles.changesSection}>
              <Text style={styles.changesTitle}>症候变化</Text>
              <ScrollView style={styles.changesList}>
                {syndromeChanges.slice(0, 5).map((change) => (
                  <View key={change.syndromeId} style={styles.changeItem}>
                    <Text style={styles.changeName}>{change.syndromeName}</Text>
                    <Text style={[styles.changeTrend, { color: config.color }]}>
                      {getTrendLabel(change.trend)}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}

          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: config.color }]}
              onPress={onContinueTraining}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryButtonText}>继续训练</Text>
            </TouchableOpacity>

            <View style={styles.secondaryButtonRow}>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={onViewProfile}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryButtonText}>查看学员画像</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={onBackToChat}
                activeOpacity={0.8}
              >
                <Text style={styles.secondaryButtonText}>返回对话</Text>
              </TouchableOpacity>
            </View>
          </View>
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
    maxWidth: 380,
    alignItems: 'center',
    gap: 16,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 32,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1f2937',
    textAlign: 'center',
  },
  encourage: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 12,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#e5e7eb',
  },
  changesSection: {
    width: '100%',
    gap: 8,
  },
  changesTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4b5563',
  },
  changesList: {
    maxHeight: 120,
  },
  changeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  changeName: {
    fontSize: 13,
    color: '#1f2937',
    fontWeight: '500',
  },
  changeTrend: {
    fontSize: 12,
    fontWeight: '600',
  },
  buttonContainer: {
    width: '100%',
    gap: 12,
    marginTop: 8,
  },
  primaryButton: {
    width: '100%',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  secondaryButtonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6b7280',
  },
});
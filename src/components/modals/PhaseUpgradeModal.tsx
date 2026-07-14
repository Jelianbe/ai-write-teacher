import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { colors } from '@/config/theme';
import type { TeachingPhase } from '../../types/db';

interface PhaseUpgradeModalProps {
  visible: boolean;
  fromPhase: TeachingPhase;
  toPhase: TeachingPhase;
  onContinue: () => void;
  onViewProfile?: () => void;
  onClose: () => void;
}

export function PhaseUpgradeModal({
  visible,
  toPhase,
  onContinue,
  onViewProfile,
  onClose,
}: PhaseUpgradeModalProps) {
  const getPhaseLabel = (phase: TeachingPhase) => {
    switch (phase) {
      case 'P0_ENGAGE':
        return '启程阶段';
      case 'P1_WORLD':
        return '世界观阶段';
      case 'P2_PRACTICE_LOOP':
        return '练习循环阶段';
      case 'P3_TRAINING':
        return '训练阶段';
      case 'P4_REVIEW':
        return '复盘阶段';
      default:
        return '新阶段';
    }
  };

  const getUnlockDescription = (phase: TeachingPhase) => {
    switch (phase) {
      case 'P1_WORLD':
        return '解锁：世界观构建与场景描写训练';
      case 'P2_PRACTICE_LOOP':
        return '解锁：系统化写作练习循环';
      case 'P3_TRAINING':
        return '解锁：针对性强化训练模块';
      case 'P4_REVIEW':
        return '解锁：写作能力复盘与总结';
      default:
        return '解锁：更多学习功能';
    }
  };

  const getEncourageText = (phase: TeachingPhase) => {
    switch (phase) {
      case 'P1_WORLD':
        return '你的写作之旅迈出了第一步！';
      case 'P2_PRACTICE_LOOP':
        return '持续练习是进步的阶梯！';
      case 'P3_TRAINING':
        return '专注训练，突破瓶颈！';
      case 'P4_REVIEW':
        return '复盘总结，巩固成果！';
      default:
        return '继续加油！';
    }
  };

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
            <Text style={styles.icon}>🎉</Text>
          </View>

          <Text style={styles.title}>进入新阶段！</Text>

          <View style={styles.phaseContainer}>
            <Text style={styles.phaseLabel}>{getPhaseLabel(toPhase)}</Text>
          </View>

          <Text style={styles.unlockText}>
            {getUnlockDescription(toPhase)}
          </Text>

          <Text style={styles.encourageText}>
            {getEncourageText(toPhase)}
          </Text>

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.continueButton}
              onPress={onContinue}
              activeOpacity={0.8}
            >
              <Text style={styles.continueButtonText}>开始新阶段</Text>
            </TouchableOpacity>

            {onViewProfile && (
              <TouchableOpacity
                style={styles.viewProfileButton}
                onPress={onViewProfile}
                activeOpacity={0.8}
              >
                <Text style={styles.viewProfileButtonText}>查看学员画像</Text>
              </TouchableOpacity>
            )}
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
    padding: 28,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 16,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fef3c7',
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
  phaseContainer: {
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  phaseLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.brand,
  },
  unlockText: {
    fontSize: 14,
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 20,
  },
  encourageText: {
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 8,
  },
  continueButton: {
    flex: 1,
    backgroundColor: colors.brand,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  continueButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  viewProfileButton: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.brand,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  viewProfileButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.brand,
  },
});
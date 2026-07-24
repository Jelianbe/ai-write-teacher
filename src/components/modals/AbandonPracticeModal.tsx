import { useMemo } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface AbandonPracticeModalProps {
  visible: boolean;
  onContinue: () => void;
  onConfirmSkip: () => void;
}

export function AbandonPracticeModal({
  visible,
  onContinue,
  onConfirmSkip,
}: AbandonPracticeModalProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={() => {
        // 阻断式弹窗，点击遮罩不关闭
      }}
    >
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.iconContainer}>
            <Icon name="warning" size={28} color={colors.dangerText} />
          </View>

          <Text style={styles.title}>确定跳过本次练习？</Text>
          <Text style={styles.message}>
            已输入的内容将丢失，练习进度不会保存。
          </Text>

          <View style={styles.buttonRow}>
            <TouchableOpacity accessibilityRole="button"
              style={styles.continueButton}
              onPress={onContinue}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            >
              <Text style={styles.continueButtonText}>继续练习</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button"
              style={styles.skipButton}
              onPress={onConfirmSkip}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            >
              <Text style={styles.skipButtonText}>确认跳过</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlayStrong,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modal: {
    backgroundColor: colors.bgApp,
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 16,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 28,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textGrayStrong,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: colors.textTertiary,
    textAlign: 'center',
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    width: '100%',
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
    color: colors.textOnBrand,
  },
  skipButton: {
    flex: 1,
    backgroundColor: colors.bgApp,
    borderWidth: 1,
    borderColor: colors.borderSolid,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  skipButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textTertiary,
  },
  });
}
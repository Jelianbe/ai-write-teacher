import { useMemo } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { getOrCreateSessionForManuscript } from '@/db/dao/basic-dao';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface ImportSuccessSheetProps {
  visible: boolean;
  onClose: () => void;
  chapterCount: number;
  manuscriptTitle: string;
  manuscriptId: string;
  chapterId?: string;
}

export function ImportSuccessSheet({
  visible,
  onClose,
  chapterCount,
  manuscriptTitle,
  manuscriptId,
  chapterId,
}: ImportSuccessSheetProps) {
  const router = useRouter();
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const handleDiagnosis = async () => {
    onClose();
    if (chapterId && manuscriptId) {
      try {
        const sessionId = await getOrCreateSessionForManuscript(manuscriptId, chapterId);
        router.push({
          pathname: '/chat',
          params: {
            sessionId,
            startDiagnosis: 'true',
            chapterId,
            entryPoint: 'manuscript',
            manuscriptId,
            manuscriptTitle,
          },
        });
      } catch {
        router.replace({
          pathname: '/manuscript-detail',
          params: { manuscriptId, title: manuscriptTitle },
        });
      }
    } else {
      router.replace({
        pathname: '/manuscript-detail',
        params: { manuscriptId, title: manuscriptTitle },
      });
    }
  };

  const handleLater = () => {
    onClose();
    if (manuscriptId) {
      router.replace({
        pathname: '/manuscript-detail',
        params: { manuscriptId, title: manuscriptTitle },
      });
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity accessibilityRole="button"
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={styles.sheet}>
          <View style={styles.handleBar} />

          <View style={styles.successIcon}>
            <Icon name="checkmark" size={24} color={colors.textOnBrand} />
          </View>

          <Text style={styles.title}>导入成功！</Text>
          <Text style={styles.subtitle}>
            已成功导入 {chapterCount} 个章节到{'\n'}「{manuscriptTitle}」
          </Text>

          <Text style={styles.guideText}>
            是否立即发送给月笙诊断？
          </Text>

          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="立即诊断"
            accessibilityHint="跳转到对话页，让月笙诊断刚导入的章节"
            style={styles.diagnosisBtn}
            onPress={handleDiagnosis}
            activeOpacity={0.8}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          >
            <Text style={styles.diagnosisBtnText}>立即诊断</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel="稍后再说"
            accessibilityHint="关闭弹窗，返回作品详情页"
            style={styles.laterBtn}
            onPress={handleLater}
            activeOpacity={0.8}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
          >
            <Text style={styles.laterBtnText}>稍后再说</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlayMedium,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.bgApp,
      borderTopLeftRadius: radius.xl2,
      borderTopRightRadius: radius.xl2,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl * 1.5,
      paddingHorizontal: spacing.lg2,
      alignItems: 'center',
    },
    handleBar: {
      width: spacing.xxxl,
      height: 4,
      borderRadius: radius.full,
      backgroundColor: colors.bgMuted,
      marginBottom: spacing.lg2,
    },
    successIcon: {
      width: spacing.huge,
      height: spacing.huge,
      borderRadius: radius.full,
      backgroundColor: colors.successActive,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
    },
    successCheckmark: {
      fontSize: 24,
      color: colors.textOnBrand,
      fontWeight: '700',
    },
    title: {
      fontSize: typography.xxl.fontSize,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    subtitle: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 22,
      marginBottom: spacing.lg,
    },
    guideText: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: spacing.lg2,
    },
    diagnosisBtn: {
      width: '100%',
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
      paddingVertical: spacing.lg2,
      alignItems: 'center',
      marginBottom: spacing.base,
    },
    diagnosisBtnText: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
    laterBtn: {
      width: '100%',
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl,
      paddingVertical: spacing.lg2,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.divider,
    },
    laterBtnText: {
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.textSecondary,
    },
  });
}
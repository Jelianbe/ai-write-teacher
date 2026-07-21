import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import { showToast } from '@/store/toast-store';

interface ProgressReportProps {
  report: string;
  sessionId: string;
  onBack: () => void;
}

const REPORT_TEXT = {
  back: '← 返回',
  title: '学习报告',
  copyIcon: 'clipboard',
  shareIcon: 'share',
  copySuccess: '报告内容已复制到剪贴板',
  copyFailed: '请手动选择并复制文本',
} as const;

const REPORT_LAYOUT = {
  headerPaddingH: spacing.lg,
  headerPaddingV: spacing.base,
  headerButtonPaddingV: spacing.sm2,
  headerButtonPaddingR: spacing.base,
  iconButtonPaddingH: spacing.md2,
  iconButtonPaddingV: spacing.sm2,
  contentPadding: spacing.lg2,
  contentPaddingBottom: spacing.xxxl,
  reportLineHeight: 24,
} as const;

/**
 * 学习报告组件
 * 展示生成的文本报告，支持复制到剪贴板和系统分享
 */
export function ProgressReport({ report, sessionId: _sessionId, onBack }: ProgressReportProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const handleCopy = async () => {
    try {
      const { Clipboard } = await import('react-native');
      Clipboard.setString(report);
      showToast(REPORT_TEXT.copySuccess, 'success');
    } catch {
      showToast(REPORT_TEXT.copyFailed, 'error');
    }
  };

  const handleShare = async () => {
    try {
      const { Share } = await import('react-native');
      await Share.share({ message: report });
    } catch {
      // 用户取消分享，忽略
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" onPress={onBack} style={styles.headerButton} hitSlop={{ top: 10, bottom: 10, left: 0, right: 0 }}>
          <Text style={styles.backText}>{REPORT_TEXT.back}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{REPORT_TEXT.title}</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity accessibilityRole="button" onPress={handleCopy} style={styles.iconButton}>
            <Icon name={REPORT_TEXT.copyIcon} size={typography.xl.fontSize} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={handleShare} style={styles.iconButton}>
            <Icon name={REPORT_TEXT.shareIcon} size={typography.xl.fontSize} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={true}
      >
        <Text style={styles.reportText} selectable={true}>
          {report}
        </Text>
      </ScrollView>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgSoftest,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: REPORT_LAYOUT.headerPaddingH,
    paddingVertical: REPORT_LAYOUT.headerPaddingV,
    backgroundColor: colors.bgApp,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSolid,
  },
  headerButton: {
    paddingVertical: REPORT_LAYOUT.headerButtonPaddingV,
    paddingRight: REPORT_LAYOUT.headerButtonPaddingR,
  },
  backText: {
    fontSize: typography.lg.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  title: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  iconButton: {
    paddingHorizontal: REPORT_LAYOUT.iconButtonPaddingH,
    paddingVertical: REPORT_LAYOUT.iconButtonPaddingV,
    backgroundColor: colors.bgTint,
    borderRadius: radius.base,
  },
  iconText: {
    fontSize: typography.xl.fontSize,
  },
  content: {
    padding: REPORT_LAYOUT.contentPadding,
    paddingBottom: REPORT_LAYOUT.contentPaddingBottom,
  },
  reportText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    lineHeight: REPORT_LAYOUT.reportLineHeight,
    fontFamily: undefined,
  },
  });
}

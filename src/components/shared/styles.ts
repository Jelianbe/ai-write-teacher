/**
 * 共享样式片段
 * 抽取跨组件重复的样式定义，统一暗色模式适配。
 * 返回普通对象，由调用方展开进自己的 StyleSheet.create。
 * 仅收集"完全相同"的重复模式；数值有差异的样式保留在各组件内。
 */
import type { ViewStyle, TextStyle } from 'react-native';
import { spacing, radius, typography, type ThemeColors } from '@/config/theme';

/**
 * 区块标题行：row + space-between + marginBottom base
 * 用于 CardSection / FileSection 的 sectionHeader
 */
export function sectionHeaderStyles(colors: ThemeColors) {
  return {
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.base,
    } as ViewStyle,
    sectionTitle: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
    } as TextStyle,
  };
}

/**
 * 标题行操作区：row + alignItems center + gap sm
 * 用于 CardSection / ChapterSection 的 headerActions
 */
export function headerActionsStyles() {
  return {
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    } as ViewStyle,
  };
}

/**
 * Sheet/Modal 底部按钮基础样式
 * - secondaryBtn：次级（取消），bgTint 背景
 * - primaryBtn：主（确认），brand 背景
 * 用于 AdoptToChapterSheet / SaveToFileSheet / MaterialUploadSheet /
 *      FileViewerModal / WorkImportModal 等的 cancelBtn/confirmBtn
 */
export function sheetButtonStyles(colors: ThemeColors) {
  return {
    secondaryBtn: {
      flex: 1,
      paddingVertical: spacing.md3,
      backgroundColor: colors.bgTint,
      borderRadius: radius.xl,
      alignItems: 'center',
    } as ViewStyle,
    primaryBtn: {
      flex: 1,
      paddingVertical: spacing.md3,
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
      alignItems: 'center',
    } as ViewStyle,
    secondaryBtnText: {
      fontSize: typography.lg.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    } as TextStyle,
    primaryBtnText: {
      fontSize: typography.lg.fontSize,
      color: colors.textOnBrand,
      fontWeight: '600',
    } as TextStyle,
    btnDisabled: {
      opacity: 0.6,
    } as ViewStyle,
  };
}

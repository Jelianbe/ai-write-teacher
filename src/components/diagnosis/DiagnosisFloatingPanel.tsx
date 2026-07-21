import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

export interface DiagnosisItem {
  id: string;
  severity: 'L1' | 'L2' | 'L3';
  category: string;
  title: string;
  summary: string;
  suggestion: string;
  originalText?: string;
  rewrittenText?: string;
}

interface DiagnosisFloatingPanelProps {
  visible: boolean;
  item: DiagnosisItem | null;
  onClose: () => void;
  onApplyRewrite?: (item: DiagnosisItem) => void;
  onIgnore?: (item: DiagnosisItem) => void;
  /** 当前面板内可切换的诊断条目列表（同严重度） */
  items?: DiagnosisItem[];
  /** 当前展示的条目索引 */
  currentIndex?: number;
  /** 切换到指定索引 */
  onIndexChange?: (index: number) => void;
}

/** 诊断浮动面板文案常量 */
const PANEL_TEXT = {
  originalLabel: '原文',
  suggestionLabel: '建议',
  rewriteLabel: '改写建议',
  applyRewrite: '应用改写',
  ignore: '忽略',
  close: '关闭',
  activeOpacity: 0.7,
} as const;

/** 诊断浮动面板布局常量 */
const PANEL_LAYOUT = {
  handleWidth: 36,
  handleHeight: 4,
  handleBorderRadius: radius.xs,
  severityDotSize: 6,
  accentBorderWidth: 3,
  textLineHeight: 22,
} as const;

export function DiagnosisFloatingPanel({
  visible,
  item,
  onClose,
  onApplyRewrite,
  onIgnore,
  items,
  currentIndex,
  onIndexChange,
}: DiagnosisFloatingPanelProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const severityConfig = useMemo<Record<DiagnosisItem['severity'], { label: string; color: string; bg: string }>>(
    () => ({
      L1: { label: '建议', color: colors.severity.L1, bg: colors.severityBg.L1 },
      L2: { label: '注意', color: colors.severity.L2, bg: colors.severityBg.L2 },
      L3: { label: '严重', color: colors.severity.L3, bg: colors.severityBg.L3 },
    }),
    [colors]
  );

  if (!item) return null;

  const sev = severityConfig[item.severity];
  const hasMultiple = (items?.length ?? 0) > 1;
  const index = currentIndex ?? 0;
  const canPrev = hasMultiple && index > 0;
  const canNext = hasMultiple && index < (items?.length ?? 0) - 1;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity accessibilityRole="button" style={styles.backdrop} onPress={onClose} activeOpacity={1} />
        <View style={styles.panel}>
          {/* Drag handle */}
          <View style={styles.handle} />

          {/* Severity & category header */}
          <View style={styles.header}>
            <View style={[styles.severityBadge, { backgroundColor: sev.bg }]}>
              <View style={[styles.severityDot, { backgroundColor: sev.color }]} />
              <Text style={[styles.severityText, { color: sev.color }]}>{sev.label}</Text>
            </View>
            <Text style={styles.category}>{item.category}</Text>
            {hasMultiple && (
              <View style={styles.navRow}>
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.navBtn, !canPrev && styles.navBtnDisabled]}
                  onPress={() => canPrev && onIndexChange?.(index - 1)}
                  disabled={!canPrev}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.navBtnText}>‹</Text>
                </TouchableOpacity>
                <Text style={styles.navIndex}>
                  {index + 1}/{items?.length}
                </Text>
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.navBtn, !canNext && styles.navBtnDisabled]}
                  onPress={() => canNext && onIndexChange?.(index + 1)}
                  disabled={!canNext}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.navBtnText}>›</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <Text style={styles.title}>{item.title}</Text>

          {/* Summary */}
          <Text style={styles.summary}>{item.summary}</Text>

          {/* Original text */}
          {item.originalText ? (
            <View style={styles.textBlock}>
              <Text style={styles.textBlockLabel}>{PANEL_TEXT.originalLabel}</Text>
              <Text style={styles.textBlockContent}>{item.originalText}</Text>
            </View>
          ) : null}

          {/* Suggestion */}
          <Text style={styles.suggestionLabel}>{PANEL_TEXT.suggestionLabel}</Text>
          <Text style={styles.suggestion}>{item.suggestion}</Text>

          {/* Rewritten text */}
          {item.rewrittenText ? (
            <View style={styles.rewriteBlock}>
              <Text style={styles.textBlockLabel}>{PANEL_TEXT.rewriteLabel}</Text>
              <Text style={styles.rewriteContent}>{item.rewrittenText}</Text>
              {onApplyRewrite ? (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.applyBtn}
                  onPress={() => onApplyRewrite(item)}
                  activeOpacity={PANEL_TEXT.activeOpacity}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                >
                  <Text style={styles.applyBtnText}>{PANEL_TEXT.applyRewrite}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {/* Actions */}
          <View style={styles.actions}>
            {onIgnore ? (
              <TouchableOpacity accessibilityRole="button"
                style={styles.ignoreBtn}
                onPress={() => onIgnore(item)}
                activeOpacity={PANEL_TEXT.activeOpacity}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
              >
                <Text style={styles.ignoreBtnText}>{PANEL_TEXT.ignore}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity accessibilityRole="button" style={styles.closeBtn} onPress={onClose} activeOpacity={PANEL_TEXT.activeOpacity} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
              <Text style={styles.closeBtnText}>{PANEL_TEXT.close}</Text>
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
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlayLight,
  },
  panel: {
    backgroundColor: colors.bgApp,
    borderTopLeftRadius: radius.xl2,
    borderTopRightRadius: radius.xl2,
    padding: spacing.lg2,
    paddingBottom: spacing.xxl,
    maxHeight: '65%',
  },
  handle: {
    width: PANEL_LAYOUT.handleWidth,
    height: PANEL_LAYOUT.handleHeight,
    borderRadius: PANEL_LAYOUT.handleBorderRadius,
    backgroundColor: colors.bgMuted,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  severityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  severityDot: {
    width: PANEL_LAYOUT.severityDotSize,
    height: PANEL_LAYOUT.severityDotSize,
    borderRadius: PANEL_LAYOUT.severityDotSize / 2,
  },
  severityText: {
    fontSize: typography.sm.fontSize,
    fontWeight: '600',
  },
  category: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginLeft: 'auto',
  },
  navBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.base,
    backgroundColor: colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnDisabled: {
    opacity: 0.3,
  },
  navBtnText: {
    fontSize: 20,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  navIndex: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
    minWidth: 32,
    textAlign: 'center',
  },
  title: {
    fontSize: typography.lg.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  summary: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    lineHeight: PANEL_LAYOUT.textLineHeight,
    marginBottom: spacing.lg,
  },
  textBlock: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    padding: spacing.base,
    marginBottom: spacing.lg,
    borderLeftWidth: PANEL_LAYOUT.accentBorderWidth,
    borderLeftColor: colors.divider,
  },
  textBlockLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
    marginBottom: spacing.sm,
  },
  textBlockContent: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    lineHeight: PANEL_LAYOUT.textLineHeight,
    fontStyle: 'italic',
  },
  suggestionLabel: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
    marginBottom: spacing.sm,
  },
  suggestion: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    lineHeight: PANEL_LAYOUT.textLineHeight,
    marginBottom: spacing.lg,
  },
  rewriteBlock: {
    backgroundColor: colors.brandSoft,
    borderRadius: radius.base,
    padding: spacing.base,
    marginBottom: spacing.lg,
  },
  rewriteContent: {
    fontSize: typography.base.fontSize,
    color: colors.textBrand,
    lineHeight: PANEL_LAYOUT.textLineHeight,
    marginBottom: spacing.md,
  },
  applyBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.base,
  },
  applyBtnText: {
    fontSize: typography.md.fontSize,
    color: colors.textOnBrand,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.base,
  },
  ignoreBtn: {
    flex: 1,
    backgroundColor: colors.bgSubtle,
    paddingVertical: spacing.base,
    borderRadius: radius.base,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.divider,
  },
  ignoreBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  closeBtn: {
    flex: 1,
    backgroundColor: colors.brand,
    paddingVertical: spacing.base,
    borderRadius: radius.base,
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: typography.base.fontSize,
    color: colors.textOnBrand,
    fontWeight: '500',
  },
  });
}

import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { colors, spacing, radius, typography } from '@/config/theme';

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
}

const SEVERITY_CONFIG = {
  L1: { label: '建议', color: colors.severity.L1, bg: colors.severityBg.L1 },
  L2: { label: '注意', color: colors.severity.L2, bg: colors.severityBg.L2 },
  L3: { label: '严重', color: colors.severity.L3, bg: colors.severityBg.L3 },
};

export function DiagnosisFloatingPanel({
  visible,
  item,
  onClose,
  onApplyRewrite,
  onIgnore,
}: DiagnosisFloatingPanelProps) {
  if (!item) return null;

  const sev = SEVERITY_CONFIG[item.severity];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1} />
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
          </View>

          <Text style={styles.title}>{item.title}</Text>

          {/* Summary */}
          <Text style={styles.summary}>{item.summary}</Text>

          {/* Original text */}
          {item.originalText ? (
            <View style={styles.textBlock}>
              <Text style={styles.textBlockLabel}>原文</Text>
              <Text style={styles.textBlockContent}>{item.originalText}</Text>
            </View>
          ) : null}

          {/* Suggestion */}
          <Text style={styles.suggestionLabel}>建议</Text>
          <Text style={styles.suggestion}>{item.suggestion}</Text>

          {/* Rewritten text */}
          {item.rewrittenText ? (
            <View style={styles.rewriteBlock}>
              <Text style={styles.textBlockLabel}>改写建议</Text>
              <Text style={styles.rewriteContent}>{item.rewrittenText}</Text>
              {onApplyRewrite ? (
                <TouchableOpacity
                  style={styles.applyBtn}
                  onPress={() => onApplyRewrite(item)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.applyBtnText}>应用改写</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {/* Actions */}
          <View style={styles.actions}>
            {onIgnore ? (
              <TouchableOpacity
                style={styles.ignoreBtn}
                onPress={() => onIgnore(item)}
                activeOpacity={0.7}
              >
                <Text style={styles.ignoreBtnText}>忽略</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <Text style={styles.closeBtnText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.32)',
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
    width: 36,
    height: 4,
    borderRadius: 2,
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
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  severityText: {
    fontSize: typography.sm.fontSize,
    fontWeight: '600',
  },
  category: {
    fontSize: typography.md.fontSize,
    color: colors.textTertiary,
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
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  textBlock: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.base,
    padding: spacing.base,
    marginBottom: spacing.lg,
    borderLeftWidth: 3,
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
    lineHeight: 22,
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
    lineHeight: 22,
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
    lineHeight: 22,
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

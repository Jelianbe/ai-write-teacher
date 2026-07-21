import { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
} from 'react-native';
import { SyndromeTag } from './SyndromeTag';
import { DiagnosisConfirmationBar } from './DiagnosisConfirmationBar';
import { Icon } from '@/components/shared/Icon';
import { spacing, radius, typography, animations, useThemeColors, type ThemeColors } from '@/config/theme';
import type { Syndrome, Severity } from '@/types/db';
import type { TeachingState } from '@/types/profile';

interface DiagnosisCardProps {
  syndromes: Syndrome[];
  suggestedActions: string[];
  confidence: number;
  defaultExpanded?: boolean;
  onStartPractice?: () => void;
  showStartPractice?: boolean;
  onJumpToChapter?: () => void;
  showJumpButton?: boolean;
  /** P0-1: 确认状态映射 */
  confirmationStatus?: Record<string, 'pending' | 'confirmed' | 'disputed' | 'partial'>;
  /** P0-1: 确认回调 */
  onConfirmDiagnosis?: (syndromeId: string, level: 'confirmed' | 'partial') => void;
  /** P0-1: 质疑回调 */
  onDisputeDiagnosis?: (syndromeId: string) => void;
  /** P0-3: 症候教学状态映射 */
  syndromeTeachingStates?: Record<string, TeachingState>;
  /** 显示"应用此改写"按钮 */
  showApplyRewrite?: boolean;
  /** 应用改写回调 */
  onApplyRewrite?: () => void;
  /** 改写应用状态 */
  appliedStatus?: 'pending' | 'applied' | 'ignored' | 'manually_modified';
  /** T-111: 诊断亮点（正面描述列表） */
  strengths?: string[];
}

/** 诊断卡片默认文案 */
export const DIAGNOSIS_CARD_TEXT = {
  headerTitle: '本次诊断',
  problemSuffix: '个问题',
  confidenceSuffix: '% 信心',
  evidenceLabel: '证据：',
  rewriteTitle: '改写建议',
  buttons: {
    viewOriginal: '跳转到章节',
    applyRewrite: '应用此改写',
    applied: '已应用',
    startPractice: '开始练习',
  },
  statusLabels: {
    applied: '已应用',
    ignored: '已忽略',
    manuallyModified: '已手动修改',
  },
} as const;

export function DiagnosisCard({
  syndromes,
  suggestedActions,
  confidence,
  defaultExpanded = false,
  onStartPractice,
  showStartPractice = false,
  onJumpToChapter,
  showJumpButton = false,
  confirmationStatus = {},
  onConfirmDiagnosis,
  onDisputeDiagnosis,
  syndromeTeachingStates = {},
  showApplyRewrite = false,
  onApplyRewrite,
  appliedStatus = 'pending' as const,
  strengths,
}: DiagnosisCardProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const expandAnim = useRef(new Animated.Value(defaultExpanded ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(expandAnim, {
      toValue: expanded ? 1 : 0,
      duration: animations.duration.base,
      useNativeDriver: true,
    }).start();
  }, [expanded, expandAnim]);

  const confidencePercent = Math.round(confidence * 100);

  return (
    <View style={styles.card}>
      <TouchableOpacity accessibilityRole="button"
        style={styles.header}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
        hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
      >
        <View style={styles.headerLeft}>
          <Icon name="📊" size={18} color={colors.textPrimary} />
          <Text style={styles.headerTitle}>{DIAGNOSIS_CARD_TEXT.headerTitle}</Text>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.headerMeta}>
            {syndromes.length} {DIAGNOSIS_CARD_TEXT.problemSuffix}
          </Text>
          <Text style={styles.headerMetaDot}>·</Text>
          <Text style={styles.headerMeta}>
            {confidencePercent}{DIAGNOSIS_CARD_TEXT.confidenceSuffix}
          </Text>
          <Animated.Text
            style={[
              styles.expandIcon,
              {
                transform: [{
                  rotate: expandAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '180deg'],
                  }),
                }],
              },
            ]}
          >
            ▾
          </Animated.Text>
        </View>
      </TouchableOpacity>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tagRow}
      >
        {syndromes.map((s) => (
          <View key={s.syndrome_id} style={styles.tagWrapper}>
            <SyndromeTag name={s.name} severity={s.severity} size="sm" teachingState={syndromeTeachingStates[s.syndrome_id]} />
          </View>
        ))}
      </ScrollView>

      {/* T-111: 诊断亮点 */}
      {strengths && strengths.length > 0 && (
        <View style={styles.strengthsRow}>
          {strengths.map((s, i) => (
            <View key={i} style={styles.strengthChip}>
              <Icon name="sparkles" size={12} color={colors.success} />
              <Text style={styles.strengthText} numberOfLines={1}>{s}</Text>
            </View>
          ))}
        </View>
      )}

      {expanded && (
        <Animated.View style={[styles.details, { opacity: expandAnim }]}>
          {syndromes.map((s, index) => (
            <View
              key={s.syndrome_id}
              style={[
                styles.syndromeBlock,
                { borderLeftColor: colors.severity[s.severity as Severity] },
              ]}
            >
              <View style={styles.syndromeHeader}>
                <SyndromeTag name={s.name} severity={s.severity} teachingState={syndromeTeachingStates[s.syndrome_id]} />
              </View>
              <View style={styles.evidenceSection}>
                <Text style={styles.sectionLabel}>{DIAGNOSIS_CARD_TEXT.evidenceLabel}</Text>
                {s.evidence.map((e, i) => (
                  <View key={i} style={styles.evidenceItem}>
                    <Text style={styles.evidenceBullet}>·</Text>
                    <Text style={styles.evidenceText} numberOfLines={2}>
                      "{e}"
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.explanation}>{s.explanation}</Text>

              {/* P0-1: 诊断确认交互条 */}
              {onConfirmDiagnosis && onDisputeDiagnosis && (
                <DiagnosisConfirmationBar
                  syndromeId={s.syndrome_id}
                  syndromeName={s.name}
                  severity={s.severity}
                  confirmationStatus={confirmationStatus[s.syndrome_id] || 'pending'}
                  onConfirm={(level) => onConfirmDiagnosis(s.syndrome_id, level)}
                  onDispute={() => onDisputeDiagnosis(s.syndrome_id)}
                />
              )}

              {index < syndromes.length - 1 && <View style={styles.divider} />}
            </View>
          ))}

          {/* 改写建议块：左侧品牌紫色边条 */}
          {suggestedActions.length > 0 && (
            <View style={styles.rewriteBlock}>
              <Text style={styles.rewriteTitle}>{DIAGNOSIS_CARD_TEXT.rewriteTitle}</Text>
              {suggestedActions.map((action, i) => (
                <View key={i} style={styles.rewriteItem}>
                  <Text style={styles.rewriteNum}>{i + 1}.</Text>
                  <Text style={styles.rewriteText}>{action}</Text>
                </View>
              ))}
            </View>
          )}

          {(showStartPractice || showJumpButton || showApplyRewrite) && syndromes.length > 0 && (
            <View style={styles.buttonRow}>
              {showJumpButton && onJumpToChapter && (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.secondaryButton}
                  onPress={onJumpToChapter}
                  activeOpacity={0.8}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                >
                  <Text style={styles.secondaryButtonText}>{DIAGNOSIS_CARD_TEXT.buttons.viewOriginal}</Text>
                </TouchableOpacity>
              )}
              {showApplyRewrite && onApplyRewrite && (
                <TouchableOpacity accessibilityRole="button"
                  style={[
                    styles.primaryButton,
                    appliedStatus === 'applied' && styles.primaryButtonApplied,
                  ]}
                  onPress={onApplyRewrite}
                  activeOpacity={0.8}
                  disabled={appliedStatus === 'applied'}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                >
                  {appliedStatus === 'applied' ? (
                    <View style={styles.appliedRow}>
                      <Icon name="checkmark" size={typography.base.fontSize} color={colors.success} />
                      <Text style={[styles.primaryButtonText, styles.primaryButtonTextApplied]}>
                        {DIAGNOSIS_CARD_TEXT.buttons.applied}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {DIAGNOSIS_CARD_TEXT.buttons.applyRewrite}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
              {showStartPractice && onStartPractice && (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.primaryButton}
                  onPress={onStartPractice}
                  activeOpacity={0.8}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                >
                  <Text style={styles.primaryButtonText}>{DIAGNOSIS_CARD_TEXT.buttons.startPractice}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* 应用状态标记 */}
          {appliedStatus !== 'pending' && (
            <View style={styles.statusMark}>
              <View style={[
                styles.statusDot,
                appliedStatus === 'applied' && styles.statusDotApplied,
                appliedStatus === 'ignored' && styles.statusDotIgnored,
                appliedStatus === 'manually_modified' && styles.statusDotModified,
              ]} />
              <Text style={styles.statusText}>
                {appliedStatus === 'applied' && DIAGNOSIS_CARD_TEXT.statusLabels.applied}
                {appliedStatus === 'ignored' && DIAGNOSIS_CARD_TEXT.statusLabels.ignored}
                {appliedStatus === 'manually_modified' && DIAGNOSIS_CARD_TEXT.statusLabels.manuallyModified}
              </Text>
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** 卡片布局常量（必须定义在 StyleSheet.create 之前） */
const CARD = {
  accentBorderWidth: 4,
  evidenceBulletOffset: -1,
  explanationLineHeight: typography.md.lineHeight + 1,
  statusDotSize: 8,
} as const;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  card: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginVertical: spacing.sm,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.base,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerIcon: {
    fontSize: typography.lg.fontSize,
  },
  headerTitle: {
    fontSize: typography.headingXs.fontSize,
    fontWeight: typography.headingXs.fontWeight,
    lineHeight: typography.headingXs.lineHeight,
    color: colors.textPrimary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerMeta: {
    fontSize: typography.md.fontSize,
    color: colors.textMuted,
  },
  headerMetaDot: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
  },
  expandIcon: {
    fontSize: typography.md.fontSize,
    color: colors.textDisabled,
    marginLeft: spacing.sm,
  },
  tagRow: {
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.base,
    gap: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tagWrapper: {
    marginRight: spacing.md,
  },
  strengthsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.base,
    gap: spacing.sm,
  },
  strengthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
  },
  appliedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  strengthIcon: {
    fontSize: 12,
  },
  strengthText: {
    fontSize: typography.xs.fontSize,
    color: colors.success,
    fontWeight: '500',
  },
  details: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.base,
    gap: spacing.base,
  },
  syndromeBlock: {
    gap: spacing.md,
    borderLeftWidth: CARD.accentBorderWidth,
    paddingLeft: spacing.md,
  },
  syndromeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  evidenceSection: {
    gap: spacing.sm,
  },
  sectionLabel: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  evidenceItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingLeft: spacing.sm,
    backgroundColor: colors.bgOverlayL1,
    borderRadius: radius.base,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.base,
  },
  evidenceBullet: {
    fontSize: typography.base.fontSize,
    color: colors.textDisabled,
    marginTop: CARD.evidenceBulletOffset,
  },
  evidenceText: {
    flex: 1,
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    fontStyle: 'italic',
    lineHeight: typography.md.lineHeight,
  },
  explanation: {
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    lineHeight: CARD.explanationLineHeight,
    paddingLeft: spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginTop: spacing.sm,
  },
  // ── 改写建议块（左侧品牌紫色边条）──
  rewriteBlock: {
    borderLeftWidth: CARD.accentBorderWidth,
    borderLeftColor: colors.brand,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.base,
    padding: spacing.base,
    gap: spacing.md,
  },
  rewriteTitle: {
    fontSize: typography.md.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  rewriteItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  rewriteNum: {
    fontSize: typography.md.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  rewriteText: {
    flex: 1,
    fontSize: typography.md.fontSize,
    color: colors.textSecondary,
    lineHeight: typography.md.lineHeight,
  },
  // ── 按钮行 ──
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'flex-end',
    marginTop: spacing.sm,
  },
  primaryButton: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.brand,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonApplied: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.success,
  },
  primaryButtonText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textOnBrand,
  },
  primaryButtonTextApplied: {
    color: colors.success,
  },
  secondaryButton: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.bgOverlayL1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: typography.base.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  // ── 状态标记 ──
  statusMark: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  statusDot: {
    width: CARD.statusDotSize,
    height: CARD.statusDotSize,
    borderRadius: radius.full,
  },
  statusDotApplied: {
    backgroundColor: colors.success,
  },
  statusDotIgnored: {
    backgroundColor: colors.textDisabled,
  },
  statusDotModified: {
    backgroundColor: colors.warning,
  },
  statusText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
  },
  });
}

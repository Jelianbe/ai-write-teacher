import { memo, useMemo } from 'react';
import { Text, TouchableOpacity, StyleSheet, Animated, View } from 'react-native';
import { DiagnosisCard } from '../diagnosis/DiagnosisCard';
import { Icon } from '@/components/shared/Icon';
import { PracticeTaskCard } from '../diagnosis/PracticeTaskCard';
import { EvaluationReportPanel } from '../profile/EvaluationReportPanel';
import { PhaseUpgradeCard, PartialAgreementCard, PhaseSummaryCard, DiagnosisFailedCard } from './message-cards';
import { radius, spacing, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { parseJson } from '@/db/index';
import type { Message, DiagnosisResult, Syndrome, TeachingSubphase, ReferencedItem, MessageType, TeachingPhase, Severity } from '@/types/db';
import type { PracticeTask } from '@/store/practice-store';
import type { TeachingState } from '@/types/profile';
import type { EvaluationData, SyndromeEvaluationDetail } from '@/types/display';

interface MessageBubbleProps {
  message: Message;
  index: number;
  totalCount: number;
  isStreaming: boolean;
  streamingBubble: boolean;
  isPendingUserMessage: boolean;
  breathAnim: Animated.Value;
  syndromeTeachingStates: Record<string, TeachingState>;
  onLongPress: (message: Message) => void;
  latestDiagnosis: DiagnosisResult | null;
  activePracticeTask: PracticeTask | null;
  diagnosisConfirmationStatus: Record<string, 'pending' | 'confirmed' | 'disputed' | 'partial'>;
  trainingResult: 'passed' | 'partial' | 'failed' | null;
  isP2Phase: boolean;
  currentSubphase: TeachingSubphase | null;
  primaryRef: ReferencedItem | null;
  onStartPractice: () => void;
  onJumpToChapter: () => void;
  onConfirmDiagnosis: (syndromeId: string, level: 'confirmed' | 'partial') => void;
  onDisputeDiagnosis: (syndromeId: string) => void;
  onSubmitPractice: (content: string) => void;
  onSkipPractice: () => void;
  onSetTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => void;
  onSetSubphase: (subphase: TeachingSubphase | null) => void;
  evaluationReports: Record<string, EvaluationData>;
  onDismissEvaluationReport: (messageId: string) => void;
  onRetryLastMessage: () => void;
  onSaveToFile?: (message: Message) => void;
  onAdoptToChapter?: (message: Message) => void;
}

/** 格式化消息时间戳为 HH:mm */
function formatMessageTime(timestamp: number): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  index,
  totalCount,
  isStreaming,
  streamingBubble,
  isPendingUserMessage,
  breathAnim,
  syndromeTeachingStates,
  onLongPress,
  latestDiagnosis,
  activePracticeTask,
  diagnosisConfirmationStatus,
  trainingResult,
  isP2Phase,
  currentSubphase,
  primaryRef,
  onStartPractice,
  onJumpToChapter,
  onConfirmDiagnosis,
  onDisputeDiagnosis,
  onSubmitPractice,
  onSkipPractice,
  onSetTrainingResult,
  onSetSubphase,
  evaluationReports,
  onDismissEvaluationReport,
  onRetryLastMessage,
  onSaveToFile,
  onAdoptToChapter,
}: MessageBubbleProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const isLastAssistant = message.role === 'assistant' && index === totalCount - 1;
  const showDiagnosis = isLastAssistant && latestDiagnosis && latestDiagnosis.syndromes.length > 0;
  const hasRewriteContent = message.role === 'assistant' &&
    (message.content.includes('改写') || message.content.includes('修改') || message.content.includes('建议'));

  const parseCardPayload = <T,>(contentType: MessageType): T | null => {
    if (message.message_type !== contentType) return null;
    return parseJson<T | null>(message.content, null);
  };

  return (
    <Animated.View style={streamingBubble ? { opacity: breathAnim } : undefined}>
      {/* 消息卡片渲染分支 */}
      {message.message_type === 'phase_upgrade' && (() => {
        const payload = parseCardPayload<{ from: TeachingPhase; to: TeachingPhase }>('phase_upgrade');
        if (!payload) return null;
        return (
          <PhaseUpgradeCard
            fromPhase={payload.from}
            toPhase={payload.to}
            onContinue={() => {
              // TODO: 调用 insertImplicitUserMessage 并刷新
            }}
            onViewProfile={() => {
              // TODO: 导航到学员画像页面
            }}
          />
        );
      })()}

      {message.message_type === 'partial_agreement' && (() => {
        const payload = parseCardPayload<{ syndromeId: string; syndromeName: string; severity: Severity }>('partial_agreement');
        if (!payload) return null;
        return (
          <PartialAgreementCard
            syndromeId={payload.syndromeId}
            syndromeName={payload.syndromeName}
            severity={payload.severity}
            onSubmit={(feedback: string) => {
              // TODO: 调用 insertImplicitUserMessage 并刷新
              console.log('[PartialAgreementCard] onSubmit', feedback);
            }}
            onSkip={() => {
              // TODO: 调用 insertImplicitUserMessage 并刷新
            }}
          />
        );
      })()}

      {message.message_type === 'phase_summary' && (() => {
        const payload = parseCardPayload<{
          result: 'passed' | 'partial' | 'failed';
          resolvedSyndromeCount: number;
          trainingCount: number;
          trend: 'improving' | 'stable' | 'worsening';
          syndromeChanges: SyndromeEvaluationDetail[];
        }>('phase_summary');
        if (!payload) return null;
        return (
          <PhaseSummaryCard
            result={payload.result}
            resolvedSyndromeCount={payload.resolvedSyndromeCount}
            trainingCount={payload.trainingCount}
            trend={payload.trend}
            syndromeChanges={payload.syndromeChanges}
            onContinueTraining={() => {
              // TODO: 继续训练
            }}
            onViewProfile={() => {
              // TODO: 查看学员画像
            }}
            onBackToChat={() => {
              // TODO: 返回对话
            }}
          />
        );
      })()}

      {message.message_type === 'diagnosis_failed' && (() => {
        const payload = parseCardPayload<{ failureCount: number }>('diagnosis_failed');
        if (!payload) return null;
        return (
          <DiagnosisFailedCard
            failureCount={payload.failureCount}
            onAddContent={() => {
              // TODO: 补充内容
            }}
            onContinueChat={() => {
              // TODO: 继续对话
            }}
          />
        );
      })()}

      {/* AUDIT-REF-5: 诊断结果卡片 — 确定性触发，不依赖 AI 标记 */}
      {message.message_type === 'diagnosis_result' && (() => {
        const payload = parseCardPayload<{
          syndromeCount: number;
          syndromes: Array<{ syndrome_id: string; name: string; severity: Severity; evidence_count: number }>;
          suggestedActions: string[];
          confidence: number;
        }>('diagnosis_result');
        if (!payload) return null;
        return (
          <DiagnosisCard
            syndromes={payload.syndromes.map(s => ({
              syndrome_id: s.syndrome_id,
              name: s.name,
              severity: s.severity,
              evidence: [],
              explanation: '',
            }))}
            suggestedActions={payload.suggestedActions}
            confidence={payload.confidence}
            showStartPractice={isP2Phase && currentSubphase === 'DIAGNOSIS'}
            onStartPractice={onStartPractice}
            showJumpButton={primaryRef?.ref_type === 'chapter'}
            onJumpToChapter={onJumpToChapter}
            confirmationStatus={diagnosisConfirmationStatus}
            onConfirmDiagnosis={onConfirmDiagnosis}
            onDisputeDiagnosis={onDisputeDiagnosis}
            syndromeTeachingStates={syndromeTeachingStates}
          />
        );
      })()}

      {/* AUDIT-REF-5: 引用变更卡片 */}
      {message.message_type === 'reference_change' && (() => {
        const payload = parseCardPayload<{ action: string; refType: string; refTitle: string }>('reference_change');
        if (!payload) return null;
        const actionLabel = payload.action === 'set_primary' ? '已切换主引用'
          : payload.action === 'add' ? '已添加引用'
          : '已移除引用';
        return (
          <View style={styles.referenceChangeCard}>
            <Text style={styles.referenceChangeIcon}>
              {payload.action === 'set_primary' ? '📌' : payload.action === 'add' ? '➕' : '➖'}
            </Text>
            <View style={styles.referenceChangeInfo}>
              <Text style={styles.referenceChangeLabel}>{actionLabel}</Text>
              <Text style={styles.referenceChangeTitle}>{payload.refTitle}</Text>
            </View>
          </View>
        );
      })()}

      {/* 默认气泡渲染 */}
      {!message.message_type || message.message_type === 'chat' ? (
        <>
          {message.role === 'user' ? (
            <View style={styles.userMessageContainer}>
              {/* 章节引用卡片 */}
              {primaryRef && primaryRef.ref_type === 'chapter' && (
                <View style={styles.chapterRefCard}>
                  <Text style={styles.chapterRefIcon}>📄</Text>
                  <View style={styles.chapterRefInfo}>
                    <Text style={styles.chapterRefTitle} numberOfLines={1}>
                      {primaryRef.title || '未命名章节'}
                    </Text>
                  </View>
                </View>
              )}
              <TouchableOpacity accessibilityRole="button"
                style={[
                  styles.bubble,
                  styles.userBubble,
                  message.status === 'failed' && styles.failedBubble,
                  isPendingUserMessage && styles.pendingBubble,
                ]}
                onLongPress={() => onLongPress(message)}
                activeOpacity={0.9}
              >
                <Text style={[styles.bubbleText, styles.userBubbleText]}>
                  {message.content}
                </Text>
              </TouchableOpacity>
              {message.status === 'failed' && (
                <TouchableOpacity accessibilityRole="button"
                  style={styles.retryButton}
                  onPress={onRetryLastMessage}
                  disabled={isStreaming}
                  activeOpacity={0.8}
                  hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
                >
                  <Icon name="⚠" size={14} color={colors.danger} />
                  <Text style={styles.retryText}>发送失败，点击重试</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.assistantMessageContainer}>
              <View style={styles.avatarContainer}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>月</Text>
                </View>
              </View>
              <View style={styles.assistantContent}>
                <TouchableOpacity accessibilityRole="button"
                  style={[
                    styles.bubble,
                    styles.assistantBubble,
                    message.status === 'failed' && styles.failedBubble,
                  ]}
                  onLongPress={() => onLongPress(message)}
                  activeOpacity={0.9}
                >
                  <Text style={[styles.bubbleText, styles.assistantBubbleText]}>
                    {message.content}
                  </Text>
                </TouchableOpacity>
                <View style={styles.messageMetaRow}>
                  <Text style={styles.timestamp}>
                    {formatMessageTime(message.timestamp)}
                  </Text>
                  <View style={styles.actionBtnGroup}>
                    {hasRewriteContent && onAdoptToChapter && !streamingBubble && (
                      <TouchableOpacity accessibilityRole="button"
                        accessibilityLabel="采纳到章节"
                        accessibilityHint="将 AI 改写内容保存到对应章节"
                        style={styles.adoptActionBtn}
                        onPress={() => onAdoptToChapter(message)}
                        activeOpacity={0.7}
                        hitSlop={{ top: 12, bottom: 12, left: 2, right: 2 }}
                      >
                        <Icon name="📥" size={12} color={colors.success} />
                      <Text style={styles.adoptActionBtnText}>采纳到章节</Text>
                      </TouchableOpacity>
                    )}
                    {onSaveToFile && !streamingBubble && (
                      <TouchableOpacity accessibilityRole="button"
                        style={styles.saveActionBtn}
                        onPress={() => onSaveToFile(message)}
                        activeOpacity={0.7}
                        hitSlop={{ top: 12, bottom: 12, left: 2, right: 2 }}
                      >
                        <Icon name="💾" size={12} color={colors.brand} />
                        <Text style={styles.saveActionBtnText}>保存到文件</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            </View>
          )}
          {showDiagnosis && !activePracticeTask && (
            <DiagnosisCard
              syndromes={latestDiagnosis.syndromes as Syndrome[]}
              suggestedActions={latestDiagnosis.suggested_actions || []}
              confidence={latestDiagnosis.confidence || 0.8}
              showStartPractice={isP2Phase && currentSubphase === 'DIAGNOSIS'}
              onStartPractice={onStartPractice}
              showJumpButton={primaryRef?.ref_type === 'chapter'}
              onJumpToChapter={onJumpToChapter}
              confirmationStatus={diagnosisConfirmationStatus}
              onConfirmDiagnosis={onConfirmDiagnosis}
              onDisputeDiagnosis={onDisputeDiagnosis}
              syndromeTeachingStates={syndromeTeachingStates}
            />
          )}
          {showDiagnosis && activePracticeTask && (
            <PracticeTaskCard
              task={activePracticeTask}
              onSubmit={onSubmitPractice}
              onSkip={onSkipPractice}
              submitting={isStreaming}
              trainingResult={trainingResult}
              onDismissResult={() => onSetTrainingResult(null)}
              onRetry={() => {
                onSetTrainingResult(null);
                onSetSubphase('PRACTICE');
              }}
            />
          )}
          {message.role === 'assistant' && evaluationReports[message.id] && (
            <EvaluationReportPanel
              evaluation={evaluationReports[message.id]}
              onDismiss={() => onDismissEvaluationReport(message.id)}
            />
          )}
        </>
      ) : null}
    </Animated.View>
  );
});

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    // ── 用户消息容器 ──
    userMessageContainer: {
      alignItems: 'flex-end',
      marginBottom: spacing.md,
    },

    // ── 章节引用卡片 ──
    chapterRefCard: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'stretch',
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.base,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      marginBottom: spacing.md,
      gap: spacing.md,
    },
    chapterRefIcon: {
      fontSize: 16,
      flexShrink: 0,
    },
    chapterRefInfo: {
      flex: 1,
      minWidth: 0,
    },
    chapterRefTitle: {
      fontSize: typography.md.fontSize,
      fontWeight: '500',
      color: colors.textSecondary,
      lineHeight: typography.md.lineHeight,
    },

    // ── AI 消息容器 ──
    assistantMessageContainer: {
      flexDirection: 'row',
      gap: spacing.md,
      marginBottom: spacing.md,
    },
    avatarContainer: {
      flexShrink: 0,
      paddingTop: spacing.xs,
    },
    avatar: {
      width: spacing.xxxl,
      height: spacing.xxxl,
      borderRadius: radius.full,
      backgroundColor: colors.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      fontSize: typography.base.fontSize,
      fontWeight: typography.base.fontWeight,
      color: colors.textOnBrand,
    },
    assistantContent: {
      flex: 1,
      minWidth: 0,
    },

    // ── 气泡通用 ──
    bubble: {
      maxWidth: '80%',
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.xl2,
    },
    userBubble: {
      alignSelf: 'flex-end',
      backgroundColor: colors.brand,
      borderBottomRightRadius: radius.sm,
    },
    assistantBubble: {
      alignSelf: 'flex-start',
      backgroundColor: colors.bgApp,
      borderWidth: 1,
      borderColor: colors.border,
      borderBottomLeftRadius: radius.sm,
    },

    // ── 气泡文字 ──
    bubbleText: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
    },
    userBubbleText: {
      color: colors.textOnBrand,
    },
    assistantBubbleText: {
      color: colors.textPrimary,
    },

    // ── 时间戳 ──
    timestamp: {
      fontSize: typography.xs.fontSize,
      lineHeight: typography.xs.lineHeight,
      color: colors.textTertiary,
    },
    // ── 消息元信息行（时间戳 + 操作按钮）──
    messageMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
      paddingLeft: spacing.sm,
    },
    actionBtnGroup: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    adoptActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      backgroundColor: colors.successSoft,
      borderRadius: radius.md,
    },
    adoptActionBtnText: {
      fontSize: typography.xs.fontSize,
      color: colors.success,
      fontWeight: '500',
    },
    saveActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      backgroundColor: colors.brandSoft,
      borderRadius: radius.md,
    },
    saveActionBtnText: {
      fontSize: typography.xs.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },

    // ── 状态 ──
    failedBubble: {
      backgroundColor: colors.dangerBg,
      borderWidth: 1,
      borderColor: colors.danger,
    },
    pendingBubble: {
      opacity: 0.6,
    },
    retryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-end',
      gap: 4,
      marginRight: 4,
      marginBottom: spacing.md,
      paddingVertical: 4,
      paddingHorizontal: spacing.md,
    },
    retryIcon: {
      fontSize: typography.base.fontSize,
      color: colors.danger,
    },
    retryText: {
      fontSize: typography.base.fontSize,
      color: colors.danger,
      fontWeight: '500',
    },

    // ── 引用变更卡片 ──
    referenceChangeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl2,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      marginBottom: spacing.md,
      gap: spacing.md,
      maxWidth: '90%',
    },
    referenceChangeIcon: {
      fontSize: 16,
      flexShrink: 0,
    },
    referenceChangeInfo: {
      flex: 1,
      minWidth: 0,
    },
    referenceChangeLabel: {
      fontSize: typography.xs.fontSize,
      color: colors.textTertiary,
      lineHeight: typography.xs.lineHeight,
    },
    referenceChangeTitle: {
      fontSize: typography.md.fontSize,
      fontWeight: '500',
      color: colors.textPrimary,
      lineHeight: typography.md.lineHeight,
    },
  });
}

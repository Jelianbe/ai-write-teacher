import { Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { DiagnosisCard } from '../diagnosis/DiagnosisCard';
import { PracticeTaskCard } from '../diagnosis/PracticeTaskCard';
import { EvaluationReportPanel } from '../profile/EvaluationReportPanel';
import { PhaseUpgradeCard, PartialAgreementCard, PhaseSummaryCard, DiagnosisFailedCard } from './message-cards';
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
}

export function MessageBubble({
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
}: MessageBubbleProps) {
  const isLastAssistant = message.role === 'assistant' && index === totalCount - 1;
  const showDiagnosis = isLastAssistant && latestDiagnosis && latestDiagnosis.syndromes.length > 0;

  // 解析消息卡片 JSON 内容
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-constraint
  const parseCardPayload = <T extends unknown>(contentType: MessageType): T | null => {
    if (message.message_type !== contentType) return null;
    try {
      return JSON.parse(message.content) as T;
    } catch {
      return null;
    }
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

      {/* 默认气泡渲染 */}
      {!message.message_type || message.message_type === 'chat' ? (
        <>
          <TouchableOpacity
            style={[
              styles.bubble,
              message.role === 'user' ? styles.userBubble : styles.assistantBubble,
              message.status === 'failed' && styles.failedBubble,
              isPendingUserMessage && styles.pendingBubble,
            ]}
            onLongPress={() => onLongPress(message)}
            activeOpacity={0.9}
          >
            <Text style={styles.bubbleText}>{message.content}</Text>
          </TouchableOpacity>
          {message.status === 'failed' && (
            <TouchableOpacity
              style={styles.retryButton}
              onPress={onRetryLastMessage}
              disabled={isStreaming}
              activeOpacity={0.8}
            >
              <Text style={styles.retryIcon}>⚠</Text>
              <Text style={styles.retryText}>发送失败，点击重试</Text>
            </TouchableOpacity>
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
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    marginBottom: 8,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#6366f1',
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  failedBubble: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#ef4444',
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
    marginBottom: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  retryIcon: {
    fontSize: 13,
    color: '#ef4444',
  },
  retryText: {
    fontSize: 13,
    color: '#ef4444',
    fontWeight: '500',
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 15,
    color: '#1f2937',
    lineHeight: 20,
  },
});

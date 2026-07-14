import { Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { DiagnosisCard } from '../diagnosis/DiagnosisCard';
import { PracticeTaskCard } from '../diagnosis/PracticeTaskCard';
import { EvaluationReportPanel } from '../profile/EvaluationReportPanel';
import type { Message, DiagnosisResult, Syndrome, TeachingSubphase, ReferencedItem } from '@/types/db';
import type { PracticeTask } from '@/store/practice-store';
import type { TeachingState } from '@/types/profile';
import type { EvaluationData } from '@/types/display';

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

  return (
    <Animated.View style={streamingBubble ? { opacity: breathAnim } : undefined}>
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

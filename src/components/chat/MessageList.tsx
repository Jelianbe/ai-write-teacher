import {
  FlatList,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { MessageBubble } from './MessageBubble';
import type { Message, DiagnosisResult, TeachingSubphase, ReferencedItem } from '@/types/db';
import type { PracticeTask } from '@/store/practice-store';
import type { TeachingState } from '@/types/profile';
import type { EvaluationData } from '@/types/display';

interface MessageListProps {
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  syndromeTeachingStates: Record<string, TeachingState>;
  latestDiagnosis: DiagnosisResult | null;
  showDeleteConfirm: { messageId: string; sessionId: string } | null;
  deletingMessageId: string | null;
  onLongPressMessage: (message: Message) => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  flatListRef: React.RefObject<FlatList<Message>>;
  breathAnim: Animated.Value;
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

export function MessageList({
  messages,
  isStreaming,
  streamingContent,
  syndromeTeachingStates,
  latestDiagnosis,
  showDeleteConfirm,
  deletingMessageId,
  onLongPressMessage,
  onConfirmDelete,
  onCancelDelete,
  flatListRef,
  breathAnim,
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
}: MessageListProps) {
  const data: Message[] = [...messages];
  if (isStreaming && streamingContent) {
    data.push({
      id: '__streaming__',
      session_id: '',
      role: 'assistant',
      content: streamingContent,
      timestamp: 0,
    });
  }

  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
  const lastUserMessageId = lastUserMessage?.id;

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isStreamingBubble = item.id === '__streaming__';
    const isPendingUserMessage =
      isStreaming && item.role === 'user' && item.id === lastUserMessageId;

    return (
      <MessageBubble
        message={item}
        index={index}
        totalCount={data.length}
        isStreaming={isStreaming}
        streamingBubble={isStreamingBubble}
        isPendingUserMessage={isPendingUserMessage}
        breathAnim={breathAnim}
        syndromeTeachingStates={syndromeTeachingStates}
        onLongPress={onLongPressMessage}
        latestDiagnosis={latestDiagnosis}
        activePracticeTask={activePracticeTask}
        diagnosisConfirmationStatus={diagnosisConfirmationStatus}
        trainingResult={trainingResult}
        isP2Phase={isP2Phase}
        currentSubphase={currentSubphase}
        primaryRef={primaryRef}
        onStartPractice={onStartPractice}
        onJumpToChapter={onJumpToChapter}
        onConfirmDiagnosis={onConfirmDiagnosis}
        onDisputeDiagnosis={onDisputeDiagnosis}
        onSubmitPractice={onSubmitPractice}
        onSkipPractice={onSkipPractice}
        onSetTrainingResult={onSetTrainingResult}
        onSetSubphase={onSetSubphase}
        evaluationReports={evaluationReports}
        onDismissEvaluationReport={onDismissEvaluationReport}
        onRetryLastMessage={onRetryLastMessage}
      />
    );
  };

  return (
    <>
      <FlatList
        ref={flatListRef}
        data={data}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
      />
      {showDeleteConfirm && (
        <View style={styles.deleteConfirmOverlay}>
          <View style={styles.deleteConfirmModal}>
            <Text style={styles.deleteConfirmTitle}>确认删除</Text>
            <Text style={styles.deleteConfirmMessage}>确定要删除这条消息吗？此操作不可撤销。</Text>
            <View style={styles.deleteConfirmButtons}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                onPress={onCancelDelete}
              >
                <Text style={styles.deleteCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteConfirmButton}
                onPress={onConfirmDelete}
                disabled={deletingMessageId !== null}
              >
                <Text style={styles.deleteConfirmText}>
                  {deletingMessageId !== null ? '删除中...' : '删除'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: 16,
  },
  deleteConfirmOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  deleteConfirmModal: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    marginHorizontal: 32,
    width: '80%',
  },
  deleteConfirmTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 8,
    textAlign: 'center',
  },
  deleteConfirmMessage: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  deleteConfirmButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  deleteCancelButton: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    alignItems: 'center',
  },
  deleteCancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
  deleteConfirmButton: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: '#ef4444',
    borderRadius: 10,
    alignItems: 'center',
  },
  deleteConfirmText: {
    fontSize: 15,
    color: '#ffffff',
    fontWeight: '500',
  },
});

import { useCallback, useMemo } from 'react';
import {
  FlatList,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { MessageBubble } from './MessageBubble';
import { ThinkingIndicator } from './ThinkingIndicator';
import type { Message, DiagnosisResult, TeachingSubphase, ReferencedItem } from '@/types/db';
import type { PracticeTask } from '@/store/practice-store';
import type { TeachingState } from '@/types/profile';
import type { EvaluationData } from '@/types/display';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';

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
  onSaveToFile?: (message: Message) => void;
  onAdoptToChapter?: (message: Message) => void;
  /** 系统卡片/TODO 回调使用：写入一条隐式用户消息 */
  onInsertImplicitUserMessage?: (text: string) => void | Promise<void>;
  /** Teacher 建议卡片：跳过此建议 */
  onSkipTeacherSuggestion?: (suggestionId: string) => void | Promise<void>;
  /** Teacher 建议卡片：开始练习 */
  onStartPracticeFromSuggestion?: (suggestionId: string, syndromeId: string) => void | Promise<void>;
  /** Teacher 建议卡片：查看详情 */
  onViewSyndromeDetail?: (syndromeId: string, syndromeName: string) => void;
  /** 跳转到学员画像（阶段升级/总结卡片使用）*/
  onNavigateToStudentProfile?: () => void;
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
  onSaveToFile,
  onAdoptToChapter,
  onInsertImplicitUserMessage,
  onSkipTeacherSuggestion,
  onStartPracticeFromSuggestion,
  onViewSyndromeDetail,
  onNavigateToStudentProfile,
}: MessageListProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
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

  const renderMessage = useCallback(
    ({ item, index }: { item: Message; index: number }) => {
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
          onSaveToFile={onSaveToFile}
          onAdoptToChapter={onAdoptToChapter}
          onInsertImplicitUserMessage={onInsertImplicitUserMessage}
          onSkipTeacherSuggestion={onSkipTeacherSuggestion}
          onStartPracticeFromSuggestion={onStartPracticeFromSuggestion}
          onViewSyndromeDetail={onViewSyndromeDetail}
          onNavigateToStudentProfile={onNavigateToStudentProfile}
        />
      );
    },
    [
      data.length,
      isStreaming,
      lastUserMessageId,
      breathAnim,
      syndromeTeachingStates,
      latestDiagnosis,
      activePracticeTask,
      diagnosisConfirmationStatus,
      trainingResult,
      isP2Phase,
      currentSubphase,
      primaryRef,
      onLongPressMessage,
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
      onInsertImplicitUserMessage,
      onSkipTeacherSuggestion,
      onStartPracticeFromSuggestion,
      onViewSyndromeDetail,
      onNavigateToStudentProfile,
    ]
  );

  return (
    <>
      <FlatList
        ref={flatListRef}
        data={data}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListFooterComponent={
          isStreaming && !streamingContent ? <ThinkingIndicator mode="default" /> : null
        }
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
              <TouchableOpacity accessibilityRole="button"
                style={styles.deleteCancelButton}
                onPress={onCancelDelete}
                hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
              >
                <Text style={styles.deleteCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={styles.deleteConfirmButton}
                onPress={onConfirmDelete}
                disabled={deletingMessageId !== null}
                hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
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

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    list: {
      padding: spacing.lg,
    },
    deleteConfirmOverlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlayStrong,
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000,
    },
    deleteConfirmModal: {
      backgroundColor: colors.bgCard,
      borderRadius: radius.xl2,
      padding: spacing.xxl - spacing.md,
      marginHorizontal: spacing.xxxl - spacing.md,
      width: '80%',
    },
    deleteConfirmTitle: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.md,
      textAlign: 'center',
    },
    deleteConfirmMessage: {
      fontSize: typography.base.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: spacing.xl - spacing.sm,
      lineHeight: typography.base.lineHeight,
    },
    deleteConfirmButtons: {
      flexDirection: 'row',
      gap: spacing.base,
    },
    deleteCancelButton: {
      flex: 1,
      paddingVertical: spacing.base,
      backgroundColor: colors.bgSubtle,
      borderRadius: radius.xl,
      alignItems: 'center',
    },
    deleteCancelText: {
      fontSize: 15,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    deleteConfirmButton: {
      flex: 1,
      paddingVertical: spacing.base,
      backgroundColor: colors.danger,
      borderRadius: radius.xl,
      alignItems: 'center',
    },
    deleteConfirmText: {
      fontSize: 15,
      color: colors.textOnBrand,
      fontWeight: '500',
    },
  });
}

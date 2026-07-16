import { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useChatStore, getLastSessionId } from '@/store/chat-store';
import { useDiagnosisStore } from '@/store/diagnosis-store';
import { usePracticeStore } from '@/store/practice-store';
import { useModalStore } from '@/store/modal-store';
import { useBookStore } from '@/store/book-store';
import { ChatHeader } from '@/components/chat/ChatHeader';
import { MessageList } from '@/components/chat/MessageList';
import { ChatInput } from '@/components/chat/ChatInput';
import { QuickChips } from '@/components/chat/QuickChips';
import { TaskPanel } from '@/components/chat/TaskPanel';
import { ReferencePicker } from '@/components/reference/ReferencePicker';
import { ReferenceBar } from '@/components/reference/ReferenceBar';
import { SessionDrawer } from '@/components/chat/SessionDrawer';
import { AttitudeSuggestionBanner } from '@/components/chat/AttitudeSuggestionBanner';
import { StudentProfilePanel } from '@/components/profile/StudentProfilePanel';
import { AbandonPracticeModal } from '@/components/modals/AbandonPracticeModal';
import { SyndromeDetailModal } from '@/components/diagnosis/SyndromeDetailModal';
import { FileUploadModal } from '@/components/reference/FileUploadModal';
import { OnboardingQuestionnaire } from '@/components/profile/OnboardingQuestionnaire';
import { colors, spacing, typography } from '@/config/theme';
import { addReference } from '@/db/dao/reference-dao';
import { getOnboardingData, updateOnboardingData } from '@/db/dao/student-model-dao';
import type { Message, TeachingPhase, TeachingSubphase, RefType, ReferencedItem } from '@/types/db';
import { runProgressiveDiagnosis } from '@/services/progressive-diagnosis';
import { useDiagnosis } from '@/hooks/useDiagnosis';
import { usePractice } from '@/hooks/usePractice';

const PHASE_LABELS: Record<TeachingPhase, string> = {
  P0_ENGAGE: '建立投入',
  P1_WORLD: '暴露问题',
  P2_PRACTICE_LOOP: '训练循环',
  P3_TRAINING: '深度训练',
  P4_REVIEW: '复盘阶段',
};

const SUBPHASE_OPTIONS: TeachingSubphase[] = ['DIAGNOSIS', 'PRACTICE', 'FEEDBACK'];

const SUBPHASE_DISPLAY: Record<TeachingSubphase, string> = {
  DIAGNOSIS: '诊断',
  PRACTICE: '练习',
  FEEDBACK: '反馈',
};

export default function ChatPage() {
  const params = useLocalSearchParams<{ sessionId?: string; startDiagnosis?: string; chapterId?: string }>();
  const router = useRouter();
  const {
    messages,
    isStreaming,
    streamingContent,
    error,
    currentAttitude,
    currentPhase,
    currentSubphase,
    initSession,
    sendMessage,
    setAttitude,
    setSubphase,
    clearError,
    setError,
    currentSessionId,
    sessions,
    switchSession,
    createAndSwitchSession,
    saveDraft,
    loadDraft,
    deleteMessage,
    showDeleteConfirmDialog,
    hideDeleteConfirmDialog,
    showDeleteConfirm,
    deletingMessageId,
    retryLastMessage,
  } = useChatStore();

  const {
    diagnosisConfirmationStatus,
    confirmDiagnosis,
    disputeDiagnosis,
    syndromeTeachingStates,
    loadSyndromeTeachingStates,
  } = useDiagnosisStore();

  const {
    activePracticeTask,
    submitPractice,
    skipPractice,
    trainingResult,
    setTrainingResult,
  } = usePracticeStore();

  const {
    attitudeSuggestion,
    dismissAttitudeSuggestion,
    evaluationReports,
    dismissEvaluationReport,
    studentProfile,
    showStudentProfile,
    openStudentProfile,
    closeStudentProfile,
    showAbandonPractice,
    cancelAbandonPractice,
    confirmAbandonPractice,
    showSyndromeDetail,
    debugSyndrome,
    debugDismissSyndromeDetail,
  } = useModalStore();

  const { refreshChapterDiagnosis } = useBookStore();

  const [input, setInput] = useState('');
  const [showTaskPanel, setShowTaskPanel] = useState(false);
  const [showReferencePicker, setShowReferencePicker] = useState(false);
  const [showSessionDrawer, setShowSessionDrawer] = useState(false);
  const [primaryRef, setPrimaryRef] = useState<ReferencedItem | null>(null);
  const [lastSuggestionTime, setLastSuggestionTime] = useState<number | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [allReferences, setAllReferences] = useState<ReferencedItem[]>([]);
  const flatListRef = useRef<FlatList<Message>>(null);
  const initializedRef = useRef(false);
  const diagnosisStartedRef = useRef(false);
  const breathAnim = useRef(new Animated.Value(1)).current;

  const {
    activeProblems,
    latestDiagnosis,
    loadActiveProblems,
    loadLatestDiagnosis,
    handleMarkComplete,
    checkAttitudeSuggestion,
  } = useDiagnosis({
    currentSessionId,
    currentAttitude,
    currentPhase,
    messages,
    lastSuggestionTime,
    setLastSuggestionTime,
  });

  const {
    handleStartPractice,
    handleJumpToChapter,
    handleNextSubphase,
  } = usePractice({
    latestDiagnosis,
    primaryRef,
    currentSubphase,
    subphaseOptions: SUBPHASE_OPTIONS,
    currentSessionId,
  });

  const handleUploadFile = () => {
    setShowUploadModal(true);
  };

  const handleUploadComplete = async (_manuscriptId: string, firstChapterId: string) => {
    loadPrimaryReference();
    try {
      const { getChapter } = await import('@/db/dao/basic-dao');
      const chapter = await getChapter(firstChapterId);
      if (chapter) {
        await runProgressiveDiagnosis(
          { content: chapter.content, title: chapter.title },
          (content) => {
            sendMessage(content);
          },
          () => {},
        );
      }
    } catch (e) {
      console.warn('自动诊断失败', e);
    }
  };

  useEffect(() => {
    if (!isStreaming) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, {
          toValue: 0.6,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(breathAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isStreaming, breathAnim]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    bootstrap();
  }, [params.sessionId]);

  const bootstrap = async () => {
    let sessionId: string | undefined;
    if (params.sessionId) {
      sessionId = params.sessionId;
      await initSession(sessionId);
    } else {
      const lastId = await getLastSessionId();
      if (lastId) {
        sessionId = lastId;
        await initSession(sessionId);
      } else {
        await initSession();
        sessionId = useChatStore.getState().currentSessionId ?? undefined;
      }
    }

    // 检测是否需要显示问卷
    if (sessionId) {
      const onboarding = await getOnboardingData(sessionId);
      if (!onboarding) {
        setShowOnboarding(true);
      }
    }
  };

  useEffect(() => {
    if (!currentSessionId) {
      setPrimaryRef(null);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;

    loadPrimaryReference();
    loadLatestDiagnosis();
    if (currentSessionId) {
      loadSyndromeTeachingStates(currentSessionId);
    }
    setInput(loadDraft());

    if (params.startDiagnosis === 'true' && params.chapterId && !diagnosisStartedRef.current) {
      diagnosisStartedRef.current = true;
      timer = setTimeout(() => {
        if (active) sendDiagnosisMessage(params.chapterId!);
      }, 500);
    }

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [currentSessionId]);

  const sendDiagnosisMessage = async (chapterId: string) => {
    const { getChapter } = await import('@/db/dao/basic-dao');
    const chapter = await getChapter(chapterId);
    if (!chapter) return;

    const result = await runProgressiveDiagnosis(
      { content: chapter.content, title: chapter.title },
      (content) => {
        sendMessage(content);
      },
      (phase, current, total) => {
        if (__DEV__) {
          console.log(`[Progressive] ${phase}: ${current}/${total}`);
        }
      },
    );

    if (!result) {
      const diagnosisPrompt = `请对以下章节内容进行写作诊断分析：\n\n【${chapter.title}】\n\n${chapter.content}`;
      await sendMessage(diagnosisPrompt);
    }

    // 诊断完成后刷新章节诊断快照，供 manuscript-detail 页使用
    setTimeout(() => {
      refreshChapterDiagnosis(chapterId);
    }, 1000);
  };

  const loadPrimaryReference = async () => {
    if (!currentSessionId) {
      setPrimaryRef(null);
      setAllReferences([]);
      return;
    }
    const { listReferencesOfSession } = await import('@/db/dao/reference-dao');
    const refs = await listReferencesOfSession(currentSessionId);
    setAllReferences(refs);
    const primary = refs.find((r) => r.is_primary === 1);
    setPrimaryRef(primary ?? null);
  };

  useEffect(() => {
    if (currentSessionId && currentPhase === 'P2_PRACTICE_LOOP') {
      loadActiveProblems();
    }
  }, [currentSessionId, currentPhase, loadActiveProblems]);

  const handleAcceptAttitudeSuggestion = async () => {
    if (!attitudeSuggestion) return;
    await setAttitude(attitudeSuggestion.targetLevel);
    dismissAttitudeSuggestion();
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    saveDraft('');
    setTrainingResult(null);
    await sendMessage(trimmed);
    loadLatestDiagnosis();
    setTimeout(() => checkAttitudeSuggestion(), 500);
  };

  const handleConfirmDiagnosis = async (syndromeId: string, level: 'confirmed' | 'partial') => {
    if (!currentSessionId) return;
    try {
      await confirmDiagnosis(currentSessionId, syndromeId, level);
    } catch (e) {
      setError(e instanceof Error ? e.message : '确认失败');
    }
  };

  const handleDisputeDiagnosis = async (syndromeId: string) => {
    if (!currentSessionId) return;
    try {
      await disputeDiagnosis(currentSessionId, syndromeId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '质疑失败');
    }
  };

  const handleSubmitPractice = async (content: string) => {
    if (!currentSessionId) return;
    await submitPractice(currentSessionId, content);
    await setSubphase('FEEDBACK');
    await sendMessage(content, (result) => {
      usePracticeStore.getState().setTrainingResult(result);
    });
  };

  const handleSkipPractice = async () => {
    await skipPractice();
    await setSubphase('DIAGNOSIS');
  };

  const handleConfirmAbandonPractice = async () => {
    await confirmAbandonPractice();
    usePracticeStore.getState().resetPracticeState();
    await setSubphase('DIAGNOSIS');
  };

  const handleInputChange = (text: string) => {
    setInput(text);
    saveDraft(text);
  };

  const handleQuickChipSelect = (chip: { prompt: string }) => {
    if (isStreaming) return;
    setInput('');
    saveDraft('');
    sendMessage(chip.prompt);
    loadLatestDiagnosis();
    setTimeout(() => checkAttitudeSuggestion(), 500);
  };

  const handleLongPressMessage = (message: Message) => {
    if (message.role !== 'user') return;
    showDeleteConfirmDialog(message.session_id, message.id);
  };

  const handleConfirmDelete = () => {
    if (showDeleteConfirm) {
      deleteMessage(showDeleteConfirm.messageId);
    }
  };

  const handleSwitchSession = async (sessionId: string) => {
    setShowSessionDrawer(false);
    await switchSession(sessionId);
    useDiagnosisStore.getState().resetDiagnosisState();
    usePracticeStore.getState().resetPracticeState();
    useModalStore.getState().resetModalState();
  };

  const handleCreateSession = async () => {
    setShowSessionDrawer(false);
    await createAndSwitchSession();
    useDiagnosisStore.getState().resetDiagnosisState();
    usePracticeStore.getState().resetPracticeState();
    useModalStore.getState().resetModalState();
  };

  const handleSelectReference = async (refType: RefType, refId: string, _title: string) => {
    if (!currentSessionId) return;
    try {
      await addReference(currentSessionId, refType, refId, { isPrimary: true });
      loadPrimaryReference();
    } catch (e) {
      console.warn('添加引用失败', e);
    }
  };

  const isP2Phase = currentPhase === 'P2_PRACTICE_LOOP';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ChatHeader
        currentAttitude={currentAttitude}
        currentPhase={currentPhase}
        currentSubphase={currentSubphase}
        onAttitudeChange={setAttitude}
        onSubphaseChange={setSubphase}
        onNextSubphase={handleNextSubphase}
        onOpenSessionDrawer={() => setShowSessionDrawer(true)}
        onOpenProfile={openStudentProfile}
        phaseLabels={PHASE_LABELS}
        subphaseDisplay={SUBPHASE_DISPLAY}
        subphaseOptions={SUBPHASE_OPTIONS}
      />

      {primaryRef && (
        <View style={styles.breadcrumbBar}>
          <TouchableOpacity onPress={() => router.push('/bookshelf')}>
            <Text style={styles.breadcrumbItem}>书架</Text>
          </TouchableOpacity>
          <Text style={styles.breadcrumbSeparator}>›</Text>
          {primaryRef.ref_type === 'chapter' && primaryRef.manuscript_id && (
            <>
              <Text style={styles.breadcrumbItem}>作品</Text>
              <Text style={styles.breadcrumbSeparator}>›</Text>
            </>
          )}
          <Text style={styles.breadcrumbItemActive}>
            {primaryRef.title || (primaryRef.ref_type === 'chapter' ? '章节' : '作品')}
          </Text>
        </View>
      )}

      {attitudeSuggestion && (
        <AttitudeSuggestionBanner
          suggestion={attitudeSuggestion}
          onAccept={handleAcceptAttitudeSuggestion}
          onDismiss={dismissAttitudeSuggestion}
        />
      )}

      <ReferenceBar
        references={allReferences}
        sessionId={currentSessionId ?? ''}
        onPressPicker={() => setShowReferencePicker(true)}
        onReferencesChanged={loadPrimaryReference}
      />

      {isP2Phase && (
        <TouchableOpacity
          style={styles.taskToggle}
          onPress={() => setShowTaskPanel(!showTaskPanel)}
        >
          <Text style={styles.taskToggleText}>
            {showTaskPanel ? '收起任务' : `任务 (${activeProblems.length})`}
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.mainContent}>
        {messages.length === 0 && (
          <View style={styles.welcomeSection}>
            <View style={styles.welcomeAvatar}>
              <Text style={styles.welcomeAvatarText}>月</Text>
            </View>
            <Text style={styles.welcomeTitle}>你好，我是月笙</Text>
            <Text style={styles.welcomeSubtitle}>你的专属写作教练，随时帮你诊断和提升写作</Text>
          </View>
        )}

        {isP2Phase && showTaskPanel && (
          <View style={styles.taskPanelContainer}>
            <TaskPanel
              problems={activeProblems}
              onMarkComplete={handleMarkComplete}
            />
          </View>
        )}

        <MessageList
          messages={messages}
          isStreaming={isStreaming}
          streamingContent={streamingContent}
          syndromeTeachingStates={syndromeTeachingStates}
          latestDiagnosis={latestDiagnosis}
          showDeleteConfirm={showDeleteConfirm}
          deletingMessageId={deletingMessageId}
          onLongPressMessage={handleLongPressMessage}
          onConfirmDelete={handleConfirmDelete}
          onCancelDelete={hideDeleteConfirmDialog}
          flatListRef={flatListRef as React.RefObject<FlatList<Message>>}
          breathAnim={breathAnim}
          activePracticeTask={activePracticeTask}
          diagnosisConfirmationStatus={diagnosisConfirmationStatus}
          trainingResult={trainingResult}
          isP2Phase={isP2Phase}
          currentSubphase={currentSubphase}
          primaryRef={primaryRef}
          onStartPractice={handleStartPractice}
          onJumpToChapter={handleJumpToChapter}
          onConfirmDiagnosis={handleConfirmDiagnosis}
          onDisputeDiagnosis={handleDisputeDiagnosis}
          onSubmitPractice={handleSubmitPractice}
          onSkipPractice={handleSkipPractice}
          onSetTrainingResult={setTrainingResult}
          onSetSubphase={setSubphase}
          evaluationReports={evaluationReports}
          onDismissEvaluationReport={dismissEvaluationReport}
          onRetryLastMessage={retryLastMessage}
        />
      </View>

      {error && (
        <View style={styles.errorBar}>
          <Text style={styles.errorText} numberOfLines={2}>
            {error}
          </Text>
          <TouchableOpacity onPress={clearError}>
            <Text style={styles.errorClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Quick diagnostic chips - shown when not streaming and in early phases */}
      {!isStreaming && !isP2Phase && !attitudeSuggestion && (
        <QuickChips onSelect={handleQuickChipSelect} />
      )}

      <ChatInput
        input={input}
        isStreaming={isStreaming}
        onInputChange={handleInputChange}
        onSend={handleSend}
        onUploadFile={handleUploadFile}
      />

      <StudentProfilePanel
        visible={showStudentProfile}
        profile={studentProfile}
        onClose={closeStudentProfile}
      />

      <AbandonPracticeModal
        visible={showAbandonPractice}
        onContinue={cancelAbandonPractice}
        onConfirmSkip={handleConfirmAbandonPractice}
      />

      <SyndromeDetailModal
        visible={showSyndromeDetail}
        syndrome={debugSyndrome}
        onClose={debugDismissSyndromeDetail}
      />

      <ReferencePicker
        visible={showReferencePicker}
        onClose={() => setShowReferencePicker(false)}
        onSelect={handleSelectReference}
      />
      <FileUploadModal
        visible={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onUploadComplete={handleUploadComplete}
      />
      <SessionDrawer
        visible={showSessionDrawer}
        sessions={sessions}
        currentSessionId={currentSessionId}
        onSelect={handleSwitchSession}
        onCreate={handleCreateSession}
        onClose={() => setShowSessionDrawer(false)}
      />

      <OnboardingQuestionnaire
        visible={showOnboarding}
        onComplete={async (data) => {
          if (currentSessionId) {
            await updateOnboardingData(currentSessionId, data);
          }
          setShowOnboarding(false);
        }}
        onSkip={() => setShowOnboarding(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  // ── 欢迎区块 ──
  welcomeSection: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
  },
  welcomeAvatar: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  welcomeAvatarText: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.textOnBrand,
  },
  welcomeTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: typography.xl.fontWeight,
    lineHeight: typography.xl.lineHeight,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  welcomeSubtitle: {
    fontSize: typography.base.fontSize,
    lineHeight: typography.base.lineHeight,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.bgSubtle,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.md,
  },
  breadcrumbItem: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
  },
  breadcrumbSeparator: {
    fontSize: typography.base.fontSize,
    color: colors.textDisabled,
  },
  breadcrumbItemActive: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  taskToggle: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.bgApp,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  taskToggleText: {
    fontSize: typography.base.fontSize,
    color: colors.brand,
    fontWeight: '500',
  },
  mainContent: {
    flex: 1,
    flexDirection: 'column',
  },
  taskPanelContainer: {
    height: 200,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  errorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.dangerBg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.dangerBorder,
  },
  errorText: {
    flex: 1,
    fontSize: typography.base.fontSize,
    color: colors.dangerText,
  },
  errorClose: {
    fontSize: typography.lg.fontSize,
    color: colors.dangerText,
    paddingHorizontal: spacing.md,
  },
});

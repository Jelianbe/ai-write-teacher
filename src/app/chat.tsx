import { useEffect, useState, useRef, useMemo } from 'react';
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
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useChatStore } from '@/store/chat-store';
import { useDiagnosisStore } from '@/store/diagnosis-store';
import { usePracticeStore } from '@/store/practice-store';
import { useTeacherSuggestionStore } from '@/store/teacher-suggestion-store';
import { useModalStore } from '@/store/modal-store';
import { useBookStore } from '@/store/book-store';
import { ChatHeader } from '@/components/chat/ChatHeader';
import { MessageList } from '@/components/chat/MessageList';
import { ChatInput } from '@/components/chat/ChatInput';
import { QuickChips } from '@/components/chat/QuickChips';
import { TaskPanel } from '@/components/chat/TaskPanel';
import { AttitudeSuggestionBanner } from '@/components/chat/AttitudeSuggestionBanner';
import { Breadcrumb } from '@/components/shared/Breadcrumb';
import { Icon } from '@/components/shared/Icon';
import { ChatWelcome } from '@/components/chat/ChatWelcome';
import { ChatModals } from '@/components/chat/ChatModals';
import { AdoptToChapterSheet } from '@/components/modals/AdoptToChapterSheet';
import { EncouragementText } from '@/components/chat/EncouragementText';
import { MilestoneCelebration } from '@/components/shared/MilestoneCelebration';
import { colors, spacing, typography, animations } from '@/config/theme';
import { CHAT_DELAYS } from '@/config/shared-constants';
import { addReference } from '@/db/dao/reference-dao';
import { resolveSuggestion } from '@/db/dao/teacher-suggestion-dao';
import { parseMentions } from '@/services/mention-parser';
import { insertImplicitUserMessage } from '@/services/message-card-service';
import type { Message, TeachingPhase, TeachingSubphase, RefType } from '@/types/db';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';
import { runProgressiveDiagnosis } from '@/services/progressive-diagnosis';
import { useDiagnosis } from '@/hooks/useDiagnosis';
import { usePractice } from '@/hooks/usePractice';
import { useBootstrap } from '@/hooks/useBootstrap';
import { usePrimaryReference } from '@/hooks/usePrimaryReference';
import { logWarn, logInfo } from '@/services/error-logger';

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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    sessionId?: string;
    startDiagnosis?: string;
    chapterId?: string;
    entryPoint?: string;
    manuscriptId?: string;
    manuscriptTitle?: string;
  }>();

  const safePaddingTop = useMemo(() => insets.top, [insets.top]);
  const safePaddingBottom = useMemo(() => Math.max(0, insets.bottom), [insets.bottom]);

  // ── Stores ──
  const {
    messages, isStreaming, streamingContent, error,
    currentAttitude, currentPhase, currentSubphase,
    sendMessage, setAttitude, setSubphase, clearError, setError,
    currentSessionId, sessions, switchSession, createAndSwitchSession,
    saveDraft, loadDraft, deleteMessage,
    showDeleteConfirmDialog, hideDeleteConfirmDialog, showDeleteConfirm, deletingMessageId,
    retryLastMessage,
  } = useChatStore();

  const {
    diagnosisConfirmationStatus, confirmDiagnosis, disputeDiagnosis,
    syndromeTeachingStates, loadSyndromeTeachingStates,
  } = useDiagnosisStore();

  const {
    activePracticeTask, submitPractice, skipPractice,
    trainingResult, setTrainingResult,
  } = usePracticeStore();

  // 教学建议 store：teacherSuggestions 不再由 TaskPanel 使用（统一走消息流 teacher_suggestion 卡片 + store 跳过）
  const {
    loadSuggestions: loadTeacherSuggestions,
    skipSuggestion: skipTeacherSuggestion,
    clearSuggestions: clearTeacherSuggestions,
  } = useTeacherSuggestionStore();

  const {
    attitudeSuggestion, dismissAttitudeSuggestion,
    evaluationReports, dismissEvaluationReport,
    studentProfile, showStudentProfile, openStudentProfile, closeStudentProfile,
    showAbandonPractice, cancelAbandonPractice, confirmAbandonPractice,
    showSyndromeDetail, debugSyndrome, debugDismissSyndromeDetail,
  } = useModalStore();

  const { refreshChapterDiagnosis } = useBookStore();

  // ── Hooks: 初始化 + 引用管理 ──
  const { showOnboarding, setShowOnboarding } = useBootstrap(params);
  const { primaryRef, changeHint, loadPrimaryReference } = usePrimaryReference(currentSessionId);

  // ── Local state ──
  const [input, setInput] = useState('');
  const [showTaskPanel, setShowTaskPanel] = useState(false);
  const [showReferencePicker, setShowReferencePicker] = useState(false);
  const [showSessionDrawer, setShowSessionDrawer] = useState(false);
  const [lastSuggestionTime, setLastSuggestionTime] = useState<number | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [saveToFileVisible, setSaveToFileVisible] = useState(false);
  const [saveToFileContent, setSaveToFileContent] = useState('');
  const [saveToFileBookId, setSaveToFileBookId] = useState('');
  const [saveToFileBookTitle, setSaveToFileBookTitle] = useState('');
  const [adoptSheetVisible, setAdoptSheetVisible] = useState(false);
  const [adoptSheetContent, setAdoptSheetContent] = useState('');
  const [adoptSheetChapterId, setAdoptSheetChapterId] = useState('');
  const [showEncouragement, setShowEncouragement] = useState(false);
  const [encouragementSeed, setEncouragementSeed] = useState(0);
  const [showMilestone, setShowMilestone] = useState(false);

  const flatListRef = useRef<FlatList<Message>>(null);
  const diagnosisStartedRef = useRef(false);
  const hasShownMilestoneRef = useRef(false);
  const breathAnim = useRef(new Animated.Value(1)).current;

  // ── Custom hooks ──
  const {
    activeProblems, latestDiagnosis, loadActiveProblems,
    loadLatestDiagnosis, handleMarkComplete, checkAttitudeSuggestion,
  } = useDiagnosis({ currentSessionId, currentAttitude, currentPhase, messages, lastSuggestionTime, setLastSuggestionTime });

  const { handleStartPractice, handleJumpToChapter, handleNextSubphase } = usePractice({
    latestDiagnosis, primaryRef, currentSubphase,
    subphaseOptions: SUBPHASE_OPTIONS, currentSessionId,
  });

  // ── Breathing animation ──
  useEffect(() => {
    if (!isStreaming) return;
    const breathDuration = animations.duration.slow * 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, { toValue: 0.6, duration: breathDuration, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breathAnim, { toValue: 1, duration: breathDuration, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isStreaming, breathAnim]);

  // ── Session init side effects ──
  useEffect(() => {
    if (!currentSessionId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;

    loadPrimaryReference();
    loadLatestDiagnosis();
    loadSyndromeTeachingStates(currentSessionId);
    loadTeacherSuggestions(currentSessionId);
    setInput(loadDraft());

    if (params.startDiagnosis === 'true' && params.chapterId && !diagnosisStartedRef.current) {
      diagnosisStartedRef.current = true;
      timer = setTimeout(() => { if (active) sendDiagnosisMessage(params.chapterId!); }, CHAT_DELAYS.DIAGNOSIS_AUTO_SEND_MS);
    }
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [currentSessionId]);

  useEffect(() => {
    if (currentSessionId && currentPhase === 'P2_PRACTICE_LOOP') loadActiveProblems();
  }, [currentSessionId, currentPhase, loadActiveProblems]);

  // T-111: 诊断完成后显示鼓励文案和里程碑庆祝
  useEffect(() => {
    if (latestDiagnosis && latestDiagnosis.syndromes.length > 0) {
      setShowEncouragement(true);
      setEncouragementSeed(Date.now());
      // 首次诊断完成时显示里程碑庆祝（仅一次）
      if (!hasShownMilestoneRef.current) {
        hasShownMilestoneRef.current = true;
        setShowMilestone(true);
      }
    }
  }, [latestDiagnosis]);

  // ── Handlers ──
  const sendDiagnosisMessage = async (chapterId: string) => {
    const { getChapter } = await import('@/db/dao/basic-dao');
    const chapter = await getChapter(chapterId);
    if (!chapter) return;
    // T-011 回退：保留 runProgressiveDiagnosis 分块诊断（长文本质量更好）
    const result = await runProgressiveDiagnosis(
      { content: chapter.content, title: chapter.title },
      (content) => sendMessage(content),
      (phase, current, total) => { if (__DEV__) logInfo('[Progressive] 诊断进度', { context: { phase, current, total } }); },
    );
    if (!result) {
      // 修复 LLM 不输出 [YS_DIAGNOSIS]：短文本路径走 sendMessage，需在 user message 显式提醒输出格式
      await sendMessage(`请对以下章节内容进行写作诊断分析：\n\n【${chapter.title}】\n\n${chapter.content}\n\n---\n重要：诊断说明后必须输出 [YS_DIAGNOSIS]...[/YS_DIAGNOSIS] 包裹的 JSON 块，含 syndromes 数组（每条含 syndrome_id/name/severity/evidence/explanation）、suggested_actions（数组）、confidence（0-1）。此结构化数据用于驱动后续教学流程，不可缺少。`);
    }
    setTimeout(() => refreshChapterDiagnosis(chapterId), CHAT_DELAYS.DIAGNOSIS_REFRESH_MS);
  };

  const handleUploadComplete = async (_manuscriptId: string, firstChapterId: string, meta?: {
    title: string; chapterCount: number; totalWords: number;
  }) => {
    loadPrimaryReference();
    if (meta && currentSessionId) {
      try {
        const { insertReferenceChangeCard } = await import('@/services/message-card-service');
        await insertReferenceChangeCard(currentSessionId, { action: 'add', refType: 'manuscript', refTitle: meta.title });
        await useChatStore.getState().loadMessages();
      } catch (cardErr) {
        logWarn('插入上传确认卡片失败', { context: { error: cardErr instanceof Error ? cardErr.message : String(cardErr) } });
      }
    }
    try {
      const { getChapter } = await import('@/db/dao/basic-dao');
      const chapter = await getChapter(firstChapterId);
      if (chapter) {
        // T-011 回退：保留 runProgressiveDiagnosis 分块诊断（长文本质量更好）
        await runProgressiveDiagnosis(
          { content: chapter.content, title: chapter.title },
          (content) => sendMessage(content),
          () => {},
        );
      }
    } catch (e) {
      logWarn('自动诊断失败', { context: { error: e instanceof Error ? e.message : String(e) } });
    }
  };

  const handleAcceptAttitudeSuggestion = async () => {
    if (!attitudeSuggestion) return;
    await setAttitude(attitudeSuggestion.targetLevel);
    dismissAttitudeSuggestion();
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput(''); saveDraft(''); setTrainingResult(null);

    // 解析 @ 引用
    try {
      const { mentions, cleanedText } = await parseMentions(trimmed);
      // 添加解析出的引用
      for (const mention of mentions) {
        if (currentSessionId) {
          await addReference(currentSessionId, mention.refType, mention.refId);
        }
      }
      // 发送清理后的文本
      const textToSend = cleanedText || trimmed;
      if (textToSend.trim()) {
        await sendMessage(textToSend);
        loadPrimaryReference();
      }
      if (mentions.length > 0) {
        loadPrimaryReference();
      }
    } catch {
      // 解析失败时直接发送原文本
      await sendMessage(trimmed);
    }

    loadLatestDiagnosis();
    if (currentSessionId) loadTeacherSuggestions(currentSessionId);
    setTimeout(() => checkAttitudeSuggestion(), CHAT_DELAYS.ATTITUDE_CHECK_MS);
  };

  const handleQuickChipSelect = (chip: { prompt: string }) => {
    if (isStreaming) return;
    setInput(''); saveDraft('');
    sendMessage(chip.prompt).then(() => {
      if (currentSessionId) loadTeacherSuggestions(currentSessionId);
    });
    loadLatestDiagnosis();
    setTimeout(() => checkAttitudeSuggestion(), CHAT_DELAYS.ATTITUDE_CHECK_MS);
  };

  const handleSelectReference = async (refType: RefType, refId: string, title: string) => {
    if (!currentSessionId) return;
    try {
      await addReference(currentSessionId, refType, refId, { isPrimary: true });
      loadPrimaryReference();
      try {
        const { insertReferenceChangeCard } = await import('@/services/message-card-service');
        await insertReferenceChangeCard(currentSessionId, { action: 'set_primary', refType, refTitle: title });
        await useChatStore.getState().loadMessages();
      } catch (cardErr) {
        logWarn('插入引用变更卡片失败', { context: { error: cardErr instanceof Error ? cardErr.message : String(cardErr) } });
      }
    } catch (e) {
      logWarn('添加引用失败', { context: { error: e instanceof Error ? e.message : String(e) } });
    }
  };

  const handleMentionSelect = (mentionPath: string, _title: string) => {
    // 将路径插入到输入框
    setInput(prev => {
      const newText = prev.trim() ? `${prev.trim()} ${mentionPath} ` : `${mentionPath} `;
      saveDraft(newText);
      return newText;
    });
    setShowReferencePicker(false);
  };

  const handleSwitchSession = async (sessionId: string) => {
    setShowSessionDrawer(false);
    clearTeacherSuggestions();
    await switchSession(sessionId);
    useDiagnosisStore.getState().resetDiagnosisState();
    usePracticeStore.getState().resetPracticeState();
    useModalStore.getState().resetModalState();
  };

  const handleCreateSession = async () => {
    setShowSessionDrawer(false);
    clearTeacherSuggestions();
    await createAndSwitchSession();
    useDiagnosisStore.getState().resetDiagnosisState();
    usePracticeStore.getState().resetPracticeState();
    useModalStore.getState().resetModalState();
  };

  const isP2Phase = currentPhase === 'P2_PRACTICE_LOOP';

  // ── C: 新增回调实现 ──
  const handleInsertImplicitUserMessage = async (text: string) => {
    if (!currentSessionId) return;
    try {
      await insertImplicitUserMessage(currentSessionId, text);
      await useChatStore.getState().loadMessages();
    } catch (e) {
      if (__DEV__) console.warn('[chat] 写入隐式用户消息失败', e);
    }
  };

  const handleStartPracticeFromSuggestion = async (suggestionId: string, _syndromeId: string) => {
    if (!currentSessionId) return;
    try {
      await resolveSuggestion(suggestionId);
      await loadTeacherSuggestions(currentSessionId);
    } catch (e) {
      if (__DEV__) console.warn('[chat] 标记建议已处理失败', e);
    }
    // 以 syndromeId 优先的方式启动练习：设置子阶段并触发标准开始练习
    await setSubphase('PRACTICE');
    handleStartPractice();
  };

  const handleViewSyndromeDetail = async (syndromeId: string, syndromeName: string) => {
    // 从 activeProblems 或 diagnosis 历史中查找匹配症候；找不到则构造最小占位
    const matched = (activeProblems.find((p) => p.syndrome_id === syndromeId));
    const tracked: SyndromeTracked = matched
      ? {
          syndrome_id: matched.syndrome_id,
          name: matched.syndrome_name,
          currentSeverity: matched.severity,
          firstSeen: Date.now() / 1000,
          lastSeen: Date.now() / 1000,
          occurrenceCount: 1,
          recentPoints: [],
          trend: 'stable',
        }
      : {
          syndrome_id: syndromeId,
          name: syndromeName || syndromeId,
          currentSeverity: 'L2',
          firstSeen: Date.now() / 1000,
          lastSeen: Date.now() / 1000,
          occurrenceCount: 1,
          recentPoints: [],
          trend: 'stable',
        };
    useModalStore.getState().debugTriggerSyndromeDetail(tracked);
  };

  const handleNavigateToStudentProfile = () => {
    openStudentProfile();
  };

  // ── Render ──
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={[styles.container, { paddingTop: safePaddingTop, paddingBottom: safePaddingBottom }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ChatHeader
          currentAttitude={currentAttitude} currentPhase={currentPhase} currentSubphase={currentSubphase}
          onAttitudeChange={setAttitude} onSubphaseChange={setSubphase} onNextSubphase={handleNextSubphase}
          onOpenSessionDrawer={() => setShowSessionDrawer(true)} onOpenProfile={openStudentProfile}
          phaseLabels={PHASE_LABELS} subphaseDisplay={SUBPHASE_DISPLAY} subphaseOptions={SUBPHASE_OPTIONS}
          entryPoint={params.entryPoint}
          onBack={() => router.back()}
        />

        {(() => {
          let breadcrumbItems: { label: string; onPress?: () => void }[] = [];
          if (params.entryPoint === 'manuscript') {
            breadcrumbItems = [
              { label: '书架', onPress: () => router.push('/bookshelf') },
              {
                label: params.manuscriptTitle || '作品',
                onPress: () => router.push({
                  pathname: '/manuscript-detail',
                  params: { manuscriptId: params.manuscriptId, title: params.manuscriptTitle },
                }),
              },
              { label: '对话' },
            ];
          } else if (primaryRef) {
            breadcrumbItems = [
              { label: '对话', onPress: () => router.push('/chat-list') },
              { label: primaryRef.title || (primaryRef.ref_type === 'chapter' ? '章节' : '作品') },
            ];
          }
          if (breadcrumbItems.length === 0) return null;
          return (
            <View style={styles.breadcrumbBar}>
              <Breadcrumb items={breadcrumbItems} />
            </View>
          );
        })()}

        {attitudeSuggestion && (
          <AttitudeSuggestionBanner
            suggestion={attitudeSuggestion} onAccept={handleAcceptAttitudeSuggestion} onDismiss={dismissAttitudeSuggestion}
          />
        )}

        {changeHint && (
          <View style={styles.referenceToast}>
            <Text style={styles.referenceToastText}>{changeHint}</Text>
          </View>
        )}

        {isP2Phase && (
          <TouchableOpacity accessibilityRole="button" style={styles.taskToggle} onPress={() => setShowTaskPanel(!showTaskPanel)} hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}>
            <Text style={styles.taskToggleText}>{showTaskPanel ? '收起任务' : `任务 (${activeProblems.length})`}</Text>
          </TouchableOpacity>
        )}

        <View style={styles.mainContent}>
          {messages.length === 0 && <ChatWelcome />}
          {showEncouragement && (
            <EncouragementText seed={encouragementSeed} />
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
            messages={messages} isStreaming={isStreaming} streamingContent={streamingContent}
            syndromeTeachingStates={syndromeTeachingStates} latestDiagnosis={latestDiagnosis}
            showDeleteConfirm={showDeleteConfirm} deletingMessageId={deletingMessageId}
            onLongPressMessage={(msg) => { if (msg.role === 'user') showDeleteConfirmDialog(msg.session_id, msg.id); }}
            onConfirmDelete={() => { if (showDeleteConfirm) deleteMessage(showDeleteConfirm.messageId); }}
            onCancelDelete={hideDeleteConfirmDialog}
            flatListRef={flatListRef as React.RefObject<FlatList<Message>>} breathAnim={breathAnim}
            activePracticeTask={activePracticeTask} diagnosisConfirmationStatus={diagnosisConfirmationStatus}
            trainingResult={trainingResult} isP2Phase={isP2Phase} currentSubphase={currentSubphase}
            primaryRef={primaryRef}
            onStartPractice={handleStartPractice} onJumpToChapter={handleJumpToChapter}
            onConfirmDiagnosis={async (syndromeId, level) => {
              if (!currentSessionId) return;
              try { await confirmDiagnosis(currentSessionId, syndromeId, level); }
              catch (e) { setError(e instanceof Error ? e.message : '确认失败'); }
            }}
            onDisputeDiagnosis={async (syndromeId) => {
              if (!currentSessionId) return;
              try { await disputeDiagnosis(currentSessionId, syndromeId); }
              catch (e) { setError(e instanceof Error ? e.message : '质疑失败'); }
            }}
            onSubmitPractice={async (content) => {
              if (!currentSessionId) return;
              await submitPractice(currentSessionId, content);
              await setSubphase('FEEDBACK');
              await sendMessage(content, (result) => usePracticeStore.getState().setTrainingResult(result));
              loadTeacherSuggestions(currentSessionId);
            }}
            onSkipPractice={async () => { await skipPractice(); await setSubphase('DIAGNOSIS'); }}
            onSetTrainingResult={setTrainingResult} onSetSubphase={setSubphase}
            evaluationReports={evaluationReports} onDismissEvaluationReport={dismissEvaluationReport}
            onRetryLastMessage={retryLastMessage}
            onSaveToFile={(msg) => {
              if (!primaryRef?.manuscript_id) { setError('请先关联一本书籍'); return; }
              setSaveToFileContent(msg.content);
              setSaveToFileBookId(primaryRef.manuscript_id);
              setSaveToFileBookTitle(primaryRef.title || '未命名');
              setSaveToFileVisible(true);
            }}
            onAdoptToChapter={(msg) => {
              if (!primaryRef?.manuscript_id) { setError('请先关联一本书籍'); return; }
              setAdoptSheetContent(msg.content);
              setAdoptSheetChapterId(primaryRef.ref_type === 'chapter' ? primaryRef.ref_id : '');
              setAdoptSheetVisible(true);
            }}
            onInsertImplicitUserMessage={handleInsertImplicitUserMessage}
            onSkipTeacherSuggestion={skipTeacherSuggestion}
            onStartPracticeFromSuggestion={handleStartPracticeFromSuggestion}
            onViewSyndromeDetail={handleViewSyndromeDetail}
            onNavigateToStudentProfile={handleNavigateToStudentProfile}
          />
        </View>

        {error && (
          <View style={styles.errorBar}>
            <Text style={styles.errorText} numberOfLines={2}>{error}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={clearError} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}><Icon name="close" size={typography.lg.fontSize} color={colors.dangerText} /></TouchableOpacity>
          </View>
        )}

        {!isStreaming && !isP2Phase && !attitudeSuggestion && <QuickChips onSelect={handleQuickChipSelect} />}

        <ChatInput
          input={input} isStreaming={isStreaming}
          onInputChange={(text) => { setInput(text); saveDraft(text); }}
          onSend={handleSend} onUploadFile={() => setShowUploadModal(true)}
          onMention={() => setShowReferencePicker(true)}
          entryPoint={params.entryPoint}
        />

        <ChatModals
          showStudentProfile={showStudentProfile} studentProfile={studentProfile} onCloseProfile={closeStudentProfile}
          showAbandonPractice={showAbandonPractice} onContinuePractice={cancelAbandonPractice}
          onConfirmSkip={async () => { await confirmAbandonPractice(); usePracticeStore.getState().resetPracticeState(); await setSubphase('DIAGNOSIS'); }}
          showSyndromeDetail={showSyndromeDetail} debugSyndrome={debugSyndrome} onDismissSyndromeDetail={debugDismissSyndromeDetail}
          showReferencePicker={showReferencePicker} onCloseReferencePicker={() => setShowReferencePicker(false)} onSelectReference={handleSelectReference} onMentionSelect={handleMentionSelect}
          showUploadModal={showUploadModal} onCloseUploadModal={() => setShowUploadModal(false)} onUploadComplete={handleUploadComplete}
          showSessionDrawer={showSessionDrawer} sessions={sessions} currentSessionId={currentSessionId}
          onSelectSession={handleSwitchSession} onCreateSession={handleCreateSession} onCloseSessionDrawer={() => setShowSessionDrawer(false)}
          showOnboarding={showOnboarding} onCloseOnboarding={() => setShowOnboarding(false)}
          saveToFileVisible={saveToFileVisible} saveToFileContent={saveToFileContent}
          saveToFileBookId={saveToFileBookId} saveToFileBookTitle={saveToFileBookTitle}
          onCloseSaveToFile={() => setSaveToFileVisible(false)}
        />

        <AdoptToChapterSheet
          visible={adoptSheetVisible}
          onClose={() => setAdoptSheetVisible(false)}
          content={adoptSheetContent}
          manuscriptId={primaryRef?.manuscript_id || ''}
          manuscriptTitle={primaryRef?.title || '未命名'}
          defaultChapterId={adoptSheetChapterId}
          onAdopted={() => {
            // 可选：显示成功提示
          }}
        />

        <MilestoneCelebration
          visible={showMilestone}
          onClose={() => setShowMilestone(false)}
        />
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.bgSubtle,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  referenceToast: {
    backgroundColor: colors.brandSoft, paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm2, alignItems: 'center',
  },
  referenceToastText: { fontSize: typography.sm.fontSize, color: colors.brand, fontWeight: '500' },
  taskToggle: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    backgroundColor: colors.bgApp, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  taskToggleText: { fontSize: typography.base.fontSize, color: colors.brand, fontWeight: '500' },
  mainContent: { flex: 1, flexDirection: 'column' },
  taskPanelContainer: { height: 200, borderBottomWidth: 1, borderBottomColor: colors.border },
  errorBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.dangerBg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.dangerBorder,
  },
  errorText: { flex: 1, fontSize: typography.base.fontSize, color: colors.dangerText },
  errorClose: { fontSize: typography.lg.fontSize, color: colors.dangerText, paddingHorizontal: spacing.md },
});

import { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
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
import { AttitudeIndicator } from '@/components/chat/AttitudeIndicator';
import { SubphaseIndicator } from '@/components/chat/SubphaseIndicator';
import { TaskPanel } from '@/components/chat/TaskPanel';
import { ReferencePicker } from '@/components/reference/ReferencePicker';
import { ReferenceBar } from '@/components/reference/ReferenceBar';
import { SessionDrawer } from '@/components/chat/SessionDrawer';
import { DiagnosisCard } from '@/components/diagnosis/DiagnosisCard';
import { PracticeTaskCard } from '@/components/diagnosis/PracticeTaskCard';
import { AttitudeSuggestionBanner } from '@/components/chat/AttitudeSuggestionBanner';
import { EvaluationReportPanel } from '@/components/profile/EvaluationReportPanel';
import { StudentProfilePanel } from '@/components/profile/StudentProfilePanel';
import { AbandonPracticeModal } from '@/components/modals/AbandonPracticeModal';
import { DiagnosisFailedModal } from '@/components/modals/DiagnosisFailedModal';
import { PhaseUpgradeModal } from '@/components/modals/PhaseUpgradeModal';
import { PartialAgreementModal } from '@/components/modals/PartialAgreementModal';
import { PhaseSummaryModal } from '@/components/modals/PhaseSummaryModal';
import { SyndromeDetailModal } from '@/components/diagnosis/SyndromeDetailModal';
import { FileUploadModal } from '@/components/reference/FileUploadModal';
import { listActiveProblems, resolveProblem, getLatestDiagnosis } from '@/db/dao/diagnosis-dao';
import { suggestAttitudeAdjustment } from '@/services/attitude-advisor.service';
import type { DiagnosisResult, Syndrome } from '@/types/db';
import type { PracticeTask } from '@/store/chat-store';
import { addReference } from '@/db/dao/reference-dao';
import type { Message, TeachingPhase, TeachingSubphase, RefType, ReferencedItem } from '@/types/db';
import { runProgressiveDiagnosis } from '@/services/progressive-diagnosis';

interface ActiveProblemView {
  syndrome_id: string;
  syndrome_name: string;
  severity: 'L1' | 'L2' | 'L3';
}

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
    currentSessionId,
    sessions,
    switchSession,
    createAndSwitchSession,
    activePracticeTask,
    startPractice,
    submitPractice,
    skipPractice,
    attitudeSuggestion,
    suggestAttitude,
    dismissAttitudeSuggestion,
    saveDraft,
    loadDraft,
    deleteMessage,
    showDeleteConfirmDialog,
    hideDeleteConfirmDialog,
    showDeleteConfirm,
    deletingMessageId,
    retryLastMessage,
    diagnosisConfirmationStatus,
    confirmDiagnosis,
    disputeDiagnosis,
    trainingResult,
    setTrainingResult,
    syndromeTeachingStates,
    loadSyndromeTeachingStates,
    // P1 states
    evaluationReports,
    dismissEvaluationReport,
    studentProfile,
    showStudentProfile,
    openStudentProfile,
    closeStudentProfile,
    showAbandonPractice,
    cancelAbandonPractice,
    confirmAbandonPractice,
    showDiagnosisFailed,
    dismissDiagnosisFailed,
    diagnosisFailedCount,
    // P1 弹窗状态
    phaseUpgrade,
    markPhaseUpgradeShown,
    partialAgreement,
    closePartialAgreement,
    submitPartialFeedback,
    showSyndromeDetail,
    debugSyndrome,
    debugDismissSyndromeDetail,
    showPhaseSummary,
    debugPhaseSummary,
    debugDismissPhaseSummary,
  } = useChatStore();

  const [input, setInput] = useState('');
  const [activeProblems, setActiveProblems] = useState<ActiveProblemView[]>([]);
  const [showTaskPanel, setShowTaskPanel] = useState(false);
  const [showReferencePicker, setShowReferencePicker] = useState(false);
  const [showSessionDrawer, setShowSessionDrawer] = useState(false);
  const [primaryRef, setPrimaryRef] = useState<ReferencedItem | null>(null);
  const [latestDiagnosis, setLatestDiagnosis] = useState<DiagnosisResult | null>(null);
  const [lastSuggestionTime, setLastSuggestionTime] = useState<number | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [allReferences, setAllReferences] = useState<ReferencedItem[]>([]);
  const flatListRef = useRef<FlatList<Message>>(null);
  const initializedRef = useRef(false);
  const diagnosisStartedRef = useRef(false);
  const breathAnim = useRef(new Animated.Value(1)).current;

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

  // 流式回复时 AI 气泡呼吸动画（opacity 1 ↔ 0.6）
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
    if (params.sessionId) {
      initSession(params.sessionId);
      return;
    }
    const lastId = await getLastSessionId();
    if (lastId) {
      initSession(lastId);
    } else {
      initSession();
    }
  };

  useEffect(() => {
    if (!currentSessionId) {
      setPrimaryRef(null);
      setLatestDiagnosis(null);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;

    loadPrimaryReference();
    loadLatestDiagnosis();
    loadSyndromeTeachingStates();
    setInput(loadDraft());

    // 自动开始诊断（从章节编辑器跳转过来时）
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
    // 获取章节内容
    const { getChapter } = await import('@/db/dao/basic-dao');
    const chapter = await getChapter(chapterId);
    if (!chapter) return;

    // 长文本走渐进式诊断（MapReduce 分片→汇总）
    const result = await runProgressiveDiagnosis(
      { content: chapter.content, title: chapter.title },
      (content) => {
        // 汇总完成后，将结果注入聊天流程
        sendMessage(content);
      },
      (phase, current, total) => {
        if (__DEV__) {
          console.log(`[Progressive] ${phase}: ${current}/${total}`);
        }
      },
    );

    // 短文本或全部分片失败 → 降级到现有流程
    if (!result) {
      const diagnosisPrompt = `请对以下章节内容进行写作诊断分析：\n\n【${chapter.title}】\n\n${chapter.content}`;
      await sendMessage(diagnosisPrompt);
    }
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
    } else {
      setActiveProblems([]);
    }
  }, [currentSessionId, currentPhase]);

  const loadActiveProblems = async () => {
    if (!currentSessionId) return;
    const problems = await listActiveProblems(currentSessionId);
    setActiveProblems(problems);
  };

  const loadLatestDiagnosis = async () => {
    if (!currentSessionId) {
      setLatestDiagnosis(null);
      return;
    }
    try {
      const row = await getLatestDiagnosis(currentSessionId);
      if (row) {
        const syndromes: Syndrome[] = row.syndromes ? JSON.parse(row.syndromes) : [];
        const suggestedActions: string[] = row.suggested_actions ? JSON.parse(row.suggested_actions) : [];
        setLatestDiagnosis({
          session_id: row.session_id,
          message_id: row.message_id,
          syndromes,
          suggested_actions: suggestedActions,
          root_cause_analysis: row.root_cause_analysis,
          next_focus: row.next_focus,
          confidence: row.confidence,
        });
      } else {
        setLatestDiagnosis(null);
      }
    } catch (e) {
      console.warn('加载诊断结果失败', e);
      setLatestDiagnosis(null);
    }
  };

  const handleStartPractice = () => {
    if (!latestDiagnosis || latestDiagnosis.syndromes.length === 0) return;
    const firstSyndrome = latestDiagnosis.syndromes[0] as Syndrome;
    const task: PracticeTask = {
      syndromeId: firstSyndrome.syndrome_id,
      syndromeName: firstSyndrome.name,
      severity: firstSyndrome.severity,
      taskDescription: `针对「${firstSyndrome.name}」问题，完成一段针对性写作练习。请仔细体会这个问题在你写作中的具体表现，尝试在练习中主动修正。`,
      taskGoal: `在练习中识别并修正「${firstSyndrome.name}」问题，写出更自然流畅的表达。`,
    };
    startPractice(task);
  };

  const handleJumpToChapter = () => {
    if (!primaryRef || primaryRef.ref_type !== 'chapter') return;
    if (primaryRef.manuscript_id) {
      router.push(`/manuscript-detail?id=${primaryRef.manuscript_id}&chapterId=${primaryRef.ref_id}`);
    }
  };

  const checkAttitudeSuggestion = () => {
    if (attitudeSuggestion) return;
    const suggestion = suggestAttitudeAdjustment({
      currentAttitude,
      currentPhase,
      diagnosis: latestDiagnosis,
      messageCount: messages.length,
      lastSuggestionTime,
    });
    if (suggestion) {
      suggestAttitude(suggestion);
      setLastSuggestionTime(Date.now());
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
    setInput('');
    saveDraft('');
    await sendMessage(trimmed);
    loadLatestDiagnosis();
    setTimeout(() => checkAttitudeSuggestion(), 500);
  };

  const handleInputChange = (text: string) => {
    setInput(text);
    saveDraft(text);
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

  const handleMarkComplete = async (syndromeId: string) => {
    if (!currentSessionId) return;
    await resolveProblem(currentSessionId, syndromeId);
    await loadActiveProblems();
  };

  const handleNextSubphase = () => {
    if (!currentSubphase) {
      setSubphase('DIAGNOSIS');
      return;
    }
    const currentIndex = SUBPHASE_OPTIONS.indexOf(currentSubphase);
    const nextIndex = (currentIndex + 1) % SUBPHASE_OPTIONS.length;
    setSubphase(SUBPHASE_OPTIONS[nextIndex]);
  };

  const handleSwitchSession = async (sessionId: string) => {
    setShowSessionDrawer(false);
    await switchSession(sessionId);
  };

  const handleCreateSession = async () => {
    setShowSessionDrawer(false);
    await createAndSwitchSession();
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

  // 预先计算最后一条用户消息 id，用于"发送中"视觉反馈
  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
  const lastUserMessageId = lastUserMessage?.id;

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isLastAssistant =
      item.role === 'assistant' &&
      index === data.length - 1;
    const showDiagnosis = isLastAssistant && latestDiagnosis && latestDiagnosis.syndromes.length > 0;
    const isStreamingBubble = item.id === '__streaming__';
    // 用户最后一条消息在等待 AI 回复时降低 opacity，表达"已发送等待中"
    const isPendingUserMessage =
      isStreaming && item.role === 'user' && item.id === lastUserMessageId;

    return (
      <Animated.View style={isStreamingBubble ? { opacity: breathAnim } : undefined}>
        <TouchableOpacity
          style={[
            styles.bubble,
            item.role === 'user' ? styles.userBubble : styles.assistantBubble,
            item.status === 'failed' && styles.failedBubble,
            isPendingUserMessage && styles.pendingBubble,
          ]}
          onLongPress={() => handleLongPressMessage(item)}
          activeOpacity={0.9}
        >
          <Text style={styles.bubbleText}>{item.content}</Text>
        </TouchableOpacity>
        {item.status === 'failed' && (
          <TouchableOpacity
            style={styles.retryButton}
            onPress={retryLastMessage}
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
            onStartPractice={handleStartPractice}
            showJumpButton={primaryRef?.ref_type === 'chapter'}
            onJumpToChapter={handleJumpToChapter}
            confirmationStatus={diagnosisConfirmationStatus}
            onConfirmDiagnosis={confirmDiagnosis}
            onDisputeDiagnosis={disputeDiagnosis}
            syndromeTeachingStates={syndromeTeachingStates}
          />
        )}
        {showDiagnosis && activePracticeTask && (
          <PracticeTaskCard
            task={activePracticeTask}
            onSubmit={submitPractice}
            onSkip={skipPractice}
            submitting={isStreaming}
            trainingResult={trainingResult}
            onDismissResult={() => setTrainingResult(null)}
            onRetry={() => {
              setTrainingResult(null);
              setSubphase('PRACTICE');
            }}
          />
        )}
        {/* P1-1: 评估报告面板 - 挂载在AI消息上 */}
        {item.role === 'assistant' && evaluationReports[item.id] && (
          <EvaluationReportPanel
            evaluation={evaluationReports[item.id]}
            onDismiss={() => dismissEvaluationReport(item.id)}
          />
        )}
      </Animated.View>
    );
  };

  const isP2Phase = currentPhase === 'P2_PRACTICE_LOOP';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.headerBar}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.sessionButton}
            onPress={() => setShowSessionDrawer(true)}
          >
            <Text style={styles.sessionButtonText}>会话</Text>
          </TouchableOpacity>
          <Text style={styles.phaseLabel}>
            {PHASE_LABELS[currentPhase]}
          </Text>
          {isP2Phase && currentSubphase && (
            <SubphaseIndicator subphase={currentSubphase} />
          )}
        </View>
        <View style={{ flex: 1 }} />
        {isP2Phase && (
          <TouchableOpacity
            style={styles.subphaseSwitch}
            onPress={handleNextSubphase}
          >
            <Text style={styles.subphaseSwitchText}>
              {currentSubphase ? SUBPHASE_DISPLAY[currentSubphase] : '开始'}
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.profileButton}
          onPress={openStudentProfile}
        >
          <Text style={styles.profileButtonText}>画像</Text>
        </TouchableOpacity>
        <AttitudeIndicator
          currentAttitude={currentAttitude}
          onSelect={setAttitude}
        />
      </View>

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
        {isP2Phase && showTaskPanel && (
          <View style={styles.taskPanelContainer}>
            <TaskPanel
              problems={activeProblems}
              onMarkComplete={handleMarkComplete}
            />
          </View>
        )}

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

      <View style={styles.inputBar}>
        <TouchableOpacity
          style={styles.uploadButton}
          onPress={handleUploadFile}
          activeOpacity={0.7}
        >
          <Text style={styles.uploadIcon}>📎</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={handleInputChange}
          placeholder="输入消息..."
          placeholderTextColor="#9ca3af"
          multiline
          editable={!isStreaming}
        />
        <TouchableOpacity
          style={[
            styles.sendButton,
            (!input.trim() || isStreaming) && styles.sendButtonDisabled,
          ]}
          onPress={handleSend}
          disabled={!input.trim() || isStreaming}
        >
          <Text style={styles.sendText}>
            {isStreaming ? '...' : '发送'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* P1-2: 学员画像面板 */}
      <StudentProfilePanel
        visible={showStudentProfile}
        profile={studentProfile}
        onClose={closeStudentProfile}
      />

      {/* P1-4: 放弃训练确认弹窗 */}
      <AbandonPracticeModal
        visible={showAbandonPractice}
        onContinue={cancelAbandonPractice}
        onConfirmSkip={confirmAbandonPractice}
      />

      {/* P1-7: 诊断失败提示弹窗 */}
      <DiagnosisFailedModal
        visible={showDiagnosisFailed}
        failureCount={diagnosisFailedCount}
        onClose={dismissDiagnosisFailed}
        onAddContent={() => {
          dismissDiagnosisFailed();
          setShowReferencePicker(true);
        }}
        onContinueChat={() => {
          dismissDiagnosisFailed();
        }}
      />

      {/* P1-3: 阶段升级弹窗 */}
      <PhaseUpgradeModal
        visible={phaseUpgrade !== null}
        fromPhase={phaseUpgrade?.from ?? 'P0_ENGAGE'}
        toPhase={phaseUpgrade?.to ?? 'P1_WORLD'}
        onContinue={markPhaseUpgradeShown}
        onViewProfile={() => {
          markPhaseUpgradeShown();
          openStudentProfile();
        }}
        onClose={markPhaseUpgradeShown}
      />

      {/* P1-5: 部分认同反馈弹窗 */}
      <PartialAgreementModal
        visible={partialAgreement !== null}
        syndromeId={partialAgreement?.syndromeId ?? ''}
        syndromeName={partialAgreement?.syndromeName ?? ''}
        severity={partialAgreement?.severity ?? 'L2'}
        onSubmit={(feedback, quickOption) => {
          if (partialAgreement) {
            submitPartialFeedback(partialAgreement.syndromeId, quickOption ? `${quickOption}: ${feedback}` : feedback);
          }
        }}
        onSkip={closePartialAgreement}
        onClose={closePartialAgreement}
      />

      {/* P1-6: 阶段总结弹窗 */}
      <PhaseSummaryModal
        visible={showPhaseSummary && debugPhaseSummary !== null}
        result={debugPhaseSummary?.result ?? 'partial'}
        resolvedSyndromeCount={debugPhaseSummary?.resolvedSyndromeCount ?? 0}
        trainingCount={debugPhaseSummary?.trainingCount ?? 0}
        trend={debugPhaseSummary?.trend ?? 'stable'}
        syndromeChanges={debugPhaseSummary?.syndromeChanges ?? []}
        onContinueTraining={debugDismissPhaseSummary}
        onViewProfile={() => {
          debugDismissPhaseSummary();
          openStudentProfile();
        }}
        onBackToChat={debugDismissPhaseSummary}
        onClose={debugDismissPhaseSummary}
      />

      {/* 症候详情弹窗 */}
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

      {showDeleteConfirm && (
        <View style={styles.deleteConfirmOverlay}>
          <View style={styles.deleteConfirmModal}>
            <Text style={styles.deleteConfirmTitle}>确认删除</Text>
            <Text style={styles.deleteConfirmMessage}>确定要删除这条消息吗？此操作不可撤销。</Text>
            <View style={styles.deleteConfirmButtons}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                onPress={hideDeleteConfirmDialog}
              >
                <Text style={styles.deleteCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteConfirmButton}
                onPress={handleConfirmDelete}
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
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9f8fb',
  },
  headerBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sessionButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#eef2ff',
    borderRadius: 8,
  },
  sessionButtonText: {
    fontSize: 13,
    color: '#4f46e5',
    fontWeight: '500',
  },
  profileButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#f0fdf4',
    borderRadius: 8,
    marginRight: 4,
  },
  profileButtonText: {
    fontSize: 13,
    color: '#16a34a',
    fontWeight: '500',
  },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#f9fafb',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    gap: 6,
  },
  breadcrumbItem: {
    fontSize: 13,
    color: '#6366f1',
  },
  breadcrumbSeparator: {
    fontSize: 14,
    color: '#9ca3af',
  },
  breadcrumbItemActive: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '500',
  },
  phaseLabel: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '500',
  },
  subphaseSwitch: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
  },
  subphaseSwitchText: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '500',
  },
  taskToggle: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  taskToggleText: {
    fontSize: 14,
    color: '#6366f1',
    fontWeight: '500',
  },
  mainContent: {
    flex: 1,
    flexDirection: 'column',
  },
  taskPanelContainer: {
    height: 200,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  list: {
    padding: 16,
  },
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
    // 不对称圆角：右下角小圆角，暗示"发出方向"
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
    // 不对称圆角：左下角小圆角，暗示"来源方向"
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 15,
    color: '#1f2937',
    lineHeight: 20,
  },
  errorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#fecaca',
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#dc2626',
  },
  errorClose: {
    fontSize: 16,
    color: '#dc2626',
    paddingHorizontal: 8,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    marginRight: 8,
  },
  sendButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: '#6366f1',
    borderRadius: 20,
  },
  sendButtonDisabled: {
    backgroundColor: '#c7d2fe',
  },
  sendText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  uploadButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    marginRight: 8,
  },
  uploadIcon: {
    fontSize: 20,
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
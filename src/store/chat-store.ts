import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { AttitudeLevel, Message, TeachingPhase, TeachingSubphase, Severity } from '../types/db';
import type { TeachingState } from '../types/profile';
import type { EvaluationData, StudentProfileView } from '../types/display';
import type { SessionWithPhase } from '../db/dao/basic-dao';
import {
  sendMessage as serviceSendMessage,
  initSession as serviceInitSession,
  loadMessages as serviceLoadMessages,
  loadAttitudeState as serviceLoadAttitudeState,
  persistAttitude as servicePersistAttitude,
  loadSubphase as serviceLoadSubphase,
  setSubphase as serviceSetSubphase,
  confirmDiagnosis as serviceConfirmDiagnosis,
  disputeDiagnosis as serviceDisputeDiagnosis,
  loadSyndromeTeachingStates as serviceLoadSyndromeTeachingStates,
} from '../services/chat-service';
import {
  listSessionsWithPhase,
  createBlankSession,
  deleteMessage as daoDeleteMessage,
} from '../db/dao/basic-dao';
import { listActiveProblems } from '../db/dao/diagnosis-dao';
import { perf } from '../services/performance';
import { computeRoundEvaluation } from '../services/evaluation-service';

const LAST_SESSION_KEY = 'yuesheng_last_session_id';

export interface PracticeTask {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  taskDescription: string;
  taskGoal: string;
}

export interface AttitudeSuggestion {
  direction: 'upgrade' | 'downgrade';
  targetLevel: AttitudeLevel;
  reason: string;
}

interface ChatState {
  currentSessionId: string | null;
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  error: string | null;
  currentAttitude: AttitudeLevel;
  currentPhase: TeachingPhase;
  currentSubphase: TeachingSubphase | null;
  sessions: SessionWithPhase[];
  activePracticeTask: PracticeTask | null;
  attitudeSuggestion: AttitudeSuggestion | null;
  messageDraft: Record<string, string>;
  showDeleteConfirm: { sessionId: string; messageId: string } | null;
  deletingMessageId: string | null;
  /** P0-1: 诊断确认状态 */
  diagnosisConfirmationStatus: Record<string, 'pending' | 'confirmed' | 'disputed' | 'partial'>;
  /** P0-2: 训练结果状态 */
  trainingResult: 'passed' | 'partial' | 'failed' | null;
  /** P0-3: 症候教学状态映射 */
  syndromeTeachingStates: Record<string, TeachingState>;

  // ===== P1 展示层状态 =====
  /** P1-1: 当前评估轮次 */
  currentEvaluationRound: number;
  /** P1-1: 挂载在消息上的评估报告 */
  evaluationReports: Record<string, EvaluationData>;
  /** P1-2: 学员画像数据 */
  studentProfile: StudentProfileView | null;
  /** P1-2: 学员画像面板是否显示 */
  showStudentProfile: boolean;
  /** P1-3: 阶段升级弹窗数据 */
  phaseUpgrade: { from: TeachingPhase; to: TeachingPhase } | null;
  /** P1-4: 放弃训练弹窗是否显示 */
  showAbandonPractice: boolean;
  /** P1-5: 部分认同弹窗上下文 */
  partialAgreement: { syndromeId: string; syndromeName: string; severity: Severity } | null;
  /** P1-6: 阶段总结弹窗是否已展示 */
  shownPhaseSummaryForResult: boolean;
  /** P1-7: 连续诊断失败次数 */
  diagnosisFailedCount: number;
  /** P1-7: 诊断失败弹窗是否显示 */
  showDiagnosisFailed: boolean;
}

interface ChatActions {
  initSession: (sessionId?: string) => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  retryLastMessage: () => Promise<void>;
  loadMessages: () => Promise<void>;
  setAttitude: (attitude: AttitudeLevel) => Promise<void>;
  setSubphase: (subphase: TeachingSubphase | null) => Promise<void>;
  clearError: () => void;
  loadSessions: () => Promise<void>;
  switchSession: (id: string) => Promise<void>;
  createAndSwitchSession: () => Promise<void>;
  startPractice: (task: PracticeTask) => Promise<void>;
  submitPractice: (content: string) => Promise<void>;
  skipPractice: () => Promise<void>;
  suggestAttitude: (suggestion: AttitudeSuggestion) => void;
  dismissAttitudeSuggestion: () => void;
  saveDraft: (content: string) => void;
  loadDraft: () => string;
  deleteMessage: (messageId: string) => Promise<void>;
  showDeleteConfirmDialog: (sessionId: string, messageId: string) => void;
  hideDeleteConfirmDialog: () => void;
  /** P0-1: 确认诊断 */
  confirmDiagnosis: (syndromeId: string, level: 'confirmed' | 'partial') => Promise<void>;
  /** P0-1: 质疑诊断 */
  disputeDiagnosis: (syndromeId: string) => Promise<void>;
  /** P0-2: 设置训练结果 */
  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => void;
  /** P0-3: 加载症候教学状态 */
  loadSyndromeTeachingStates: () => Promise<void>;

  // ===== P1 展示层 Actions =====
  /** P1-1: 构建评估报告 */
  buildEvaluationReport: (messageId: string) => Promise<void>;
  /** P1-1: 关闭评估报告 */
  dismissEvaluationReport: (messageId: string) => void;
  /** P1-2: 打开学员画像面板 */
  openStudentProfile: () => void;
  /** P1-2: 关闭学员画像面板 */
  closeStudentProfile: () => void;
  /** P1-3: 标记阶段升级已展示 */
  markPhaseUpgradeShown: () => void;
  /** P1-4: 请求放弃训练 */
  requestAbandonPractice: () => void;
  /** P1-4: 取消放弃训练 */
  cancelAbandonPractice: () => void;
  /** P1-4: 确认放弃训练 */
  confirmAbandonPractice: () => Promise<void>;
  /** P1-5: 打开部分认同弹窗 */
  openPartialAgreement: (syndromeId: string, syndromeName: string, severity: Severity) => void;
  /** P1-5: 关闭部分认同弹窗 */
  closePartialAgreement: () => void;
  /** P1-5: 提交部分认同反馈 */
  submitPartialFeedback: (syndromeId: string, feedback: string) => Promise<void>;
  /** P1-6: 标记阶段总结已展示 */
  markPhaseSummaryShown: () => void;
  /** P1-7: 标记诊断失败 */
  markDiagnosisFailed: () => void;
  /** P1-7: 关闭诊断失败弹窗 */
  dismissDiagnosisFailed: () => void;
}

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  currentSessionId: null,
  messages: [],
  isStreaming: false,
  streamingContent: '',
  error: null,
  currentAttitude: 'doubao',
  currentPhase: 'P0_ENGAGE',
  currentSubphase: null,
  sessions: [],
  activePracticeTask: null,
  attitudeSuggestion: null,
  messageDraft: {},
  showDeleteConfirm: null,
  deletingMessageId: null,
  diagnosisConfirmationStatus: {},
  trainingResult: null,
  syndromeTeachingStates: {},

  // ===== P1 展示层状态初始化 =====
  currentEvaluationRound: 0,
  evaluationReports: {},
  studentProfile: null,
  showStudentProfile: false,
  phaseUpgrade: null,
  showAbandonPractice: false,
  partialAgreement: null,
  shownPhaseSummaryForResult: false,
  diagnosisFailedCount: 0,
  showDiagnosisFailed: false,

  initSession: async (sessionId?: string) => {
    try {
      const id = sessionId ?? await serviceInitSession();
      set({ currentSessionId: id });
      await SecureStore.setItemAsync(LAST_SESSION_KEY, id);
      const { attitude, phase } = await serviceLoadAttitudeState(id);
      const subphase = await serviceLoadSubphase(id);
      set({ currentAttitude: attitude, currentPhase: phase, currentSubphase: subphase });
      await get().loadMessages();
      await get().loadSessions();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '初始化失败' });
    }
  },

  sendMessage: async (content: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) {
      set({ error: '会话未初始化，请稍后重试' });
      return;
    }
    if (get().isStreaming) return;

    const perfMark = `sendMessage:${sessionId}:${Date.now()}`;
    perf.mark(perfMark);

    set({ isStreaming: true, streamingContent: '', error: null, trainingResult: null });

    await serviceSendMessage(
      sessionId,
      content,
      {
        onStream: (delta) => {
          set((state) => ({ streamingContent: state.streamingContent + delta }));
        },
        onComplete: async (fullContent, messageId) => {
          set((state) => ({
            messages: [
              ...state.messages,
              {
                id: messageId,
                session_id: state.currentSessionId!,
                role: 'assistant',
                content: fullContent,
                timestamp: Date.now() / 1000,
                status: 'sent',
              },
            ],
          }));
          const sessionId = get().currentSessionId;
          if (sessionId) {
            try {
              const { phase } = await serviceLoadAttitudeState(sessionId);
              const subphase = await serviceLoadSubphase(sessionId);
              set({ currentPhase: phase, currentSubphase: subphase });
            } catch (e) {
              if (__DEV__) console.warn('[onComplete] 加载状态失败', e);
            }
          }
          try {
            await get().loadSessions();
          } catch (e) {
            if (__DEV__) console.warn('[onComplete] 加载会话列表失败', e);
          }
          perf.measure('chat:sendMessage', perfMark);
          set({ isStreaming: false, streamingContent: '' });
        },
        onError: (error) => {
          get().loadMessages();
          perf.measure('chat:sendMessage:error', perfMark);
          // 标记最后一条用户消息为失败
          set((state) => {
            const msgs = [...state.messages];
            for (let i = msgs.length - 1; i >= 0; i--) {
              if (msgs[i].role === 'user') {
                msgs[i] = { ...msgs[i], status: 'failed' as const };
                break;
              }
            }
            return { messages: msgs, isStreaming: false, streamingContent: '', error };
          });
        },
      },
      { phase: get().currentPhase, attitude: get().currentAttitude },
    );
  },

  retryLastMessage: async () => {
    const msgs = get().messages;
    const lastFailed = [...msgs].reverse().find((m) => m.role === 'user' && m.status === 'failed');
    if (!lastFailed) return;
    // 清除失败标记
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === lastFailed.id ? { ...m, status: 'sent' as const } : m,
      ),
      error: null,
    }));
    await get().sendMessage(lastFailed.content);
  },

  loadMessages: async () => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    const messages = await serviceLoadMessages(sessionId);
    set({ messages });
  },

  setAttitude: async (attitude: AttitudeLevel) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    const prevAttitude = get().currentAttitude;
    set({ currentAttitude: attitude });
    try {
      await servicePersistAttitude(sessionId, attitude);
    } catch (e) {
      set({
        currentAttitude: prevAttitude,
        error: e instanceof Error ? e.message : '态度切换失败',
      });
    }
  },

  setSubphase: async (subphase: TeachingSubphase | null) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    const prevSubphase = get().currentSubphase;
    set({ currentSubphase: subphase });
    try {
      await serviceSetSubphase(sessionId, subphase);
    } catch (e) {
      set({
        currentSubphase: prevSubphase,
        error: e instanceof Error ? e.message : '子阶段切换失败',
      });
    }
  },

  clearError: () => set({ error: null }),

  loadSessions: async () => {
    try {
      const sessions = await listSessionsWithPhase();
      set({ sessions });
    } catch (e) {
      console.warn('加载会话列表失败', e);
    }
  },

  switchSession: async (id: string) => {
    const prevId = get().currentSessionId;
    try {
      set({
        activePracticeTask: null,
        attitudeSuggestion: null,
        diagnosisConfirmationStatus: {},
        trainingResult: null,
        syndromeTeachingStates: {},
        // P1 状态重置
        currentEvaluationRound: 0,
        evaluationReports: {},
        studentProfile: null,
        showStudentProfile: false,
        phaseUpgrade: null,
        showAbandonPractice: false,
        partialAgreement: null,
        shownPhaseSummaryForResult: false,
        diagnosisFailedCount: 0,
        showDiagnosisFailed: false,
      });
      await get().initSession(id);
    } catch (e) {
      set({ currentSessionId: prevId, error: e instanceof Error ? e.message : '切换会话失败' });
    }
  },

  createAndSwitchSession: async () => {
    try {
      const id = await createBlankSession();
      set({
        activePracticeTask: null,
        attitudeSuggestion: null,
        diagnosisConfirmationStatus: {},
        trainingResult: null,
        syndromeTeachingStates: {},
        // P1 状态重置
        currentEvaluationRound: 0,
        evaluationReports: {},
        studentProfile: null,
        showStudentProfile: false,
        phaseUpgrade: null,
        showAbandonPractice: false,
        partialAgreement: null,
        shownPhaseSummaryForResult: false,
        diagnosisFailedCount: 0,
        showDiagnosisFailed: false,
      });
      await get().initSession(id);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '新建会话失败' });
    }
  },

  startPractice: async (task: PracticeTask) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    set({ activePracticeTask: task });
    await get().setSubphase('PRACTICE');
  },

  submitPractice: async (content: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    await get().setSubphase('FEEDBACK');
    await get().sendMessage(content);
  },

  skipPractice: async () => {
    set({ activePracticeTask: null });
    await get().setSubphase('DIAGNOSIS');
  },

  suggestAttitude: (suggestion: AttitudeSuggestion) => {
    set({ attitudeSuggestion: suggestion });
  },

  dismissAttitudeSuggestion: () => {
    set({ attitudeSuggestion: null });
  },

  saveDraft: (content: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    set((state) => ({
      messageDraft: { ...state.messageDraft, [sessionId]: content },
    }));
  },

  loadDraft: () => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return '';
    return get().messageDraft[sessionId] || '';
  },

  deleteMessage: async (messageId: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    set({ deletingMessageId: messageId });
    try {
      await daoDeleteMessage(sessionId, messageId);
      await get().loadMessages();
      set({ showDeleteConfirm: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '删除失败' });
    } finally {
      set({ deletingMessageId: null });
    }
  },

  showDeleteConfirmDialog: (sessionId: string, messageId: string) => {
    set({ showDeleteConfirm: { sessionId, messageId } });
  },

  hideDeleteConfirmDialog: () => {
    set({ showDeleteConfirm: null });
  },

  confirmDiagnosis: async (syndromeId: string, level: 'confirmed' | 'partial') => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;

    const activeProblems = await listActiveProblems(sessionId);
    const problem = activeProblems.find(p => p.syndrome_id === syndromeId);
    if (!problem) return;

    try {
      await serviceConfirmDiagnosis(sessionId, syndromeId, problem.syndrome_name, problem.severity, level);
      set((state) => ({
        diagnosisConfirmationStatus: {
          ...state.diagnosisConfirmationStatus,
          [syndromeId]: level,
        },
      }));
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '确认失败' });
    }
  },

  disputeDiagnosis: async (syndromeId: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;

    const activeProblems = await listActiveProblems(sessionId);
    const problem = activeProblems.find(p => p.syndrome_id === syndromeId);
    if (!problem) return;

    try {
      await serviceDisputeDiagnosis(sessionId, syndromeId, problem.syndrome_name);
      set((state) => ({
        diagnosisConfirmationStatus: {
          ...state.diagnosisConfirmationStatus,
          [syndromeId]: 'disputed',
        },
      }));
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '质疑失败' });
    }
  },

  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => {
    set({ trainingResult: result });
  },

  loadSyndromeTeachingStates: async () => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;

    try {
      const states = await serviceLoadSyndromeTeachingStates(sessionId);
      set({ syndromeTeachingStates: states });
    } catch (e) {
      console.warn('[loadSyndromeTeachingStates] 加载失败', e);
    }
  },

  // ===== P1 展示层 Actions 实现 =====

  buildEvaluationReport: async (messageId: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;

    try {
      const round = get().currentEvaluationRound;
      const evaluation = await computeRoundEvaluation(sessionId, round);
      if (!evaluation) return;

      set((state) => ({
        evaluationReports: {
          ...state.evaluationReports,
          [messageId]: evaluation,
        },
        currentEvaluationRound: state.currentEvaluationRound + 1,
      }));
    } catch (e) {
      console.warn('[buildEvaluationReport] 构建评估报告失败', e);
    }
  },

  dismissEvaluationReport: (messageId: string) => {
    set((state) => {
      const reports = { ...state.evaluationReports };
      delete reports[messageId];
      return { evaluationReports: reports };
    });
  },

  openStudentProfile: () => {
    set({ showStudentProfile: true });
  },

  closeStudentProfile: () => {
    set({ showStudentProfile: false });
  },

  markPhaseUpgradeShown: () => {
    set({ phaseUpgrade: null });
  },

  requestAbandonPractice: () => {
    set({ showAbandonPractice: true });
  },

  cancelAbandonPractice: () => {
    set({ showAbandonPractice: false });
  },

  confirmAbandonPractice: async () => {
    set({ showAbandonPractice: false, activePracticeTask: null });
    await get().setSubphase('DIAGNOSIS');
  },

  openPartialAgreement: (syndromeId: string, syndromeName: string, severity: Severity) => {
    set({
      partialAgreement: { syndromeId, syndromeName, severity },
    });
  },

  closePartialAgreement: () => {
    set({ partialAgreement: null });
  },

  submitPartialFeedback: async (syndromeId: string, feedback: string) => {
    // 简化实现：直接提交反馈并关闭弹窗
    set({ partialAgreement: null });
    // TODO: 实际应该调用服务层提交反馈
    console.log('[submitPartialFeedback]', syndromeId, feedback);
  },

  markPhaseSummaryShown: () => {
    set({ shownPhaseSummaryForResult: true });
  },

  markDiagnosisFailed: () => {
    set((state) => ({
      diagnosisFailedCount: state.diagnosisFailedCount + 1,
      showDiagnosisFailed: true,
    }));
  },

  dismissDiagnosisFailed: () => {
    set({ showDiagnosisFailed: false });
  },
}));

export async function getLastSessionId(): Promise<string | null> {
  return SecureStore.getItemAsync(LAST_SESSION_KEY);
}

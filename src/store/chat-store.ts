import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { AttitudeLevel, Message, TeachingPhase, TeachingSubphase, Severity } from '../types/db';
import type { TeachingState } from '../types/profile';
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
}));

export async function getLastSessionId(): Promise<string | null> {
  return SecureStore.getItemAsync(LAST_SESSION_KEY);
}

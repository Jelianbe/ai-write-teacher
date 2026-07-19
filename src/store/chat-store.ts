import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { AttitudeLevel, Message, TeachingPhase, TeachingSubphase } from '../types/db';
import type { SessionWithPhase } from '../db/dao/basic-dao';
import {
  sendMessage as serviceSendMessage,
  initSession as serviceInitSession,
  loadMessages as serviceLoadMessages,
  loadAttitudeState as serviceLoadAttitudeState,
  persistAttitude as servicePersistAttitude,
  loadSubphase as serviceLoadSubphase,
  setSubphase as serviceSetSubphase,
} from '../services/chat-service';
import {
  listSessionsWithPhase,
  createBlankSession,
  deleteMessage as daoDeleteMessage,
} from '../db/dao/basic-dao';
import { perf } from '../services/performance';
import { logWarn, logError } from '../services/error-logger';

const LAST_SESSION_KEY = 'yuesheng_last_session_id';

export type { PracticeTask } from './practice-store';
export type { AttitudeSuggestion } from './modal-store';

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
  messageDraft: Record<string, string>;
  showDeleteConfirm: { sessionId: string; messageId: string } | null;
  deletingMessageId: string | null;
}

interface ChatActions {
  initSession: (sessionId?: string) => Promise<void>;
  sendMessage: (content: string, onTrainingResult?: (result: 'passed' | 'partial' | 'failed') => void) => Promise<void>;
  retryLastMessage: () => Promise<void>;
  loadMessages: () => Promise<void>;
  setAttitude: (attitude: AttitudeLevel) => Promise<void>;
  setSubphase: (subphase: TeachingSubphase | null) => Promise<void>;
  clearError: () => void;
  setError: (error: string | null) => void;
  loadSessions: () => Promise<void>;
  switchSession: (id: string) => Promise<void>;
  createAndSwitchSession: () => Promise<void>;
  saveDraft: (content: string) => void;
  loadDraft: () => string;
  deleteMessage: (messageId: string) => Promise<void>;
  showDeleteConfirmDialog: (sessionId: string, messageId: string) => void;
  hideDeleteConfirmDialog: () => void;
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
  messageDraft: {},
  showDeleteConfirm: null,
  deletingMessageId: null,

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

  sendMessage: async (content: string, onTrainingResult?: (result: 'passed' | 'partial' | 'failed') => void) => {
    const sessionId = get().currentSessionId;
    if (!sessionId) {
      set({ error: '会话未初始化，请稍后重试' });
      return;
    }
    if (get().isStreaming) return;

    const perfMark = `sendMessage:${sessionId}:${Date.now()}`;
    perf.mark(perfMark);

    set({ isStreaming: true, streamingContent: '', error: null });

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
              logWarn('[onComplete] 加载状态失败', { context: { error: e instanceof Error ? e.message : String(e) } });
            }
          }
          try {
            await get().loadSessions();
          } catch (e) {
            logWarn('[onComplete] 加载会话列表失败', { context: { error: e instanceof Error ? e.message : String(e) } });
          }
          perf.measure('chat:sendMessage', perfMark);
          set({ isStreaming: false, streamingContent: '' });
        },
        onError: (error) => {
          get().loadMessages();
          perf.measure('chat:sendMessage:error', perfMark);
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
      get().currentSubphase ?? undefined,
      onTrainingResult,
    );
  },

  retryLastMessage: async () => {
    const msgs = get().messages;
    const lastFailed = [...msgs].reverse().find((m) => m.role === 'user' && m.status === 'failed');
    if (!lastFailed) return;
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

  setError: (error: string | null) => set({ error }),

  loadSessions: async () => {
    try {
      const sessions = await listSessionsWithPhase();
      set({ sessions, error: null });
    } catch (e) {
      const message = e instanceof Error ? e.message : '加载会话列表失败';
      set({ error: message });
      logError('加载会话列表失败', { category: 'database', context: { operation: 'listSessionsWithPhase', error: message } });
    }
  },

  switchSession: async (id: string) => {
    const prevId = get().currentSessionId;
    try {
      await get().initSession(id);
    } catch (e) {
      set({ currentSessionId: prevId, error: e instanceof Error ? e.message : '切换会话失败' });
    }
  },

  createAndSwitchSession: async () => {
    try {
      const id = await createBlankSession();
      await get().initSession(id);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '新建会话失败' });
    }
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
}));

export async function getLastSessionId(): Promise<string | null> {
  return SecureStore.getItemAsync(LAST_SESSION_KEY);
}

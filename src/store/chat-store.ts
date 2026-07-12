import { create } from 'zustand';
import type { AttitudeLevel, Message, TeachingPhase } from '../types/db';
import {
  sendMessage as serviceSendMessage,
  initSession as serviceInitSession,
  loadMessages as serviceLoadMessages,
  loadAttitudeState as serviceLoadAttitudeState,
  persistAttitude as servicePersistAttitude,
} from '../services/chat-service';

interface ChatState {
  currentSessionId: string | null;
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  error: string | null;
  currentAttitude: AttitudeLevel;
  currentPhase: TeachingPhase;
}

interface ChatActions {
  initSession: () => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  loadMessages: () => Promise<void>;
  setAttitude: (attitude: AttitudeLevel) => Promise<void>;
  clearError: () => void;
}

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  currentSessionId: null,
  messages: [],
  isStreaming: false,
  streamingContent: '',
  error: null,
  currentAttitude: 'doubao',
  currentPhase: 'P0_ENGAGE',

  initSession: async () => {
    try {
      const sessionId = await serviceInitSession();
      set({ currentSessionId: sessionId });
      // 加载态度状态（teaching_state 不存在或为 NULL 时取默认值）
      const { attitude, phase } = await serviceLoadAttitudeState(sessionId);
      set({ currentAttitude: attitude, currentPhase: phase });
      await get().loadMessages();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '初始化失败' });
    }
  },

  sendMessage: async (content: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId || get().isStreaming) return;

    set({ isStreaming: true, streamingContent: '', error: null });

    await serviceSendMessage(
      sessionId,
      content,
      {
        onStream: (delta) => {
          set((state) => ({ streamingContent: state.streamingContent + delta }));
        },
        onComplete: async () => {
          await get().loadMessages();
          // 刷新 currentPhase（commitDiagnosis 可能写入新阶段）
          const sessionId = get().currentSessionId;
          if (sessionId) {
            const { phase } = await serviceLoadAttitudeState(sessionId);
            set({ currentPhase: phase });
          }
          set({ isStreaming: false, streamingContent: '' });
        },
        onError: (error) => {
          // 用户消息已在 sendMessage 内 addMessage 写入 DB，
          // 需刷新消息列表以显示用户消息（AI 回复失败不写入）
          get().loadMessages();
          set({ isStreaming: false, streamingContent: '', error });
        },
      },
      { phase: get().currentPhase, attitude: get().currentAttitude },
    );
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
    // 乐观更新
    set({ currentAttitude: attitude });
    try {
      await servicePersistAttitude(sessionId, attitude);
    } catch (e) {
      // 失败时 revert，避免 UI 与 DB 不一致
      set({
        currentAttitude: prevAttitude,
        error: e instanceof Error ? e.message : '态度切换失败',
      });
    }
  },

  clearError: () => set({ error: null }),
}));

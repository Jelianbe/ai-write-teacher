import { create } from 'zustand';
import type { Message } from '../types/db';
import {
  sendMessage as serviceSendMessage,
  initSession as serviceInitSession,
  loadMessages as serviceLoadMessages,
} from '../services/chat-service';

interface ChatState {
  currentSessionId: string | null;
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  error: string | null;
}

interface ChatActions {
  initSession: () => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
  loadMessages: () => Promise<void>;
  clearError: () => void;
}

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  currentSessionId: null,
  messages: [],
  isStreaming: false,
  streamingContent: '',
  error: null,

  initSession: async () => {
    try {
      const sessionId = await serviceInitSession();
      set({ currentSessionId: sessionId });
      await get().loadMessages();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '初始化失败' });
    }
  },

  sendMessage: async (content: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId || get().isStreaming) return;

    set({ isStreaming: true, streamingContent: '', error: null });

    await serviceSendMessage(sessionId, content, {
      onStream: (delta) => {
        set((state) => ({ streamingContent: state.streamingContent + delta }));
      },
      onComplete: async () => {
        await get().loadMessages();
        set({ isStreaming: false, streamingContent: '' });
      },
      onError: (error) => {
        set({ isStreaming: false, streamingContent: '', error });
      },
    });
  },

  loadMessages: async () => {
    const sessionId = get().currentSessionId;
    if (!sessionId) return;
    const messages = await serviceLoadMessages(sessionId);
    set({ messages });
  },

  clearError: () => set({ error: null }),
}));

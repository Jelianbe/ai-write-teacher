import { create } from 'zustand';
import type { Severity } from '../types/db';
import { useChatStore } from './chat-store';

export interface PracticeTask {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  taskDescription: string;
  taskGoal: string;
}

interface PracticeState {
  activePracticeTask: PracticeTask | null;
  trainingResult: 'passed' | 'partial' | 'failed' | null;
}

interface PracticeActions {
  startPractice: (task: PracticeTask) => Promise<void>;
  submitPractice: (content: string) => Promise<void>;
  skipPractice: () => Promise<void>;
  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => void;
  confirmAbandonPractice: () => Promise<void>;
  resetPracticeState: () => void;
  debugInjectPractice: (task: PracticeTask) => Promise<void>;
}

export const usePracticeStore = create<PracticeState & PracticeActions>((set, get) => ({
  activePracticeTask: null,
  trainingResult: null,

  startPractice: async (task: PracticeTask) => {
    const sessionId = useChatStore.getState().currentSessionId;
    if (!sessionId) return;
    set({ activePracticeTask: task });
    await useChatStore.getState().setSubphase('PRACTICE');
  },

  submitPractice: async (content: string) => {
    const sessionId = useChatStore.getState().currentSessionId;
    if (!sessionId) return;
    await useChatStore.getState().setSubphase('FEEDBACK');
    await useChatStore.getState().sendMessage(content);
  },

  skipPractice: async () => {
    set({ activePracticeTask: null });
    await useChatStore.getState().setSubphase('DIAGNOSIS');
  },

  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => {
    set({ trainingResult: result });
  },

  confirmAbandonPractice: async () => {
    set({ activePracticeTask: null });
    await useChatStore.getState().setSubphase('DIAGNOSIS');
  },

  resetPracticeState: () => {
    set({
      activePracticeTask: null,
      trainingResult: null,
    });
  },

  debugInjectPractice: async (task: PracticeTask) => {
    await get().startPractice(task);
  },
}));

import { create } from 'zustand';
import type { Severity } from '../types/db';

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
  startPractice: (sessionId: string, task: PracticeTask) => Promise<void>;
  submitPractice: (sessionId: string, content: string) => Promise<void>;
  skipPractice: () => Promise<void>;
  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => void;
  confirmAbandonPractice: () => Promise<void>;
  resetPracticeState: () => void;
  debugInjectPractice: (task: PracticeTask) => Promise<void>;
}

export const usePracticeStore = create<PracticeState & PracticeActions>((set) => ({
  activePracticeTask: null,
  trainingResult: null,

  startPractice: async (_sessionId: string, task: PracticeTask) => {
    set({ activePracticeTask: task });
  },

  submitPractice: async (_sessionId: string, _content: string) => {
    set({ activePracticeTask: null });
  },

  skipPractice: async () => {
    set({ activePracticeTask: null });
  },

  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => {
    set({ trainingResult: result });
  },

  confirmAbandonPractice: async () => {
    set({ activePracticeTask: null });
  },

  resetPracticeState: () => {
    set({
      activePracticeTask: null,
      trainingResult: null,
    });
  },

  debugInjectPractice: async (task: PracticeTask) => {
    set({ activePracticeTask: task });
  },
}));

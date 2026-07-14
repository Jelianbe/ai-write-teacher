import { create } from 'zustand';
import type { TeachingState } from '../types/profile';
import {
  confirmDiagnosis as serviceConfirmDiagnosis,
  disputeDiagnosis as serviceDisputeDiagnosis,
  loadSyndromeTeachingStates as serviceLoadSyndromeTeachingStates,
} from '../services/diagnosis-service';
import { listActiveProblems } from '../db/dao/diagnosis-dao';
import { useChatStore } from './chat-store';

interface DiagnosisState {
  diagnosisConfirmationStatus: Record<string, 'pending' | 'confirmed' | 'disputed' | 'partial'>;
  syndromeTeachingStates: Record<string, TeachingState>;
}

interface DiagnosisActions {
  confirmDiagnosis: (syndromeId: string, level: 'confirmed' | 'partial') => Promise<void>;
  disputeDiagnosis: (syndromeId: string) => Promise<void>;
  loadSyndromeTeachingStates: () => Promise<void>;
  resetDiagnosisState: () => void;
}

export const useDiagnosisStore = create<DiagnosisState & DiagnosisActions>((set) => ({
  diagnosisConfirmationStatus: {},
  syndromeTeachingStates: {},

  confirmDiagnosis: async (syndromeId: string, level: 'confirmed' | 'partial') => {
    const sessionId = useChatStore.getState().currentSessionId;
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
      useChatStore.getState().setError(e instanceof Error ? e.message : '确认失败');
    }
  },

  disputeDiagnosis: async (syndromeId: string) => {
    const sessionId = useChatStore.getState().currentSessionId;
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
      useChatStore.getState().setError(e instanceof Error ? e.message : '质疑失败');
    }
  },

  loadSyndromeTeachingStates: async () => {
    const sessionId = useChatStore.getState().currentSessionId;
    if (!sessionId) return;

    try {
      const states = await serviceLoadSyndromeTeachingStates(sessionId);
      set({ syndromeTeachingStates: states });
    } catch (e) {
      console.warn('[loadSyndromeTeachingStates] 加载失败', e);
    }
  },

  resetDiagnosisState: () => {
    set({
      diagnosisConfirmationStatus: {},
      syndromeTeachingStates: {},
    });
  },
}));

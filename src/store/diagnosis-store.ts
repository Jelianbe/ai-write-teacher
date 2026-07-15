import { create } from 'zustand';
import type { TeachingState } from '../types/profile';
import {
  confirmDiagnosis as serviceConfirmDiagnosis,
  disputeDiagnosis as serviceDisputeDiagnosis,
  loadSyndromeTeachingStates as serviceLoadSyndromeTeachingStates,
} from '../services/diagnosis-service';
import { listActiveProblems } from '../db/dao/diagnosis-dao';

interface DiagnosisState {
  diagnosisConfirmationStatus: Record<string, 'pending' | 'confirmed' | 'disputed' | 'partial'>;
  syndromeTeachingStates: Record<string, TeachingState>;
}

interface DiagnosisActions {
  confirmDiagnosis: (sessionId: string, syndromeId: string, level: 'confirmed' | 'partial') => Promise<void>;
  disputeDiagnosis: (sessionId: string, syndromeId: string) => Promise<void>;
  loadSyndromeTeachingStates: (sessionId: string) => Promise<void>;
  resetDiagnosisState: () => void;
}

export const useDiagnosisStore = create<DiagnosisState & DiagnosisActions>((set) => ({
  diagnosisConfirmationStatus: {},
  syndromeTeachingStates: {},

  confirmDiagnosis: async (sessionId: string, syndromeId: string, level: 'confirmed' | 'partial') => {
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
      throw new Error(e instanceof Error ? e.message : '确认失败');
    }
  },

  disputeDiagnosis: async (sessionId: string, syndromeId: string) => {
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
      throw new Error(e instanceof Error ? e.message : '质疑失败');
    }
  },

  loadSyndromeTeachingStates: async (sessionId: string) => {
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

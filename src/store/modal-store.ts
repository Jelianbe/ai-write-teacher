import { create } from 'zustand';
import type { AttitudeLevel } from '../types/db';
import type { StudentProfileView, EvaluationData } from '../types/display';
import type { SyndromeTracked } from '../services/syndrome-tracker.service';
import { useChatStore } from './chat-store';
import { usePracticeStore } from './practice-store';
import { computeRoundEvaluation } from '../services/evaluation-service';

export interface AttitudeSuggestion {
  direction: 'upgrade' | 'downgrade';
  targetLevel: AttitudeLevel;
  reason: string;
}

interface ModalState {
  showAbandonPractice: boolean;
  showSyndromeDetail: boolean;
  debugSyndrome: SyndromeTracked | null;
  showStudentProfile: boolean;
  studentProfile: StudentProfileView | null;
  evaluationReports: Record<string, EvaluationData>;
  currentEvaluationRound: number;
  attitudeSuggestion: AttitudeSuggestion | null;
}

interface ModalActions {
  requestAbandonPractice: () => void;
  cancelAbandonPractice: () => void;
  confirmAbandonPractice: () => Promise<void>;
  debugTriggerSyndromeDetail: (syndrome: SyndromeTracked) => void;
  debugDismissSyndromeDetail: () => void;
  openStudentProfile: () => void;
  closeStudentProfile: () => void;
  buildEvaluationReport: (messageId: string) => Promise<void>;
  dismissEvaluationReport: (messageId: string) => void;
  suggestAttitude: (suggestion: AttitudeSuggestion) => void;
  dismissAttitudeSuggestion: () => void;
  resetModalState: () => void;
}

export const useModalStore = create<ModalState & ModalActions>((set, get) => ({
  showAbandonPractice: false,
  showSyndromeDetail: false,
  debugSyndrome: null,
  showStudentProfile: false,
  studentProfile: null,
  evaluationReports: {},
  currentEvaluationRound: 0,
  attitudeSuggestion: null,

  requestAbandonPractice: () => {
    set({ showAbandonPractice: true });
  },

  cancelAbandonPractice: () => {
    set({ showAbandonPractice: false });
  },

  confirmAbandonPractice: async () => {
    set({ showAbandonPractice: false });
    await usePracticeStore.getState().confirmAbandonPractice();
  },

  debugTriggerSyndromeDetail: (syndrome: SyndromeTracked) => {
    set({ showSyndromeDetail: true, debugSyndrome: syndrome });
  },

  debugDismissSyndromeDetail: () => {
    set({ showSyndromeDetail: false, debugSyndrome: null });
  },

  openStudentProfile: () => {
    set({ showStudentProfile: true });
  },

  closeStudentProfile: () => {
    set({ showStudentProfile: false });
  },

  buildEvaluationReport: async (messageId: string) => {
    const sessionId = useChatStore.getState().currentSessionId;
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

  suggestAttitude: (suggestion: AttitudeSuggestion) => {
    set({ attitudeSuggestion: suggestion });
  },

  dismissAttitudeSuggestion: () => {
    set({ attitudeSuggestion: null });
  },

  resetModalState: () => {
    set({
      showAbandonPractice: false,
      showSyndromeDetail: false,
      debugSyndrome: null,
      showStudentProfile: false,
      studentProfile: null,
      evaluationReports: {},
      currentEvaluationRound: 0,
      attitudeSuggestion: null,
    });
  },
}));

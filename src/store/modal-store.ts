import { create } from 'zustand';
import type { AttitudeLevel, TeachingPhase } from '../types/db';
import type { StudentProfileView, EvaluationData } from '../types/display';
import type { SyndromeTracked } from '../services/syndrome-tracker.service';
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
  /** 已忽略的阶段升级弹窗（to 阶段集合），用于防重 */
  dismissedPhaseUpgrades: TeachingPhase[];
}

interface ModalActions {
  requestAbandonPractice: () => void;
  cancelAbandonPractice: () => void;
  confirmAbandonPractice: () => Promise<void>;
  debugTriggerSyndromeDetail: (syndrome: SyndromeTracked) => void;
  debugDismissSyndromeDetail: () => void;
  openStudentProfile: () => void;
  closeStudentProfile: () => void;
  buildEvaluationReport: (sessionId: string, messageId: string) => Promise<void>;
  dismissEvaluationReport: (messageId: string) => void;
  suggestAttitude: (suggestion: AttitudeSuggestion) => void;
  dismissAttitudeSuggestion: () => void;
  /** 标记阶段升级弹窗已忽略，同一回合不再触发 */
  dismissPhaseUpgrade: (toPhase: TeachingPhase) => void;
  /** 检查某阶段升级是否已被忽略 */
  isPhaseUpgradeDismissed: (toPhase: TeachingPhase) => boolean;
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
  dismissedPhaseUpgrades: [],

  requestAbandonPractice: () => {
    set({ showAbandonPractice: true });
  },

  cancelAbandonPractice: () => {
    set({ showAbandonPractice: false });
  },

  confirmAbandonPractice: async () => {
    set({ showAbandonPractice: false });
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

  buildEvaluationReport: async (sessionId: string, messageId: string) => {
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

  dismissPhaseUpgrade: (toPhase: TeachingPhase) => {
    set((state) => ({
      dismissedPhaseUpgrades: state.dismissedPhaseUpgrades.includes(toPhase)
        ? state.dismissedPhaseUpgrades
        : [...state.dismissedPhaseUpgrades, toPhase],
    }));
  },

  isPhaseUpgradeDismissed: (toPhase: TeachingPhase) => {
    return get().dismissedPhaseUpgrades.includes(toPhase);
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
      dismissedPhaseUpgrades: [],
    });
    });
  },
}));

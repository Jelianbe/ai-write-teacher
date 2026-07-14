import { create } from 'zustand';
import type { TeachingPhase, Severity, AttitudeLevel } from '../types/db';
import type { StudentProfileView, EvaluationData, EvaluationTrend, SyndromeEvaluationDetail } from '../types/display';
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
  showDiagnosisFailed: boolean;
  diagnosisFailedCount: number;
  phaseUpgrade: { from: TeachingPhase; to: TeachingPhase } | null;
  partialAgreement: { syndromeId: string; syndromeName: string; severity: Severity } | null;
  shownPhaseSummaryForResult: boolean;
  showSyndromeDetail: boolean;
  debugSyndrome: SyndromeTracked | null;
  showPhaseSummary: boolean;
  debugPhaseSummary: {
    result: 'passed' | 'partial' | 'failed';
    resolvedSyndromeCount: number;
    trainingCount: number;
    trend: EvaluationTrend;
    syndromeChanges: SyndromeEvaluationDetail[];
  } | null;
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
  markDiagnosisFailed: () => void;
  dismissDiagnosisFailed: () => void;
  markPhaseUpgradeShown: () => void;
  debugTriggerPhaseUpgrade: (from: TeachingPhase, to: TeachingPhase) => void;
  openPartialAgreement: (syndromeId: string, syndromeName: string, severity: Severity) => void;
  closePartialAgreement: () => void;
  submitPartialFeedback: (syndromeId: string, feedback: string) => Promise<void>;
  markPhaseSummaryShown: () => void;
  debugTriggerSyndromeDetail: (syndrome: SyndromeTracked) => void;
  debugDismissSyndromeDetail: () => void;
  debugTriggerPhaseSummary: (data: {
    result: 'passed' | 'partial' | 'failed';
    resolvedSyndromeCount: number;
    trainingCount: number;
    trend: EvaluationTrend;
    syndromeChanges: SyndromeEvaluationDetail[];
  }) => void;
  debugDismissPhaseSummary: () => void;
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
  showDiagnosisFailed: false,
  diagnosisFailedCount: 0,
  phaseUpgrade: null,
  partialAgreement: null,
  shownPhaseSummaryForResult: false,
  showSyndromeDetail: false,
  debugSyndrome: null,
  showPhaseSummary: false,
  debugPhaseSummary: null,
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

  markDiagnosisFailed: () => {
    set((state) => ({
      diagnosisFailedCount: state.diagnosisFailedCount + 1,
      showDiagnosisFailed: true,
    }));
  },

  dismissDiagnosisFailed: () => {
    set({ showDiagnosisFailed: false });
  },

  markPhaseUpgradeShown: () => {
    set({ phaseUpgrade: null });
  },

  debugTriggerPhaseUpgrade: (from: TeachingPhase, to: TeachingPhase) => {
    set({ phaseUpgrade: { from, to } });
  },

  openPartialAgreement: (syndromeId: string, syndromeName: string, severity: Severity) => {
    set({
      partialAgreement: { syndromeId, syndromeName, severity },
    });
  },

  closePartialAgreement: () => {
    set({ partialAgreement: null });
  },

  submitPartialFeedback: async (syndromeId: string, feedback: string) => {
    set({ partialAgreement: null });
    console.log('[submitPartialFeedback]', syndromeId, feedback);
  },

  markPhaseSummaryShown: () => {
    set({ shownPhaseSummaryForResult: true });
  },

  debugTriggerSyndromeDetail: (syndrome: SyndromeTracked) => {
    set({ showSyndromeDetail: true, debugSyndrome: syndrome });
  },

  debugDismissSyndromeDetail: () => {
    set({ showSyndromeDetail: false, debugSyndrome: null });
  },

  debugTriggerPhaseSummary: (data) => {
    set({ showPhaseSummary: true, debugPhaseSummary: data });
  },

  debugDismissPhaseSummary: () => {
    set({ showPhaseSummary: false, debugPhaseSummary: null });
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
      showDiagnosisFailed: false,
      diagnosisFailedCount: 0,
      phaseUpgrade: null,
      partialAgreement: null,
      shownPhaseSummaryForResult: false,
      showSyndromeDetail: false,
      debugSyndrome: null,
      showPhaseSummary: false,
      debugPhaseSummary: null,
      showStudentProfile: false,
      studentProfile: null,
      evaluationReports: {},
      currentEvaluationRound: 0,
      attitudeSuggestion: null,
    });
  },
}));

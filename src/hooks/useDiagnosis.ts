import { useState, useCallback } from 'react';
import { listActiveProblems, resolveProblem, getLatestDiagnosis } from '@/db/dao/diagnosis-dao';
import { suggestAttitudeAdjustment } from '@/services/attitude-advisor.service';
import { useModalStore } from '@/store/modal-store';
import type { DiagnosisResult, Syndrome, AttitudeLevel, TeachingPhase, Message } from '@/types/db';

interface ActiveProblemView {
  syndrome_id: string;
  syndrome_name: string;
  severity: 'L1' | 'L2' | 'L3';
}

interface UseDiagnosisParams {
  currentSessionId: string | null;
  currentAttitude: AttitudeLevel;
  currentPhase: TeachingPhase;
  messages: Message[];
  lastSuggestionTime: number | null;
  setLastSuggestionTime: (time: number) => void;
}

interface UseDiagnosisReturn {
  activeProblems: ActiveProblemView[];
  latestDiagnosis: DiagnosisResult | null;
  loadActiveProblems: () => Promise<void>;
  loadLatestDiagnosis: () => Promise<void>;
  handleMarkComplete: (syndromeId: string) => Promise<void>;
  checkAttitudeSuggestion: () => void;
}

export function useDiagnosis({
  currentSessionId,
  currentAttitude,
  currentPhase,
  messages,
  lastSuggestionTime,
  setLastSuggestionTime,
}: UseDiagnosisParams): UseDiagnosisReturn {
  const [activeProblems, setActiveProblems] = useState<ActiveProblemView[]>([]);
  const [latestDiagnosis, setLatestDiagnosis] = useState<DiagnosisResult | null>(null);
  const { attitudeSuggestion, suggestAttitude } = useModalStore();

  const loadActiveProblems = useCallback(async () => {
    if (!currentSessionId) return;
    const problems = await listActiveProblems(currentSessionId);
    setActiveProblems(problems);
  }, [currentSessionId]);

  const loadLatestDiagnosis = useCallback(async () => {
    if (!currentSessionId) {
      setLatestDiagnosis(null);
      return;
    }
    try {
      const row = await getLatestDiagnosis(currentSessionId);
      if (row) {
        const syndromes: Syndrome[] = row.syndromes ? JSON.parse(row.syndromes) : [];
        const suggestedActions: string[] = row.suggested_actions ? JSON.parse(row.suggested_actions) : [];
        setLatestDiagnosis({
          session_id: row.session_id,
          message_id: row.message_id,
          syndromes,
          suggested_actions: suggestedActions,
          root_cause_analysis: row.root_cause_analysis,
          next_focus: row.next_focus,
          confidence: row.confidence,
        });
      } else {
        setLatestDiagnosis(null);
      }
    } catch (e) {
      console.warn('加载诊断结果失败', e);
      setLatestDiagnosis(null);
    }
  }, [currentSessionId]);

  const handleMarkComplete = useCallback(async (syndromeId: string) => {
    if (!currentSessionId) return;
    await resolveProblem(currentSessionId, syndromeId);
    await loadActiveProblems();
  }, [currentSessionId, loadActiveProblems]);

  const checkAttitudeSuggestion = useCallback(() => {
    if (attitudeSuggestion) return;
    const suggestion = suggestAttitudeAdjustment({
      currentAttitude,
      currentPhase,
      diagnosis: latestDiagnosis,
      messageCount: messages.length,
      lastSuggestionTime,
    });
    if (suggestion) {
      suggestAttitude(suggestion);
      setLastSuggestionTime(Date.now());
    }
  }, [attitudeSuggestion, currentAttitude, currentPhase, latestDiagnosis, messages.length, lastSuggestionTime, suggestAttitude, setLastSuggestionTime]);

  return {
    activeProblems,
    latestDiagnosis,
    loadActiveProblems,
    loadLatestDiagnosis,
    handleMarkComplete,
    checkAttitudeSuggestion,
  };
}

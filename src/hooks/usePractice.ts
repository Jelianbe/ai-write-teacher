import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { useChatStore } from '@/store/chat-store';
import { usePracticeStore } from '@/store/practice-store';
import type { DiagnosisResult, Syndrome, TeachingSubphase, ReferencedItem } from '@/types/db';
import type { PracticeTask } from '@/store/practice-store';

interface UsePracticeParams {
  latestDiagnosis: DiagnosisResult | null;
  primaryRef: ReferencedItem | null;
  currentSubphase: TeachingSubphase | null;
  subphaseOptions: TeachingSubphase[];
  currentSessionId: string | null;
}

interface UsePracticeReturn {
  handleStartPractice: () => void;
  handleJumpToChapter: () => void;
  handleNextSubphase: () => void;
}

export function usePractice({
  latestDiagnosis,
  primaryRef,
  currentSubphase,
  subphaseOptions,
  currentSessionId,
}: UsePracticeParams): UsePracticeReturn {
  const router = useRouter();
  const { startPractice } = usePracticeStore();
  const { setSubphase } = useChatStore();

  const handleStartPractice = useCallback(() => {
    if (!currentSessionId || !latestDiagnosis || latestDiagnosis.syndromes.length === 0) return;
    const firstSyndrome = latestDiagnosis.syndromes[0] as Syndrome;
    const task: PracticeTask = {
      syndromeId: firstSyndrome.syndrome_id,
      syndromeName: firstSyndrome.name,
      severity: firstSyndrome.severity,
      taskDescription: `针对「${firstSyndrome.name}」问题，完成一段针对性写作练习。请仔细体会这个问题在你写作中的具体表现，尝试在练习中主动修正。`,
      taskGoal: `在练习中识别并修正「${firstSyndrome.name}」问题，写出更自然流畅的表达。`,
    };
    startPractice(currentSessionId, task);
    setSubphase('PRACTICE');
  }, [latestDiagnosis, startPractice, setSubphase, currentSessionId]);

  const handleJumpToChapter = useCallback(() => {
    if (!primaryRef || primaryRef.ref_type !== 'chapter') return;
    router.push({
      pathname: '/chapter-editor',
      params: {
        chapterId: primaryRef.ref_id,
        title: primaryRef.title,
        manuscriptId: primaryRef.manuscript_id ?? undefined,
      },
    });
  }, [primaryRef, router]);

  const handleNextSubphase = useCallback(() => {
    if (!currentSubphase) {
      setSubphase('DIAGNOSIS');
      return;
    }
    const currentIndex = subphaseOptions.indexOf(currentSubphase);
    const nextIndex = (currentIndex + 1) % subphaseOptions.length;
    setSubphase(subphaseOptions[nextIndex]);
  }, [currentSubphase, subphaseOptions, setSubphase]);

  return {
    handleStartPractice,
    handleJumpToChapter,
    handleNextSubphase,
  };
}

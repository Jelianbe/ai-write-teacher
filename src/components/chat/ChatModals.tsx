import { StudentProfilePanel } from '@/components/profile/StudentProfilePanel';
import { AbandonPracticeModal } from '@/components/modals/AbandonPracticeModal';
import { SyndromeDetailModal } from '@/components/diagnosis/SyndromeDetailModal';
import { ReferencePicker } from '@/components/reference/ReferencePicker';
import { WorkImportModal } from '@/components/reference/WorkImportModal';
import { SessionDrawer } from '@/components/chat/SessionDrawer';
import { OnboardingQuestionnaire } from '@/components/profile/OnboardingQuestionnaire';
import { SaveToFileSheet } from '@/components/modals/SaveToFileSheet';
import type { RefType } from '@/types/db';
import type { SessionWithPhase } from '@/db/dao/basic-dao';
import { updateOnboardingData } from '@/db/dao/student-model-dao';
import type { StudentProfileView } from '@/types/display';
import type { SyndromeTracked } from '@/services/syndrome-tracker.service';

interface ChatModalsProps {
  // ── StudentProfile ──
  showStudentProfile: boolean;
  studentProfile: StudentProfileView | null;
  onCloseProfile: () => void;

  // ── AbandonPractice ──
  showAbandonPractice: boolean;
  onContinuePractice: () => void;
  onConfirmSkip: () => void;

  // ── SyndromeDetail ──
  showSyndromeDetail: boolean;
  debugSyndrome: SyndromeTracked | null;
  onDismissSyndromeDetail: () => void;

  // ── ReferencePicker ──
  showReferencePicker: boolean;
  onCloseReferencePicker: () => void;
  onSelectReference?: (refType: RefType, refId: string, title: string) => void;
  /** mention 模式：选择后回调路径文本 */
  onMentionSelect?: (mentionPath: string, title: string) => void;

  // ── FileUpload ──
  showUploadModal: boolean;
  onCloseUploadModal: () => void;
  onUploadComplete: (
    manuscriptId: string,
    firstChapterId: string,
    meta?: { title: string; chapterCount: number; totalWords: number },
  ) => void;

  // ── SessionDrawer ──
  showSessionDrawer: boolean;
  sessions: SessionWithPhase[];
  currentSessionId: string | null;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
  onCloseSessionDrawer: () => void;

  // ── Onboarding ──
  showOnboarding: boolean;
  onCloseOnboarding: () => void;

  // ── SaveToFile ──
  saveToFileVisible: boolean;
  saveToFileContent: string;
  saveToFileBookId: string;
  saveToFileBookTitle: string;
  onCloseSaveToFile: () => void;
}

export function ChatModals({
  showStudentProfile,
  studentProfile,
  onCloseProfile,
  showAbandonPractice,
  onContinuePractice,
  onConfirmSkip,
  showSyndromeDetail,
  debugSyndrome,
  onDismissSyndromeDetail,
  showReferencePicker,
  onCloseReferencePicker,
  onSelectReference,
  onMentionSelect,
  showUploadModal,
  onCloseUploadModal,
  onUploadComplete,
  showSessionDrawer,
  sessions,
  currentSessionId,
  onSelectSession,
  onCreateSession,
  onCloseSessionDrawer,
  showOnboarding,
  onCloseOnboarding,
  saveToFileVisible,
  saveToFileContent,
  saveToFileBookId,
  saveToFileBookTitle,
  onCloseSaveToFile,
}: ChatModalsProps) {
  return (
    <>
      <StudentProfilePanel
        visible={showStudentProfile}
        profile={studentProfile}
        onClose={onCloseProfile}
      />

      <AbandonPracticeModal
        visible={showAbandonPractice}
        onContinue={onContinuePractice}
        onConfirmSkip={onConfirmSkip}
      />

      <SyndromeDetailModal
        visible={showSyndromeDetail}
        syndrome={debugSyndrome}
        onClose={onDismissSyndromeDetail}
      />

      <ReferencePicker
        visible={showReferencePicker}
        onClose={onCloseReferencePicker}
        onSelect={onSelectReference}
        onSelectMention={onMentionSelect}
        mode={onMentionSelect ? 'mention' : 'default'}
      />

      <WorkImportModal
        visible={showUploadModal}
        onClose={onCloseUploadModal}
        onUploadComplete={onUploadComplete}
      />

      <SessionDrawer
        visible={showSessionDrawer}
        sessions={sessions}
        currentSessionId={currentSessionId}
        onSelect={onSelectSession}
        onCreate={onCreateSession}
        onClose={onCloseSessionDrawer}
      />

      <OnboardingQuestionnaire
        visible={showOnboarding}
        onComplete={async (data) => {
          if (!currentSessionId) {
            return;
          }
          await updateOnboardingData(currentSessionId, data);
          onCloseOnboarding();
        }}
        onSkip={() => {
          if (currentSessionId) {
            void updateOnboardingData(currentSessionId, {
              proficiency: 'beginner',
              focusAreas: [],
              cognitiveStyle: 'mixed',
              writingGoal: '',
              completedAt: Math.floor(Date.now() / 1000),
              skipped: true,
            });
          }
          onCloseOnboarding();
        }}
      />

      <SaveToFileSheet
        visible={saveToFileVisible}
        onClose={onCloseSaveToFile}
        content={saveToFileContent}
        bookId={saveToFileBookId}
        bookTitle={saveToFileBookTitle}
      />
    </>
  );
}

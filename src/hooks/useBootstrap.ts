import { useEffect, useRef, useState } from 'react';
import { useChatStore, getLastSessionId } from '@/store/chat-store';
import { getOnboardingData } from '@/db/dao/student-model-dao';

/**
 * 初始化会话 + 检测是否需要显示问卷
 * 替代 index.tsx 中约 30 行的 bootstrap 逻辑
 */
export function useBootstrap(params: {
  sessionId?: string;
  startDiagnosis?: string;
  chapterId?: string;
  entryPoint?: string;
  manuscriptId?: string;
  manuscriptTitle?: string;
}) {
  const { initSession } = useChatStore();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const run = async () => {
      let sessionId: string | undefined;
      if (params.sessionId) {
        sessionId = params.sessionId;
        await initSession(sessionId);
      } else {
        const lastId = await getLastSessionId();
        if (lastId) {
          sessionId = lastId;
          await initSession(sessionId);
        } else {
          await initSession();
          sessionId = useChatStore.getState().currentSessionId ?? undefined;
        }
      }

      if (sessionId) {
        const onboarding = await getOnboardingData(sessionId);
        if (!onboarding) {
          setShowOnboarding(true);
        }
      }
    };

    run();
  }, [params.sessionId]);

  return { showOnboarding, setShowOnboarding };
}

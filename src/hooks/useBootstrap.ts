import { useEffect, useRef, useState } from 'react';
import { useChatStore, getLastSessionId } from '@/store/chat-store';
import { getOnboardingData } from '@/db/dao/student-model-dao';
import { getAppStateByKey, setAppStateByKey } from '@/db/dao/basic-dao';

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
        // user 级检查：questionnaire_completed 标志（由 submitOnboarding 写入）
        const completed = await getAppStateByKey('questionnaire_completed');
        if (completed === 'true') {
          return;
        }
        // 兼容旧数据：session 级有问卷数据但未写 user 级标志
        const sessionOnboarding = await getOnboardingData(sessionId);
        if (sessionOnboarding) {
          // 旧用户迁移：补写 user 级标志，下次不再检查 session 级
          await setAppStateByKey('questionnaire_completed', 'true');
        } else {
          setShowOnboarding(true);
        }
      }
    };

    run();
  }, [params.sessionId]);

  return { showOnboarding, setShowOnboarding };
}

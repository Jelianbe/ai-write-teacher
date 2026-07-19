import { useState, useCallback } from 'react';
import { listReferencesOfSession } from '@/db/dao/reference-dao';
import type { ReferencedItem } from '@/types/db';
import { DEBOUNCE } from '@/config/shared-constants';

/**
 * 管理会话的引用列表 + 主引用 + 变更提示
 * 替代 index.tsx 中约 20 行的引用加载逻辑
 */
export function usePrimaryReference(sessionId: string | null) {
  const [allReferences, setAllReferences] = useState<ReferencedItem[]>([]);
  const [changeHint, setChangeHint] = useState<string>('');

  const loadPrimaryReference = useCallback(async (hint?: string) => {
    if (!sessionId) {
      setAllReferences([]);
      return;
    }
    try {
      const refs = await listReferencesOfSession(sessionId);
      setAllReferences(refs);
      if (hint) {
        setChangeHint(hint);
        setTimeout(() => setChangeHint(''), DEBOUNCE.CHANGE_HINT_DISPLAY_MS);
      }
    } catch (e) {
      console.warn('[usePrimaryReference] 加载引用失败', e);
    }
  }, [sessionId]);

  const primaryRef = allReferences.find((r) => r.is_primary === 1) || null;

  return { primaryRef, allReferences, changeHint, loadPrimaryReference };
}

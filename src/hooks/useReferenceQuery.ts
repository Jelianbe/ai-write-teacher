import { useState, useCallback } from 'react';
import {
  listReferencesOfSession,
  listSessionsReferencing,
  getPrimaryReference,
} from '@/db/dao/reference-dao';
import type { ReferencedItem, ReferencingSession, RefType } from '@/types/db';

export function useReferenceQuery(sessionId: string | null) {
  const [references, setReferences] = useState<ReferencedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReferences = useCallback(async () => {
    if (!sessionId) {
      setReferences([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const refs = await listReferencesOfSession(sessionId);
      setReferences(refs);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '加载引用失败';
      setError(msg);
      console.warn('[useReferenceQuery]', msg);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  const loadReferencingSessions = useCallback(async (refType: RefType, refId: string): Promise<ReferencingSession[]> => {
    try {
      return await listSessionsReferencing(refType, refId);
    } catch (e) {
      console.warn('[useReferenceQuery] 加载引用会话失败', e);
      return [];
    }
  }, []);

  const loadPrimaryRef = useCallback(async (): Promise<{ ref_type: RefType; ref_id: string } | null> => {
    if (!sessionId) return null;
    try {
      return await getPrimaryReference(sessionId);
    } catch (e) {
      console.warn('[useReferenceQuery] 加载主引用失败', e);
      return null;
    }
  }, [sessionId]);

  const primaryRef = references.find((r) => r.is_primary === 1) || null;

  return {
    references,
    primaryRef,
    loading,
    error,
    loadReferences,
    loadReferencingSessions,
    loadPrimaryRef,
  };
}
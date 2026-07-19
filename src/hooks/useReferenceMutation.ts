import { useCallback } from 'react';
import {
  addReference,
  removeReference,
  setPrimaryReference,
} from '@/db/dao/reference-dao';
import type { RefType } from '@/types/db';

interface UseReferenceMutationCallbacks {
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

export function useReferenceMutation(sessionId: string | null, callbacks?: UseReferenceMutationCallbacks) {
  const { onSuccess, onError } = callbacks || {};

  const handleError = useCallback((error: unknown, fallbackMsg: string) => {
    const msg = error instanceof Error ? error.message : fallbackMsg;
    onError?.(msg);
    console.warn('[useReferenceMutation]', msg);
  }, [onError]);

  const add = useCallback(async (
    refType: RefType,
    refId: string,
    opts: Parameters<typeof addReference>[3] = {},
  ): Promise<string | null> => {
    if (!sessionId) return null;
    try {
      const id = await addReference(sessionId, refType, refId, opts);
      onSuccess?.();
      return id;
    } catch (e) {
      handleError(e, '添加引用失败');
      return null;
    }
  }, [sessionId, onSuccess, handleError]);

  const remove = useCallback(async (
    refType: RefType,
    refId: string,
  ): Promise<boolean> => {
    if (!sessionId) return false;
    try {
      await removeReference(sessionId, refType, refId);
      onSuccess?.();
      return true;
    } catch (e) {
      handleError(e, '移除引用失败');
      return false;
    }
  }, [sessionId, onSuccess, handleError]);

  const setPrimary = useCallback(async (
    refType: RefType,
    refId: string,
  ): Promise<boolean> => {
    if (!sessionId) return false;
    try {
      await setPrimaryReference(sessionId, refType, refId);
      onSuccess?.();
      return true;
    } catch (e) {
      handleError(e, '设置主引用失败');
      return false;
    }
  }, [sessionId, onSuccess, handleError]);

  return { add, remove, setPrimary };
}
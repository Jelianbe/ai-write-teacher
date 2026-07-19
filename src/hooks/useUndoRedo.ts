import { useState, useRef, useCallback, useEffect } from 'react';
import { UNDO_REDO, DEBOUNCE } from '@/config/shared-constants';

const MAX_HISTORY = UNDO_REDO.MAX_HISTORY;
const DEBOUNCE_MS = DEBOUNCE.UNDO_REDO_MS;

export interface UseUndoRedoOptions {
  initialValue: string;
  maxHistory?: number;
  debounceMs?: number;
  onChange?: (value: string) => void;
}

export interface UseUndoRedoReturn {
  value: string;
  setValue: (next: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  commit: () => void;
  reset: (newValue: string) => void;
}

export function useUndoRedo({
  initialValue,
  maxHistory = MAX_HISTORY,
  debounceMs = DEBOUNCE_MS,
  onChange,
}: UseUndoRedoOptions): UseUndoRedoReturn {
  const [value, setValueState] = useState(initialValue);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const pastRef = useRef<string[]>([]);
  const futureRef = useRef<string[]>([]);
  const lastCommittedRef = useRef<string>(initialValue);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateFlags = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  }, []);

  useEffect(() => {
    setValueState(initialValue);
    pastRef.current = [];
    futureRef.current = [];
    lastCommittedRef.current = initialValue;
    updateFlags();
  }, [initialValue, updateFlags]);

  const pushHistory = useCallback(
    (current: string) => {
      pastRef.current.push(current);
      if (pastRef.current.length > maxHistory) {
        pastRef.current.shift();
      }
      futureRef.current = [];
      updateFlags();
    },
    [maxHistory, updateFlags],
  );

  const commit = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const current = lastCommittedRef.current;
    if (value === current) return;
    pushHistory(current);
    lastCommittedRef.current = value;
  }, [value, pushHistory]);

  const setValue = useCallback(
    (next: string) => {
      if (next === value) return;
      setValueState(next);
      onChange?.(next);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        const current = lastCommittedRef.current;
        if (next === current) return;
        pushHistory(current);
        lastCommittedRef.current = next;
      }, debounceMs);
    },
    [value, debounceMs, pushHistory, onChange],
  );

  const undo = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const past = pastRef.current;
    if (past.length === 0) return;
    const prev = past.pop()!;
    futureRef.current.push(lastCommittedRef.current);
    lastCommittedRef.current = prev;
    setValueState(prev);
    updateFlags();
    onChange?.(prev);
  }, [onChange, updateFlags]);

  const redo = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const future = futureRef.current;
    if (future.length === 0) return;
    const next = future.pop()!;
    pastRef.current.push(lastCommittedRef.current);
    lastCommittedRef.current = next;
    setValueState(next);
    updateFlags();
    onChange?.(next);
  }, [onChange, updateFlags]);

  const reset = useCallback(
    (newValue: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setValueState(newValue);
      pastRef.current = [];
      futureRef.current = [];
      lastCommittedRef.current = newValue;
      updateFlags();
    },
    [updateFlags],
  );

  return {
    value,
    setValue,
    undo,
    redo,
    canUndo,
    canRedo,
    commit,
    reset,
  };
}

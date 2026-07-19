import { renderHook, act } from '@testing-library/react-native';
import { useUndoRedo } from '../useUndoRedo';

jest.useFakeTimers();

describe('useUndoRedo', () => {
  beforeEach(() => {
    jest.clearAllTimers();
  });

  describe('初始状态', () => {
    it('初始值正确', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'hello' }));
      expect(result.current.value).toBe('hello');
    });

    it('初始时 canUndo 和 canRedo 均为 false', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: '' }));
      expect(result.current.canUndo).toBe(false);
      expect(result.current.canRedo).toBe(false);
    });
  });

  describe('setValue', () => {
    it('立即更新 value', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 500 }));
      act(() => {
        result.current.setValue('b');
      });
      expect(result.current.value).toBe('b');
    });

    it('防抖期内 canUndo 仍为 false', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 500 }));
      act(() => {
        result.current.setValue('b');
      });
      expect(result.current.canUndo).toBe(false);
    });

    it('防抖后 canUndo 变为 true', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 500 }));
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(500);
      });
      expect(result.current.canUndo).toBe(true);
      expect(result.current.canRedo).toBe(false);
    });

    it('相同值不创建历史记录', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 100 }));
      act(() => {
        result.current.setValue('a');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(result.current.canUndo).toBe(false);
    });
  });

  describe('undo / redo', () => {
    it('撤销后恢复上一个值', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 100 }));
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      act(() => {
        result.current.undo();
      });
      expect(result.current.value).toBe('a');
    });

    it('重做后回到撤销前的值', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 100 }));
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      act(() => {
        result.current.undo();
      });
      act(() => {
        result.current.redo();
      });
      expect(result.current.value).toBe('b');
    });

    it('撤销后输入新值清空重做栈', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 100 }));
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      act(() => {
        result.current.undo();
      });
      expect(result.current.canRedo).toBe(true);
      act(() => {
        result.current.setValue('c');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(result.current.canRedo).toBe(false);
    });

    it('无历史时撤销无操作', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a' }));
      act(() => {
        result.current.undo();
      });
      expect(result.current.value).toBe('a');
    });

    it('无未来时重做无操作', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a' }));
      act(() => {
        result.current.redo();
      });
      expect(result.current.value).toBe('a');
    });
  });

  describe('commit', () => {
    it('立即提交历史，无需等待防抖', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 5000 }));
      act(() => {
        result.current.setValue('b');
      });
      expect(result.current.canUndo).toBe(false);
      act(() => {
        result.current.commit();
      });
      expect(result.current.canUndo).toBe(true);
    });
  });

  describe('reset', () => {
    it('重置值并清空历史', () => {
      const { result } = renderHook(() => useUndoRedo({ initialValue: 'a', debounceMs: 100 }));
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(result.current.canUndo).toBe(true);
      act(() => {
        result.current.reset('c');
      });
      expect(result.current.value).toBe('c');
      expect(result.current.canUndo).toBe(false);
      expect(result.current.canRedo).toBe(false);
    });
  });

  describe('历史上限', () => {
    it('超过 maxHistory 时移除最早的记录', () => {
      const { result } = renderHook(() =>
        useUndoRedo({ initialValue: 'v0', maxHistory: 3, debounceMs: 10 }),
      );
      for (let i = 1; i <= 5; i++) {
        act(() => {
          result.current.setValue(`v${i}`);
        });
        act(() => {
          jest.advanceTimersByTime(20);
        });
      }
      expect(result.current.value).toBe('v5');
      act(() => {
        result.current.undo();
      });
      expect(result.current.value).toBe('v4');
      act(() => {
        result.current.undo();
      });
      expect(result.current.value).toBe('v3');
      act(() => {
        result.current.undo();
      });
      expect(result.current.value).toBe('v2');
      expect(result.current.canUndo).toBe(false);
    });
  });

  describe('onChange 回调', () => {
    it('setValue 时触发', () => {
      const onChange = jest.fn();
      const { result } = renderHook(() =>
        useUndoRedo({ initialValue: 'a', onChange, debounceMs: 100 }),
      );
      act(() => {
        result.current.setValue('b');
      });
      expect(onChange).toHaveBeenCalledWith('b');
    });

    it('undo 时触发', () => {
      const onChange = jest.fn();
      const { result } = renderHook(() =>
        useUndoRedo({ initialValue: 'a', onChange, debounceMs: 100 }),
      );
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      onChange.mockClear();
      act(() => {
        result.current.undo();
      });
      expect(onChange).toHaveBeenCalledWith('a');
    });

    it('redo 时触发', () => {
      const onChange = jest.fn();
      const { result } = renderHook(() =>
        useUndoRedo({ initialValue: 'a', onChange, debounceMs: 100 }),
      );
      act(() => {
        result.current.setValue('b');
      });
      act(() => {
        jest.advanceTimersByTime(200);
      });
      act(() => {
        result.current.undo();
      });
      onChange.mockClear();
      act(() => {
        result.current.redo();
      });
      expect(onChange).toHaveBeenCalledWith('b');
    });
  });
});

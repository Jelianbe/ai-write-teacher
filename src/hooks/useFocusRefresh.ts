import { useCallback, useRef } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * 页面获得焦点时自动刷新数据的 hook
 *
 * 用于解决各页面间数据联动问题：当用户从 A 页导航到 B 页进行操作，
 * 再返回 A 页时，A 页通过此 hook 自动重新加载数据。
 *
 * 使用方式：
 *   useFocusRefresh(() => { loadData(); }, [deps]);
 *
 * skipFirst: 首次挂载是否跳过（默认 false，即挂载时也会执行）
 */
export function useFocusRefresh(
  callback: () => void | Promise<void>,
  deps: unknown[] = [],
  skipFirst = false,
) {
  const hasMounted = useRef(false);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useFocusEffect(
    useCallback(() => {
      if (skipFirst && !hasMounted.current) {
        hasMounted.current = true;
        return;
      }
      hasMounted.current = true;
      callbackRef.current();
    }, [skipFirst, ...deps]),
  );
}

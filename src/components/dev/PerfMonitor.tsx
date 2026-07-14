/**
 * React Profiler 性能监控组件
 * 基于 React.Profiler API，自动采集子组件树的 mount/update 耗时
 */
import { Profiler, type ReactNode } from 'react';
import { perf } from '@/services/performance';

interface PerfMonitorProps {
  name: string;
  children: ReactNode;
}

/**
 * Profiler onRender 回调
 * - mount: 首次挂载
 * - update: 重新渲染
 */
function handleRender(
  id: string,
  phase: 'mount' | 'update' | 'nested-update',
  actualDuration: number,
) {
  // 生产环境不采集
  if (!__DEV__) return;

  const metricName = `render:${id}`;
  perf.record(metricName, actualDuration, phase === 'mount' ? 'mount' : 'update');
}

export function PerfMonitor({ name, children }: PerfMonitorProps) {
  // 生产环境直接返回 children，不包裹 Profiler
  if (!__DEV__) return <>{children}</>;

  return (
    <Profiler id={name} onRender={handleRender}>
      {children}
    </Profiler>
  );
}

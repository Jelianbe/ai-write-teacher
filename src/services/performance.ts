/**
 * 轻量性能埋点服务
 * 零外部依赖，基于 performance.now() 高精度计时
 * 开发环境自动输出到 console，生产环境静默
 */

import { PERFORMANCE_LIMITS } from '@/config/shared-constants';

export interface PerfMetric {
  name: string;
  duration: number;
  timestamp: number;
  phase?: 'mount' | 'update' | 'custom';
}

type Reporter = (metric: PerfMetric) => void;

const marks = new Map<string, number>();
const metrics: PerfMetric[] = [];
const MAX_METRICS = PERFORMANCE_LIMITS.MAX_METRICS;

let reporter: Reporter | null = null;

/**
 * 标记一个计时起点
 */
function mark(name: string): void {
  marks.set(name, performance.now());
}

/**
 * 测量从某个 mark 到当前时刻的耗时，记录到 metrics
 */
function measure(name: string, startMark: string, phase: 'mount' | 'update' | 'custom' = 'custom'): number | null {
  const start = marks.get(startMark);
  if (start === undefined) {
    if (__DEV__) console.warn(`[perf] mark "${startMark}" not found`);
    return null;
  }
  const duration = performance.now() - start;
  const metric: PerfMetric = {
    name,
    duration,
    timestamp: Date.now(),
    phase,
  };
  metrics.push(metric);
  // 滚动保留最新 MAX_METRICS 条
  if (metrics.length > MAX_METRICS) {
    metrics.shift();
  }
  // 清理已消费的 mark
  marks.delete(startMark);
  // 开发环境输出
  if (__DEV__) {
    console.log(`[perf] ${name}: ${duration.toFixed(1)}ms`);
  }
  // 远程上报（如果配置）
  if (reporter) {
    try {
      reporter(metric);
    } catch {
      // 上报失败不影响主流程
    }
  }
  return duration;
}

/**
 * 直接记录一个耗时指标（无需 mark/measure 配对）
 */
function record(name: string, duration: number, phase: 'mount' | 'update' | 'custom' = 'custom'): void {
  const metric: PerfMetric = {
    name,
    duration,
    timestamp: Date.now(),
    phase,
  };
  metrics.push(metric);
  if (metrics.length > MAX_METRICS) {
    metrics.shift();
  }
  if (__DEV__) {
    console.log(`[perf] ${name}: ${duration.toFixed(1)}ms`);
  }
  if (reporter) {
    try {
      reporter(metric);
    } catch {
      // ignore
    }
  }
}

/**
 * 获取所有已采集的指标
 */
function getMetrics(): PerfMetric[] {
  return [...metrics];
}

/**
 * 清空所有指标
 */
function clear(): void {
  metrics.length = 0;
  marks.clear();
}

/**
 * 设置远程上报器（生产环境可接入 Sentry / 自建后端）
 */
function setReporter(fn: Reporter): void {
  reporter = fn;
}

/**
 * 输出汇总报告到 console（开发环境用）
 */
function logSummary(): void {
  if (!__DEV__) return;
  if (metrics.length === 0) {
    console.log('[perf] 无指标数据');
    return;
  }
  console.log('[perf] ===== 性能指标汇总 =====');
  // 按名称分组统计
  const groups = new Map<string, number[]>();
  for (const m of metrics) {
    if (!groups.has(m.name)) groups.set(m.name, []);
    groups.get(m.name)!.push(m.duration);
  }
  for (const [name, durations] of groups) {
    const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
    const max = Math.max(...durations);
    const min = Math.min(...durations);
    console.log(`[perf] ${name}: avg=${avg.toFixed(1)}ms min=${min.toFixed(1)}ms max=${max.toFixed(1)}ms (${durations.length}次)`);
  }
  console.log('[perf] ==========================');
}

export const perf = {
  mark,
  measure,
  record,
  getMetrics,
  clear,
  setReporter,
  logSummary,
};

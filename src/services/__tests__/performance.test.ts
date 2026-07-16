import { perf } from '../performance';
import type { PerfMetric } from '../performance';

describe('perf', () => {
  beforeEach(() => {
    perf.clear();
  });

  // --------------- record ---------------
  describe('record', () => {
    test('记录自定义指标', () => {
      perf.record('render:ChatPage', 42.5, 'mount');
      const metrics = perf.getMetrics();
      expect(metrics).toHaveLength(1);
      expect(metrics[0].name).toBe('render:ChatPage');
      expect(metrics[0].duration).toBe(42.5);
      expect(metrics[0].phase).toBe('mount');
      expect(metrics[0].timestamp).toBeGreaterThan(0);
    });

    test('默认 phase = custom', () => {
      perf.record('test', 10);
      expect(perf.getMetrics()[0].phase).toBe('custom');
    });

    test('多条记录', () => {
      perf.record('a', 1);
      perf.record('b', 2);
      perf.record('c', 3);
      expect(perf.getMetrics()).toHaveLength(3);
    });
  });

  // --------------- mark / measure ---------------
  describe('mark / measure', () => {
    test('简单 mark/measure 流程', () => {
      perf.mark('start');
      // 略过一点时间
      const result = perf.measure('operation', 'start');
      expect(result).not.toBeNull();
      expect(result!).toBeGreaterThanOrEqual(0);
      const metrics = perf.getMetrics();
      expect(metrics).toHaveLength(1);
    });

    test('没有对应 mark 时返回 null', () => {
      const result = perf.measure('missing', 'nonexistent');
      expect(result).toBeNull();
    });

    test('mark 被消费后删除（不可重复 measure）', () => {
      perf.mark('single');
      perf.measure('first', 'single');
      const second = perf.measure('second', 'single');
      expect(second).toBeNull();
    });
  });

  // --------------- clear ---------------
  describe('clear', () => {
    test('清空所有指标', () => {
      perf.record('a', 1);
      perf.record('b', 2);
      perf.clear();
      expect(perf.getMetrics()).toHaveLength(0);
    });
  });

  // --------------- reporter ---------------
  describe('reporter', () => {
    test('setReporter 后 record 触发 reporter', () => {
      const fn = jest.fn();
      perf.setReporter(fn);
      perf.record('test', 55);
      expect(fn).toHaveBeenCalledTimes(1);
      const metric = fn.mock.calls[0][0] as PerfMetric;
      expect(metric.name).toBe('test');
      expect(metric.duration).toBe(55);
    });

    test('setReporter 后 mark/measure 触发 reporter', () => {
      const fn = jest.fn();
      perf.setReporter(fn);
      perf.mark('s');
      perf.measure('op', 's');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    test('reporter 抛错不影响', () => {
      const fn = jest.fn().mockImplementation(() => { throw new Error('crash'); });
      perf.setReporter(fn);
      perf.record('test', 10);
      // 不抛异常即通过
      expect(fn).toHaveBeenCalled();
    });

    test('setReporter(null) 后不再触发', () => {
      const fn = jest.fn();
      perf.setReporter(fn);
      perf.record('a', 1);
      perf.setReporter(null as any);
      perf.record('b', 2);
      // 只有 a 被上报
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  // --------------- MAX_METRICS 滚动 ---------------
  describe('MAX_METRICS 限制', () => {
    test('超过 200 条后滚动丢弃旧数据', () => {
      for (let i = 0; i < 250; i++) {
        perf.record(`metric-${i}`, i);
      }
      const metrics = perf.getMetrics();
      expect(metrics.length).toBe(200);
      // 第一条应该是第 50 条（索引从 0 开始，250 条删掉了前 50 条）
      expect(metrics[0].name).toBe('metric-50');
    });
  });

  // --------------- logSummary ---------------
  describe('logSummary', () => {
    test('无指标时输出提示', () => {
      const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
      perf.logSummary();
      const calls = spy.mock.calls.map((c) => c[0]).join(' ');
      expect(calls).toContain('无指标数据');
      spy.mockRestore();
    });

    test('有指标时输出汇总', () => {
      const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
      perf.record('render', 30);
      perf.record('render', 50);
      perf.logSummary();
      const calls = spy.mock.calls.map((c) => c[0]).join(' ');
      expect(calls).toContain('性能指标汇总');
      expect(calls).toContain('render');
      spy.mockRestore();
    });
  });
});

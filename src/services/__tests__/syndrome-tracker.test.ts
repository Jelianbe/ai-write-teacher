import {
  getTrendLabel,
  getTrendColor,
  formatLockedSyndromesForPrompt,
} from '../syndrome-tracker.service';
import type { LockedSyndrome } from '../syndrome-tracker.service';

// --------------- getTrendLabel ---------------

describe('getTrendLabel', () => {
  test('improving → 好转', () => {
    expect(getTrendLabel('improving')).toBe('好转');
  });

  test('stable → 稳定', () => {
    expect(getTrendLabel('stable')).toBe('稳定');
  });

  test('worsening → 加重', () => {
    expect(getTrendLabel('worsening')).toBe('加重');
  });
});

// --------------- getTrendColor ---------------

describe('getTrendColor', () => {
  test('improving → green', () => {
    expect(getTrendColor('improving')).toBe('#22c55e');
  });

  test('stable → gray', () => {
    expect(getTrendColor('stable')).toBe('#6b7280');
  });

  test('worsening → red', () => {
    expect(getTrendColor('worsening')).toBe('#ef4444');
  });
});

// --------------- formatLockedSyndromesForPrompt ---------------

describe('formatLockedSyndromesForPrompt', () => {
  test('空数组返回空字符串', () => {
    expect(formatLockedSyndromesForPrompt([])).toBe('');
  });

  test('单个症候正确格式化', () => {
    const locked: LockedSyndrome[] = [
      {
        syndrome_id: 'P001',
        name: '逻辑跳跃',
        severity: 'L2',
        locked_at: 1700000000,
        lock_status: 'active',
      },
    ];
    const result = formatLockedSyndromesForPrompt(locked);
    expect(result).toContain('已锁定症候');
    expect(result).toContain('跨轮次一致');
    expect(result).toContain('P001');
    expect(result).toContain('逻辑跳跃');
    expect(result).toContain('L2');
  });

  test('多个症候正确格式化', () => {
    const locked: LockedSyndrome[] = [
      { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L2', locked_at: 1700000000, lock_status: 'active' },
      { syndrome_id: 'P002', name: '论证不足', severity: 'L3', locked_at: 1700000100, lock_status: 'active' },
    ];
    const result = formatLockedSyndromesForPrompt(locked);
    const p001Index = result.indexOf('P001');
    const p002Index = result.indexOf('P002');
    expect(p001Index).toBeLessThan(p002Index); // 按传入顺序排列
    expect(result).toContain('锁定规则');
  });

  test('包含日期格式化', () => {
    const locked: LockedSyndrome[] = [
      { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L1', locked_at: 1700000000, lock_status: 'active' },
    ];
    const result = formatLockedSyndromesForPrompt(locked);
    // 1700000000 seconds → 2023/11/15
    expect(result).toContain('2023');
  });
});

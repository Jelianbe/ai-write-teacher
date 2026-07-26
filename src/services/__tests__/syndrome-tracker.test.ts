import {
  getTrendLabel,
  getTrendColor,
} from '../syndrome-tracker.service';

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
    expect(getTrendColor('improving')).toBe('#15A877');
  });

  test('stable → gray', () => {
    expect(getTrendColor('stable')).toBe('#737373');
  });

  test('worsening → red', () => {
    expect(getTrendColor('worsening')).toBe('#E8463A');
  });
});

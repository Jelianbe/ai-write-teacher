/**
 * search-key-builder 单元测试（CONTEXT-SEARCH-002 阶段 2A）
 *
 * 覆盖：引号内容提取 / 连续中文长片段 / 症候名过滤 / 去重 / 上限 / 短词过滤
 */
import { buildSearchKeys, resolvePositionBias } from '../search-key-builder';

describe('buildSearchKeys', () => {
  test('提取「」引号内的连续文本', () => {
    const keys = buildSearchKeys({ userMessage: '帮我看看「伏笔回收」那段写得好不好' });
    expect(keys).toContain('伏笔回收');
  });

  test('提取 “” 与 "" 引号内容', () => {
    expect(buildSearchKeys({ userMessage: '“角色潜台词”和"动作支撑细节"都看看' })).toEqual(
      expect.arrayContaining(['角色潜台词', '动作支撑细节']),
    );
  });

  test('提取 ≥4 字连续中文长片段（无引号时）', () => {
    const keys = buildSearchKeys({ userMessage: '主角愤怒的描写是不是太标签化了' });
    // "主角愤怒的描写是不是太标签化了" 是连续中文，应整体作为键（>20 字也不截断）
    expect(keys.some((k) => k.includes('标签化'))).toBe(true);
  });

  test('过滤过短片段（< 4 字）', () => {
    const keys = buildSearchKeys({ userMessage: '看看' }); // 2 字，不足
    expect(keys).toEqual([]);
  });

  test('排除症候名（不出现在原文，检索必为空）', () => {
    const keys = buildSearchKeys({
      userMessage: '情绪标签化这个问题怎么改',
      activeProblems: [{ syndrome_id: 'P001', syndrome_name: '情绪标签化' }],
    });
    expect(keys).not.toContain('情绪标签化');
    // 其他键仍保留
    expect(keys.length).toBeGreaterThanOrEqual(1);
  });

  test('去重', () => {
    const keys = buildSearchKeys({ userMessage: '「伏笔回收」和「伏笔回收」都看' });
    const count = keys.filter((k) => k === '伏笔回收').length;
    expect(count).toBe(1);
  });

  test('上限 SEARCH_KEY_MAX（5）', () => {
    const message = '「键一」「键二」「键三」「键四」「键五」「键六」「键七」';
    const keys = buildSearchKeys({ userMessage: message });
    expect(keys.length).toBeLessThanOrEqual(5);
  });

  test('空消息返回空数组', () => {
    expect(buildSearchKeys({ userMessage: '' })).toEqual([]);
  });

  test('纯英文/数字消息不产出中文键', () => {
    const keys = buildSearchKeys({ userMessage: 'hello world 123' });
    expect(keys).toEqual([]);
  });
});

describe('resolvePositionBias（阶段 2C）', () => {
  test('P011 开篇平庸症 → beginning', () => {
    expect(
      resolvePositionBias([{ syndrome_id: 'P011', syndrome_name: '开篇平庸症' }]),
    ).toBe('beginning');
  });

  test('P012 → end，P013 → end', () => {
    expect(
      resolvePositionBias([{ syndrome_id: 'P012', syndrome_name: '结尾乏力症' }]),
    ).toBe('end');
    expect(
      resolvePositionBias([{ syndrome_id: 'P013', syndrome_name: '高潮疲软症' }]),
    ).toBe('end');
  });

  test('取第一个非 global 症候（global 在前则跳过）', () => {
    const problems = [
      { syndrome_id: 'P001', syndrome_name: '情绪标签化' }, // global
      { syndrome_id: 'P011', syndrome_name: '开篇平庸症' }, // beginning
    ];
    expect(resolvePositionBias(problems)).toBe('beginning');
  });

  test('全部 global / 无活跃症候 / 未知 ID → undefined', () => {
    expect(
      resolvePositionBias([{ syndrome_id: 'P001', syndrome_name: '情绪标签化' }]),
    ).toBeUndefined();
    expect(resolvePositionBias([])).toBeUndefined();
    expect(resolvePositionBias()).toBeUndefined();
    expect(resolvePositionBias([{ syndrome_id: 'P999', syndrome_name: '未知' }])).toBeUndefined();
  });
});

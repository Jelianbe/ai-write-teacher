/**
 * diagnosis-service 锁逻辑单元测试
 *
 * Wave 6 后原 diagnosis-lock.ts 已被 diagnosis-service.ts 吸收，本测试改为直接测 diagnosis-service。
 * 测试目标（CAL-5 诊断锁定边界系统化）：
 *  - validateLockPrecondition 锁定前提校验（纯函数）
 *  - formatDriftMetrics 漂移指标格式化（纯函数）
 *  - shouldUnlockSyndrome 解锁触发判断（依赖 DB）
 *  - computeDriftMetrics 漂移指标计算（依赖 DB）
 *  - unlockSyndromes 批量解锁（依赖 DB）
 *  - autoCheckAndUnlock 自动检测并解锁（依赖 DB）
 */

import {
  validateLockPrecondition,
  formatDriftMetrics,
  shouldUnlockSyndrome,
  computeDriftMetrics,
  unlockSyndromes,
  autoCheckAndUnlock,
} from './diagnosis-service';

// ========== Mock DB ==========

const mockDb = {
  getAllAsync: jest.fn(),
  getFirstAsync: jest.fn(),
  runAsync: jest.fn(),
  execAsync: jest.fn(),
};

jest.mock('../db/index', () => ({
  getDb: jest.fn(async () => mockDb),
  // Wave 6 后 unlockSyndromes 走 diagnosis-dao.resolveSyndromesBatch，需要 nowSec
  nowSec: jest.fn(() => 1700000000),
  uuid: jest.fn(() => 'mock-lock-uuid'),
  stringifyJson: (v: unknown) => JSON.stringify(v ?? null),
}));

import { getDb } from '../db/index';

beforeEach(() => {
  jest.clearAllMocks();
  // 重置实现以清空 mockResolvedValueOnce 队列，再重设默认返回值
  mockDb.getAllAsync.mockReset().mockResolvedValue([]);
  mockDb.getFirstAsync.mockReset().mockResolvedValue(null);
  mockDb.runAsync.mockReset().mockResolvedValue({ changes: 0 });
  mockDb.execAsync.mockReset().mockResolvedValue(undefined);
});

// ========== validateLockPrecondition ==========

describe('validateLockPrecondition', () => {
  it('置信度≥0.7 + 证据≥2 + 非 disputed → meetsThreshold=true', () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'confirmed',
    });

    expect(result.meetsThreshold).toBe(true);
    expect(result.confirmedByStudent).toBe(true);
    expect(result.reason).toBe('满足锁定条件');
    expect(result.confidence).toBe(0.8);
    expect(result.evidenceCount).toBe(2);
  });

  it('置信度 < 0.7 → meetsThreshold=false 且 reason 包含置信度信息', () => {
    const result = validateLockPrecondition({
      confidence: 0.5,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'confirmed',
    });

    expect(result.meetsThreshold).toBe(false);
    expect(result.reason).toContain('置信度');
    expect(result.reason).toContain('50%');
    expect(result.reason).toContain('70%');
  });

  it('置信度恰好 0.7 → 满足阈值（边界）', () => {
    const result = validateLockPrecondition({
      confidence: 0.7,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'confirmed',
    });

    expect(result.meetsThreshold).toBe(true);
  });

  it('证据 < 2 → meetsThreshold=false 且 reason 包含证据条数', () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['only-one'],
      confirmationStatus: 'confirmed',
    });

    expect(result.meetsThreshold).toBe(false);
    expect(result.reason).toContain('证据条数');
    expect(result.reason).toContain('1');
    expect(result.reason).toContain('2');
  });

  it('证据恰好 2 条 → 满足证据阈值（边界）', () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'confirmed',
    });

    expect(result.meetsThreshold).toBe(true);
  });

  it('evidence 为 undefined → 证据条数按 0 处理', () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: undefined as unknown as string[],
      confirmationStatus: 'confirmed',
    });

    expect(result.meetsThreshold).toBe(false);
    expect(result.evidenceCount).toBe(0);
    expect(result.reason).toContain('证据条数 0');
  });

  it("confirmationStatus='disputed' → meetsThreshold=false", () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'disputed',
    });

    expect(result.meetsThreshold).toBe(false);
    expect(result.confirmedByStudent).toBe(false);
    expect(result.reason).toContain('质疑');
  });

  it("confirmationStatus='confirmed' → confirmedByStudent=true", () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'confirmed',
    });

    expect(result.confirmedByStudent).toBe(true);
  });

  it("confirmationStatus='partial' → confirmedByStudent=true", () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'partial',
    });

    expect(result.confirmedByStudent).toBe(true);
  });

  it("confirmationStatus='pending' → confirmedByStudent=false 且不阻断锁定", () => {
    const result = validateLockPrecondition({
      confidence: 0.8,
      evidence: ['e1', 'e2'],
      confirmationStatus: 'pending',
    });

    expect(result.confirmedByStudent).toBe(false);
    expect(result.meetsThreshold).toBe(true);
  });

  it('多个条件不满足时 reason 用中文分号连接', () => {
    const result = validateLockPrecondition({
      confidence: 0.5,
      evidence: [],
      confirmationStatus: 'disputed',
    });

    expect(result.meetsThreshold).toBe(false);
    expect(result.reason).toContain('；');
    const parts = result.reason.split('；');
    expect(parts.length).toBe(3);
    expect(parts[0]).toContain('置信度');
    expect(parts[1]).toContain('证据条数');
    expect(parts[2]).toContain('质疑');
  });
});

// ========== formatDriftMetrics ==========

describe('formatDriftMetrics', () => {
  it('正确格式化 lockRate/disputeRate/reDiagnosisConsistency/totalDiagnoses', () => {
    const text = formatDriftMetrics({
      lockRate: 0.5,
      disputeRate: 0.25,
      reDiagnosisConsistency: 0.8,
      totalDiagnoses: 10,
      lockedCount: 5,
      disputeCount: 3,
    });

    expect(text).toContain('锁定率: 50% (5个)');
    expect(text).toContain('质疑率: 25% (3次)');
    expect(text).toContain('重诊一致率: 80%');
    expect(text).toContain('总诊断: 10次');
    // 字段以 ' | ' 分隔
    expect(text).toContain('|');
  });

  it('全 0 值能正确格式化', () => {
    const text = formatDriftMetrics({
      lockRate: 0,
      disputeRate: 0,
      reDiagnosisConsistency: 0,
      totalDiagnoses: 0,
      lockedCount: 0,
      disputeCount: 0,
    });

    expect(text).toContain('锁定率: 0% (0个)');
    expect(text).toContain('质疑率: 0% (0次)');
    expect(text).toContain('重诊一致率: 0%');
    expect(text).toContain('总诊断: 0次');
  });

  it('满值（100%）能正确格式化', () => {
    const text = formatDriftMetrics({
      lockRate: 1,
      disputeRate: 1,
      reDiagnosisConsistency: 1,
      totalDiagnoses: 100,
      lockedCount: 50,
      disputeCount: 50,
    });

    expect(text).toContain('锁定率: 100% (50个)');
    expect(text).toContain('质疑率: 100% (50次)');
    expect(text).toContain('重诊一致率: 100%');
    expect(text).toContain('总诊断: 100次');
  });
});

// ========== shouldUnlockSyndrome ==========

describe('shouldUnlockSyndrome', () => {
  it('连续 2 次 failed → shouldUnlock=true', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'failed' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(true);
    expect(result.consecutiveFailedTrainings).toBe(2);
    expect(result.disputeCount).toBe(0);
    expect(result.reason).toContain('连续 2 次训练无效');
  });

  it('连续 1 次 failed（第 2 次非 failed）→ shouldUnlock=false', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'success' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.consecutiveFailedTrainings).toBe(1);
    expect(result.disputeCount).toBe(0);
    expect(result.reason).toBe('不满足解锁条件');
  });

  it('disputeCount ≥ 2 → shouldUnlock=true', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([]); // 无训练记录
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 2 });

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(true);
    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.disputeCount).toBe(2);
    expect(result.reason).toContain('被质疑 2 次');
  });

  it('disputeCount=1 且无连续失败 → shouldUnlock=false', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 1 });

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.disputeCount).toBe(1);
    expect(result.reason).toBe('不满足解锁条件');
  });

  it('两条件均满足 → reason 用中文分号连接', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'failed' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 3 });

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(true);
    expect(result.consecutiveFailedTrainings).toBe(2);
    expect(result.disputeCount).toBe(3);
    expect(result.reason).toContain('；');
    expect(result.reason).toContain('连续 2 次训练无效');
    expect(result.reason).toContain('被质疑 3 次');
  });

  it('无任何训练与质疑记录 → 返回默认值且 shouldUnlock=false', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([]);
    mockDb.getFirstAsync.mockResolvedValueOnce(null);

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.disputeCount).toBe(0);
    expect(result.reason).toBe('不满足解锁条件');
  });

  it('调用 getDb 并使用正确的 sessionId/syndromeId 参数', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });

    await shouldUnlockSyndrome('session-xyz', 'P999');

    expect(getDb).toHaveBeenCalledTimes(1);
    // 训练查询参数
    expect(mockDb.getAllAsync).toHaveBeenCalledWith(
      expect.stringContaining('teaching_history'),
      ['session-xyz', 'P999', 2],
    );
    // 质疑次数查询参数
    expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
      expect.stringContaining("action = 'dispute'"),
      ['session-xyz', 'P999'],
    );
  });
});

// ========== computeDriftMetrics ==========

describe('computeDriftMetrics', () => {
  it('正确计算 lockRate/disputeRate/reDiagnosisConsistency 等指标', async () => {
    // totalDiagnoses=5
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 5 });
    // lockedCount=3
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 3 });
    // disputeCount=2
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 2 });
    // diagRows: 5 次诊断 × 2 症候 = 10 个症候条目
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndromes: JSON.stringify(['P001', 'P002']) },
      { syndromes: JSON.stringify(['P003', 'P004']) },
      { syndromes: JSON.stringify(['P005', 'P006']) },
      { syndromes: JSON.stringify(['P007', 'P008']) },
      { syndromes: JSON.stringify(['P009', 'P010']) },
    ]);
    // consistencyRow: 0.8
    mockDb.getFirstAsync.mockResolvedValueOnce({ consistency: 0.8 });

    const metrics = await computeDriftMetrics('session-1');

    expect(metrics.totalDiagnoses).toBe(5);
    expect(metrics.lockedCount).toBe(3);
    expect(metrics.disputeCount).toBe(2);
    // lockRate = 3/10 = 0.3
    expect(metrics.lockRate).toBe(0.3);
    // disputeRate = 2/10 = 0.2
    expect(metrics.disputeRate).toBe(0.2);
    expect(metrics.reDiagnosisConsistency).toBe(0.8);
  });

  it('总症候条目为 0 时比率返回 0，一致率默认 1.0', async () => {
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 }); // total
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 }); // locked
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 }); // dispute
    mockDb.getAllAsync.mockResolvedValueOnce([]); // 无诊断行
    mockDb.getFirstAsync.mockResolvedValueOnce(null); // consistency null → 默认 1.0

    const metrics = await computeDriftMetrics('session-1');

    expect(metrics.totalDiagnoses).toBe(0);
    expect(metrics.lockedCount).toBe(0);
    expect(metrics.disputeCount).toBe(0);
    expect(metrics.lockRate).toBe(0);
    expect(metrics.disputeRate).toBe(0);
    expect(metrics.reDiagnosisConsistency).toBe(1.0);
  });

  it('JSON 解析失败的行被跳过，不影响其他行计算', async () => {
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 2 }); // total
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 1 }); // locked
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 }); // dispute
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndromes: 'invalid-json' }, // 解析失败，跳过
      { syndromes: JSON.stringify(['P001', 'P002']) }, // 有效，2 条目
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ consistency: 1.0 });

    const metrics = await computeDriftMetrics('session-1');

    expect(metrics.totalDiagnoses).toBe(2);
    expect(metrics.lockedCount).toBe(1);
    // totalSyndromeEntries = 2（仅第二行有效）
    // lockRate = 1/2 = 0.5
    expect(metrics.lockRate).toBe(0.5);
    expect(metrics.disputeRate).toBe(0);
    expect(metrics.reDiagnosisConsistency).toBe(1.0);
  });

  it('指标值会被四舍五入到两位小数', async () => {
    // totalDiagnoses=3
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 3 });
    // lockedCount=1
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 1 });
    // disputeCount=1
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 1 });
    // diagRows: 3 个症候条目
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndromes: JSON.stringify(['P001']) },
      { syndromes: JSON.stringify(['P002']) },
      { syndromes: JSON.stringify(['P003']) },
    ]);
    // consistencyRow: 0.666... → round(66.666...) = 67 → 0.67
    mockDb.getFirstAsync.mockResolvedValueOnce({ consistency: 2 / 3 });

    const metrics = await computeDriftMetrics('session-1');

    // lockRate = 1/3 = 0.333... → round(33.33) = 33 → 0.33
    expect(metrics.lockRate).toBe(0.33);
    // disputeRate = 1/3 → 0.33
    expect(metrics.disputeRate).toBe(0.33);
    // reDiagnosisConsistency = 2/3 → 0.67
    expect(metrics.reDiagnosisConsistency).toBe(0.67);
  });
});

// ========== unlockSyndromes ==========

describe('unlockSyndromes', () => {
  it('空数组直接返回 0 且不调用 DB', async () => {
    const result = await unlockSyndromes('session-1', []);

    expect(result).toBe(0);
    expect(getDb).not.toHaveBeenCalled();
    expect(mockDb.runAsync).not.toHaveBeenCalled();
  });

  it('非空数组调用 runAsync 并返回 changes', async () => {
    mockDb.runAsync.mockResolvedValueOnce({ changes: 2 });

    const result = await unlockSyndromes('session-1', ['P001', 'P002']);

    expect(result).toBe(2);
    expect(getDb).toHaveBeenCalledTimes(1);
    expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE active_problem');
    expect(sql).toContain("status = 'resolved'");
    expect(sql).toContain('IN (?,?)');
    // Wave 6 后参数顺序：[resolvedAt, updated_at, sessionId, ...syndromeIds]
    expect(params).toEqual([1700000000, 1700000000, 'session-1', 'P001', 'P002']);
  });

  it('单个症候也能正常处理（占位符为单个 ?）', async () => {
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });

    const result = await unlockSyndromes('session-1', ['P005']);

    expect(result).toBe(1);
    const [sql, params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('IN (?)');
    expect(params).toEqual([1700000000, 1700000000, 'session-1', 'P005']);
  });
});

// ========== autoCheckAndUnlock ==========

describe('autoCheckAndUnlock', () => {
  it('对每个 active 症候检测并仅解锁满足条件的症候', async () => {
    // 1) autoCheckAndUnlock 获取 active 列表
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndrome_id: 'P001' },
      { syndrome_id: 'P002' },
    ]);
    // 2) P001: 连续 2 次 failed → shouldUnlock=true
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'failed' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });
    // 3) P002: 1 次 failed + 1 次 success → shouldUnlock=false
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'success' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });
    // 4) unlockSyndromes 的 runAsync
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual(['P001']);
    expect(getDb).toHaveBeenCalled();
    expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE active_problem');
    // Wave 6 后参数顺序：[resolvedAt, updated_at, sessionId, ...syndromeIds]
    expect(params).toEqual([1700000000, 1700000000, 'session-1', 'P001']);
  });

  it('无 active 症候时返回空数组且不调用 unlock', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([]);

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual([]);
    expect(mockDb.runAsync).not.toHaveBeenCalled();
  });

  it('所有 active 症候均不满足解锁条件 → 返回空数组且不调用 unlock', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([{ syndrome_id: 'P001' }]);
    // P001: 1 次 failed + 1 次 success → 不解锁
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'success' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual([]);
    expect(mockDb.runAsync).not.toHaveBeenCalled();
  });

  it('多个症候均满足解锁 → 全部解锁', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndrome_id: 'P001' },
      { syndrome_id: 'P002' },
    ]);
    // P001: 2 次 failed
    mockDb.getAllAsync.mockResolvedValueOnce([
      { result: 'failed' },
      { result: 'failed' },
    ]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });
    // P002: 质疑 2 次
    mockDb.getAllAsync.mockResolvedValueOnce([]);
    mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 2 });
    // unlockSyndromes 的 runAsync
    mockDb.runAsync.mockResolvedValueOnce({ changes: 2 });

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual(['P001', 'P002']);
    expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
    const [, params] = mockDb.runAsync.mock.calls[0];
    // Wave 6 后参数顺序：[resolvedAt, updated_at, sessionId, ...syndromeIds]
    expect(params).toEqual([1700000000, 1700000000, 'session-1', 'P001', 'P002']);
  });
});

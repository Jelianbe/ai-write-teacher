/**
 * diagnosis-service 锁逻辑单元测试
 *
 * Wave 6 后原 diagnosis-lock.ts 已被 diagnosis-service.ts 吸收，本测试改为直接测 diagnosis-service。
 * 测试目标（CAL-5 诊断锁定边界系统化）：
 *  - shouldUnlockSyndrome 解锁触发判断（依赖 DB）
 *  - unlockSyndromes 批量解锁（依赖 DB）
 *  - autoCheckAndUnlock 自动检测并解锁（依赖 DB）
 */

import {
  shouldUnlockSyndrome,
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

// T-001 修复后：shouldUnlockSyndrome 通过 getTeachingHistory
// 读取 teaching_history JSON 列（原 SQL 把 JSON 列当表查必抛错）
const mockTeachingHistory: Array<{
  type: 'confirmation';
  syndromes: string[];
  syndromeName: string;
  action: 'confirmed' | 'disputed';
  timestamp: number;
  sessionId: string;
}> = [];

jest.mock('../db/dao/student-model-dao', () => ({
  getTeachingHistory: jest.fn(async () => mockTeachingHistory),
  appendTeachingHistory: jest.fn(async () => undefined),
}));

import { getDb } from '../db/index';
import { getTeachingHistory } from '../db/dao/student-model-dao';

beforeEach(() => {
  jest.clearAllMocks();
  // 重置实现以清空 mockResolvedValueOnce 队列，再重设默认返回值
  mockDb.getAllAsync.mockReset().mockResolvedValue([]);
  mockDb.getFirstAsync.mockReset().mockResolvedValue(null);
  mockDb.runAsync.mockReset().mockResolvedValue({ changes: 0 });
  mockDb.execAsync.mockReset().mockResolvedValue(undefined);
  // 重置 teaching history（用 splice 清空原数组引用，保持 mock 不变）
  mockTeachingHistory.splice(0, mockTeachingHistory.length);
  (getTeachingHistory as jest.Mock).mockReset().mockResolvedValue([]);
});

// ========== shouldUnlockSyndrome ==========

describe('shouldUnlockSyndrome', () => {
  // T-001 修复后：teaching_history 是 student_model 的 JSON 列，应用层过滤
  // consecutiveFailedTrainings 恒为 0（training-evaluator 尚未接入生产路径）
  // 仅 disputeCount（action='disputed'）有真实数据

  it('无 teaching_history → shouldUnlock=false, 全 0', async () => {
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([]);

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.disputeCount).toBe(0);
    expect(result.reason).toBe('不满足解锁条件');
  });

  it('disputeCount ≥ 2 → shouldUnlock=true', async () => {
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 1, sessionId: 'session-1' },
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 2, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(true);
    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.disputeCount).toBe(2);
    expect(result.reason).toContain('被质疑 2 次');
  });

  it('disputeCount=1 → shouldUnlock=false', async () => {
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 1, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.disputeCount).toBe(1);
    expect(result.reason).toBe('不满足解锁条件');
  });

  it('disputed 记录的 syndromes 不含目标症候 → disputeCount=0', async () => {
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P002'], syndromeName: 'x', action: 'disputed', timestamp: 1, sessionId: 'session-1' },
      { type: 'confirmation', syndromes: ['P003'], syndromeName: 'x', action: 'disputed', timestamp: 2, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.disputeCount).toBe(0);
  });

  it('confirmed 记录不计入 disputeCount', async () => {
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'confirmed', timestamp: 1, sessionId: 'session-1' },
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'confirmed', timestamp: 2, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P001');

    expect(result.shouldUnlock).toBe(false);
    expect(result.disputeCount).toBe(0);
  });

  it('调用 getTeachingHistory 并传入正确的 sessionId', async () => {
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([]);

    await shouldUnlockSyndrome('session-xyz', 'P999');

    expect(getTeachingHistory).toHaveBeenCalledWith('session-xyz');
  });
});

// ========== unlockSyndromes ==========

describe('unlockSyndromes', () => {
  // T-004 修复后：resolveSyndromesBatch
  //   - SQL 去掉 updated_at（active_problem 表无此字段）
  //   - 新增 sessions.diagnosis_summary 重算：getFirstAsync(counts) + getFirstAsync(sessionRow) + runAsync(UPDATE sessions)

  it('空数组直接返回 0 且不调用 DB', async () => {
    const result = await unlockSyndromes('session-1', []);

    expect(result).toBe(0);
    expect(getDb).not.toHaveBeenCalled();
    expect(mockDb.runAsync).not.toHaveBeenCalled();
  });

  it('非空数组调用 runAsync 并返回 changes', async () => {
    mockDb.runAsync.mockResolvedValueOnce({ changes: 2 }); // UPDATE active_problem
    // summary 重算：counts 查询
    mockDb.getFirstAsync.mockResolvedValueOnce({ total: 3, resolved: 2 });
    // summary 重算：sessionRow 查询
    mockDb.getFirstAsync.mockResolvedValueOnce({ diagnosis_summary: '{"total_problems":3,"resolved_problems":1}' });
    // summary 重算：UPDATE sessions
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });

    const result = await unlockSyndromes('session-1', ['P001', 'P002']);

    expect(result).toBe(2);
    expect(getDb).toHaveBeenCalledTimes(1);
    // 两次 runAsync：UPDATE active_problem + UPDATE sessions
    expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
    const [sql, params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE active_problem');
    expect(sql).toContain("status = 'resolved'");
    expect(sql).toContain('IN (?,?)');
    // T-004 修复后参数顺序：[resolvedAt, sessionId, ...syndromeIds]（无 updated_at）
    expect(params).toEqual([1700000000, 'session-1', 'P001', 'P002']);
  });

  it('单个症候也能正常处理（占位符为单个 ?）', async () => {
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });
    mockDb.getFirstAsync.mockResolvedValueOnce({ total: 1, resolved: 1 });
    mockDb.getFirstAsync.mockResolvedValueOnce({ diagnosis_summary: '{}' });
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });

    const result = await unlockSyndromes('session-1', ['P005']);

    expect(result).toBe(1);
    const [sql, params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('IN (?)');
    expect(params).toEqual([1700000000, 'session-1', 'P005']);
  });
});

// ========== autoCheckAndUnlock ==========

describe('autoCheckAndUnlock', () => {
  // T-001 修复后：shouldUnlockSyndrome 通过 getTeachingHistory 读 teaching_history
  // consecutiveFailedTrainings 恒为 0，仅 disputeCount 触发解锁

  it('对每个 active 症候检测并仅解锁满足条件的症候', async () => {
    // 1) autoCheckAndUnlock 获取 active 列表
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndrome_id: 'P001' },
      { syndrome_id: 'P002' },
    ]);
    // 2) P001 shouldUnlockSyndrome: disputed 2 次 → shouldUnlock=true
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 1, sessionId: 'session-1' },
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 2, sessionId: 'session-1' },
    ]);
    // 3) P002 shouldUnlockSyndrome: 无 disputed → shouldUnlock=false
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([]);
    // 4) unlockSyndromes 的 runAsync + summary 重算
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 }); // UPDATE active_problem
    mockDb.getFirstAsync.mockResolvedValueOnce({ total: 2, resolved: 1 }); // counts
    mockDb.getFirstAsync.mockResolvedValueOnce({ diagnosis_summary: '{}' }); // sessionRow
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 }); // UPDATE sessions

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual(['P001']);
    expect(getDb).toHaveBeenCalled();
    // 2 次 runAsync：UPDATE active_problem + UPDATE sessions
    expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
    const [sql, params] = mockDb.runAsync.mock.calls[0];
    expect(sql).toContain('UPDATE active_problem');
    // T-004 修复后参数顺序：[resolvedAt, sessionId, ...syndromeIds]
    expect(params).toEqual([1700000000, 'session-1', 'P001']);
  });

  it('无 active 症候时返回空数组且不调用 unlock', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([]);

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual([]);
    expect(mockDb.runAsync).not.toHaveBeenCalled();
  });

  it('所有 active 症候均不满足解锁条件 → 返回空数组且不调用 unlock', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([{ syndrome_id: 'P001' }]);
    // P001: 无 disputed → shouldUnlock=false
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([]);

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual([]);
    expect(mockDb.runAsync).not.toHaveBeenCalled();
  });

  it('多个症候均满足解锁 → 全部解锁', async () => {
    mockDb.getAllAsync.mockResolvedValueOnce([
      { syndrome_id: 'P001' },
      { syndrome_id: 'P002' },
    ]);
    // P001: disputed 2 次 → shouldUnlock=true
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 1, sessionId: 'session-1' },
      { type: 'confirmation', syndromes: ['P001'], syndromeName: 'x', action: 'disputed', timestamp: 2, sessionId: 'session-1' },
    ]);
    // P002: disputed 2 次 → shouldUnlock=true
    (getTeachingHistory as jest.Mock).mockResolvedValueOnce([
      { type: 'confirmation', syndromes: ['P002'], syndromeName: 'x', action: 'disputed', timestamp: 3, sessionId: 'session-1' },
      { type: 'confirmation', syndromes: ['P002'], syndromeName: 'x', action: 'disputed', timestamp: 4, sessionId: 'session-1' },
    ]);
    // unlockSyndromes 的 runAsync + summary 重算
    mockDb.runAsync.mockResolvedValueOnce({ changes: 2 });
    mockDb.getFirstAsync.mockResolvedValueOnce({ total: 2, resolved: 2 });
    mockDb.getFirstAsync.mockResolvedValueOnce({ diagnosis_summary: '{}' });
    mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });

    const unlocked = await autoCheckAndUnlock('session-1');

    expect(unlocked).toEqual(['P001', 'P002']);
    expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
    const [, params] = mockDb.runAsync.mock.calls[0];
    // T-004 修复后参数顺序：[resolvedAt, sessionId, ...syndromeIds]
    expect(params).toEqual([1700000000, 'session-1', 'P001', 'P002']);
  });
});

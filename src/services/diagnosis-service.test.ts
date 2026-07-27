/**
 * diagnosis-service 单元测试
 *
 * 覆盖关键编排逻辑：commitDiagnosisWithHistory 的
 * 严重度排序 / teaching_mode 默认为 socratic / 写入失败降级
 */

import { commitDiagnosisWithHistory, shouldUnlockSyndrome } from './diagnosis-service';

// ========== Mock DAOs ==========

jest.mock('../db/dao/diagnosis-dao', () => ({
  commitDiagnosis: jest.fn(() => Promise.resolve()),
  getAllDiagnoses: jest.fn(() => Promise.resolve([])),
  confirmDiagnosis: jest.fn(() => Promise.resolve()),
  disputeDiagnosis: jest.fn(() => Promise.resolve()),
  // Wave 6 后 diagnosis-service.unlockSyndromes 调用 resolveSyndromesBatch
  resolveSyndromesBatch: jest.fn(() => Promise.resolve(0)),
}));

// Wave 6 后 commitDiagnosisWithHistory 内部 autoCheckAndUnlock 会调用 getDb，
// 需要显式 mock '../db/index' 以返回空查询结果（jest.setup.ts 只 mock 了 openDatabaseSync）
// Wave 6 followup：commitDiagnosisWithHistory 用 db.withTransactionAsync 包裹，
// mock 需要支持 withTransactionAsync 直接执行回调
const mockDb = {
  getAllAsync: jest.fn(() => Promise.resolve([])),
  getFirstAsync: jest.fn(() => Promise.resolve(null)),
  runAsync: jest.fn(() => Promise.resolve({ changes: 0, lastInsertRowId: 0 })),
  execAsync: jest.fn(() => Promise.resolve()),
  withTransactionAsync: jest.fn(async (cb: () => Promise<unknown>) => cb()),
};

jest.mock('../db/index', () => ({
  getDb: jest.fn(async () => mockDb),
  nowSec: jest.fn(() => 1700000000),
  uuid: jest.fn(() => 'mock-svc-uuid'),
  stringifyJson: (v: unknown) => JSON.stringify(v ?? null),
}));

jest.mock('../db/dao/student-model-dao', () => ({
  appendTeachingHistory: jest.fn(() => Promise.resolve()),
  getTeachingHistory: jest.fn(() => Promise.resolve([])),
}));

jest.mock('./student-profile', () => ({
  buildStudentContext: jest.fn(() =>
    Promise.resolve({
      text: '',
      profile: {
        proficiency: 'beginner',
        confidence: 0,
        syndromeProfile: {},
        totalSessions: 0,
      },
    }),
  ),
}));

// T-011: syndrome-scheduler mock 已移除（processNewDiagnosis 调用已从 commitDiagnosisWithHistory 砍除）

import { commitDiagnosis } from '../db/dao/diagnosis-dao';
import { appendTeachingHistory } from '../db/dao/student-model-dao';
import type { DiagnosisResult, Severity } from '../types/db';

// ========== 辅助 ==========

function makeDiagnosis(overrides: Partial<DiagnosisResult> = {}): Omit<
  DiagnosisResult,
  'session_id' | 'message_id'
> {
  return {
    syndromes: [
      {
        syndrome_id: 'P003',
        name: '情绪标签化',
        severity: 'L2' as Severity,
        evidence: ['test'],
        explanation: '',
      },
    ],
    ...overrides,
  } as Omit<DiagnosisResult, 'session_id' | 'message_id'>;
}

beforeEach(() => {
  jest.clearAllMocks();
  // 默认：无历史诊断
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getAllDiagnoses } = require('../db/dao/diagnosis-dao');
  getAllDiagnoses.mockResolvedValue([]);
});

// ========== commitDiagnosisWithHistory ==========

describe('commitDiagnosisWithHistory', () => {
  it('should commit diagnosis with correct session_id and message_id', async () => {
    await commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1');

    expect(commitDiagnosis).toHaveBeenCalledTimes(1);
    const arg = (commitDiagnosis as jest.Mock).mock.calls[0][0];
    expect(arg.session_id).toBe('session-1');
    expect(arg.message_id).toBe('msg-1');
  });

  it('should append teaching history with type: diagnosis', async () => {
    await commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1');

    expect(appendTeachingHistory).toHaveBeenCalledTimes(1);
    const [sessionId, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(sessionId).toBe('session-1');
    expect(record.type).toBe('diagnosis');
  });

  it('should default teaching_mode to "socratic" when not provided', async () => {
    await commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1');

    const [, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(record.teaching_mode).toBe('socratic');
  });

  it('should use provided teaching_mode when present', async () => {
    await commitDiagnosisWithHistory(
      makeDiagnosis({ teaching_mode: 'direct' }),
      'session-1',
      'msg-1',
    );

    const [, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(record.teaching_mode).toBe('direct');
  });

  it('should calculate maxSeverity correctly (single L3)', async () => {
    const diagnosis = makeDiagnosis({
      syndromes: [
        {
          syndrome_id: 'P003',
          name: '严重问题',
          severity: 'L3' as Severity,
          evidence: ['test'],
          explanation: '',
        },
        {
          syndrome_id: 'P004',
          name: '轻微问题',
          severity: 'L1' as Severity,
          evidence: ['test'],
          explanation: '',
        },
      ],
    });

    await commitDiagnosisWithHistory(diagnosis, 'session-1', 'msg-1');

    const [, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(record.maxSeverity).toBe('L3');
  });

  it('should calculate maxSeverity correctly (multiple severities)', async () => {
    const diagnosis = makeDiagnosis({
      syndromes: [
        {
          syndrome_id: 'P005',
          name: '中等问题',
          severity: 'L2' as Severity,
          evidence: ['test'],
          explanation: '',
        },
        {
          syndrome_id: 'P006',
          name: '轻微问题',
          severity: 'L1' as Severity,
          evidence: ['test'],
          explanation: '',
        },
      ],
    });

    await commitDiagnosisWithHistory(diagnosis, 'session-1', 'msg-1');

    const [, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(record.maxSeverity).toBe('L2');
  });

  // T-011: 'should call processNewDiagnosis with correct syndrome list' 已移除
  // processNewDiagnosis 调用已从 commitDiagnosisWithHistory 砍除

  it('should not throw when appendTeachingHistory fails', async () => {
    (appendTeachingHistory as jest.Mock).mockRejectedValueOnce(
      new Error('DB error'),
    );
    // commitDiagnosis 要先成功
    (commitDiagnosis as jest.Mock).mockResolvedValueOnce(undefined);

    await expect(
      commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1'),
    ).resolves.not.toThrow();

    // Wave 6 followup：事务内 appendTeachingHistory 失败，commitDiagnosis 仍被调用过
    expect(commitDiagnosis).toHaveBeenCalledTimes(1);
  });

  // T-011: 'should not throw when processNewDiagnosis fails' 已移除
  // processNewDiagnosis 调用已从 commitDiagnosisWithHistory 砍除

  it('should not throw when commitDiagnosis itself fails', async () => {
    (commitDiagnosis as jest.Mock).mockRejectedValueOnce(
      new Error('DB write error'),
    );

    await expect(
      commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1'),
    ).resolves.not.toThrow();

    // 诊断写入失败后，不应该再尝试写 teaching_history
    expect(appendTeachingHistory).not.toHaveBeenCalled();
  });

  // ========== Wave 6 followup：事务回滚验证（负向测试）==========

  it('Wave 6 followup: should wrap writes in db.withTransactionAsync', async () => {
    await commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1');

    expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
    // 验证传入的是函数
    const arg = (mockDb.withTransactionAsync as jest.Mock).mock.calls[0][0];
    expect(typeof arg).toBe('function');
  });

  it('Wave 6 followup: appendTeachingHistory 失败时事务回滚（T-011 后无 processNewDiagnosis）', async () => {
    (commitDiagnosis as jest.Mock).mockResolvedValueOnce(undefined);
    (appendTeachingHistory as jest.Mock).mockRejectedValueOnce(
      new Error('TeachingHistory write error'),
    );

    await expect(
      commitDiagnosisWithHistory(makeDiagnosis(), 'session-1', 'msg-1'),
    ).resolves.not.toThrow();

    // 事务语义：appendTeachingHistory 失败 → 后续 autoCheckAndUnlock 不应执行
    expect(commitDiagnosis).toHaveBeenCalledTimes(1);
    expect(appendTeachingHistory).toHaveBeenCalledTimes(1);
    // T-011: processNewDiagnosis 已移除，不再断言
    // autoCheckAndUnlock 内部会调用 getDb().getAllAsync，失败时不应触达
    expect(mockDb.getAllAsync).not.toHaveBeenCalled();
  });

  // T-011: 'Wave 6 followup: processNewDiagnosis 失败时 autoCheckAndUnlock 不应被调用' 已移除
  // processNewDiagnosis 调用已从 commitDiagnosisWithHistory 砍除

  it('should include syndrome list in history record', async () => {
    const diagnosis = makeDiagnosis({
      syndromes: [
        {
          syndrome_id: 'P003',
          name: '情绪标签化',
          severity: 'L2' as Severity,
          evidence: ['test'],
          explanation: '',
        },
        {
          syndrome_id: 'P005',
          name: '视角漂移',
          severity: 'L1' as Severity,
          evidence: ['test'],
          explanation: '',
        },
      ],
    });

    await commitDiagnosisWithHistory(diagnosis, 'session-1', 'msg-1');

    const [, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(record.syndromes).toEqual(['P003', 'P005']);
  });

  it('should handle new extended syndromes (P014-P021)', async () => {
    const diagnosis = makeDiagnosis({
      syndromes: [
        {
          syndrome_id: 'P014',
          name: '结尾乏力症',
          severity: 'L2' as Severity,
          evidence: ['test evidence'],
          explanation: '',
        },
        {
          syndrome_id: 'P018',
          name: '人设崩塌症',
          severity: 'L3' as Severity,
          evidence: ['test evidence 2'],
          explanation: '',
        },
      ],
    });

    await commitDiagnosisWithHistory(diagnosis, 'session-1', 'msg-1');

    expect(commitDiagnosis).toHaveBeenCalledTimes(1);
    const [, record] = (appendTeachingHistory as jest.Mock).mock.calls[0];
    expect(record.syndromes).toEqual(['P014', 'P018']);
    expect(record.maxSeverity).toBe('L3');
  });
});

// ============================================================
// B3c-2: shouldUnlockSyndrome 测试（§4.2 B）
// ============================================================
describe('B3c-2: shouldUnlockSyndrome', () => {
  const { getTeachingHistory } = require('../db/dao/student-model-dao');

  beforeEach(() => {
    jest.clearAllMocks();
    getTeachingHistory.mockResolvedValue([]);
  });

  it('B1: 0 条 TrainingRecord → consecutiveFailedTrainings=0, shouldUnlock=false', async () => {
    getTeachingHistory.mockResolvedValue([]);

    const result = await shouldUnlockSyndrome('session-1', 'P003');

    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.shouldUnlock).toBe(false);
  });

  it('B2: 3 条 failed TrainingRecord → consecutiveFailedTrainings=3, shouldUnlock=true', async () => {
    getTeachingHistory.mockResolvedValue([
      { type: 'training', syndromeId: 'P003', result: 'failed', timestamp: 1700000001, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P003', result: 'failed', timestamp: 1700000002, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P003', result: 'failed', timestamp: 1700000003, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P003');

    expect(result.consecutiveFailedTrainings).toBe(3);
    expect(result.shouldUnlock).toBe(true);
  });

  it('B3: 2 条 failed + 1 条 passed（按时间正序）→ consecutiveFailedTrainings=0', async () => {
    getTeachingHistory.mockResolvedValue([
      { type: 'training', syndromeId: 'P003', result: 'failed', timestamp: 1700000001, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P003', result: 'failed', timestamp: 1700000002, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P003', result: 'passed', timestamp: 1700000003, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P003');

    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.shouldUnlock).toBe(false);
  });

  it('B4: 5 条 failed TrainingRecord（其他症候）→ 不计入本症候统计', async () => {
    getTeachingHistory.mockResolvedValue([
      { type: 'training', syndromeId: 'P004', result: 'failed', timestamp: 1700000001, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P004', result: 'failed', timestamp: 1700000002, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P004', result: 'failed', timestamp: 1700000003, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P004', result: 'failed', timestamp: 1700000004, sessionId: 'session-1' },
      { type: 'training', syndromeId: 'P004', result: 'failed', timestamp: 1700000005, sessionId: 'session-1' },
    ]);

    const result = await shouldUnlockSyndrome('session-1', 'P003');

    expect(result.consecutiveFailedTrainings).toBe(0);
    expect(result.shouldUnlock).toBe(false);
  });
});

import {
  commitDiagnosis,
  resolveProblem,
  listDiagnosesForRef,
  listActiveProblems,
  getAllDiagnoses,
  getLatestDiagnosis,
  listDiagnosisHistory,
  getLatestTeachingFocus,
  getRecentFocusHistory,
} from '../diagnosis-dao';
import type { DiagnosisResult } from '../../../types/db';

// Mock 跨 DAO 依赖
jest.mock('../reference-dao', () => ({
  getPrimaryReference: jest.fn(),
}));

jest.mock('../basic-dao', () => ({
  updateChapterDiagnosedAt: jest.fn(),
}));

jest.mock('../student-model-dao', () => ({
  appendTeachingHistory: jest.fn(),
}));

jest.mock('../../../utils/phase-transition', () => ({
  validatePhaseTransition: jest.fn().mockReturnValue(true),
}));

import * as referenceDao from '../reference-dao';
import * as basicDao from '../basic-dao';
import * as phaseTransition from '../../../utils/phase-transition';

const mockDb = {
  runAsync: jest.fn(),
  getAllAsync: jest.fn(),
  getFirstAsync: jest.fn(),
  withTransactionAsync: jest.fn(),
  execAsync: jest.fn(),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  uuid: jest.fn(() => 'mock-diag-uuid'),
  nowSec: jest.fn(() => 1700000000),
  stringifyJson: (v: unknown) => JSON.stringify(v ?? null),
}));

const baseResult: DiagnosisResult = {
  session_id: 's1',
  message_id: 'msg1',
  syndromes: [
    { syndrome_id: 'P001', name: '句式单调', severity: 'L2', evidence: [], explanation: '' },
    { syndrome_id: 'P002', name: '逻辑断裂', severity: 'L3', evidence: [], explanation: '' },
  ],
  suggested_actions: ['多练习句式变换', '注意逻辑连贯'],
  root_cause_analysis: '基础薄弱',
  next_focus: '句式多样性',
  confidence: 0.85,
};

function resetMocks() {
  jest.clearAllMocks();
  mockDb.runAsync.mockReset().mockResolvedValue({ changes: 1 });
  mockDb.getAllAsync.mockReset().mockResolvedValue([]);
  mockDb.getFirstAsync.mockReset().mockResolvedValue(null);
  mockDb.withTransactionAsync.mockReset().mockImplementation(async (fn: () => Promise<void>) => {
    await fn();
  });
  mockDb.execAsync.mockReset().mockResolvedValue(undefined);
  (referenceDao.getPrimaryReference as jest.Mock).mockReset().mockResolvedValue(null);
  (phaseTransition.validatePhaseTransition as jest.Mock).mockReset().mockReturnValue(true);
  (basicDao.updateChapterDiagnosedAt as jest.Mock).mockReset().mockResolvedValue(undefined);
}

beforeEach(() => {
  resetMocks();
});

describe('diagnosis-dao', () => {
  describe('commitDiagnosis', () => {
    test('首次诊断：写入 diagnoses + active_problems + summary', async () => {
      // commitDiagnosis 内部 getFirstAsync 调用顺序:
      // 1) 上轮诊断 2) counts 3) current_phase
      mockDb.getFirstAsync
        .mockResolvedValueOnce(null) // 无上轮诊断
        .mockResolvedValueOnce({ total: 2, resolved: 0 }) // counts（事务内，INSERT+UPSERT 后）
        .mockResolvedValueOnce({ current_phase: 'P0_ENGAGE' }); // getPhase

      const id = await commitDiagnosis({
        ...baseResult,
        suggested_phase: 'P1_WORLD',
      });

      expect(id).toBe('mock-diag-uuid');
      expect(mockDb.withTransactionAsync).toHaveBeenCalled();

      // 事务内 runAsync: INSERT(1) + 2xUPSERT(2) + UPDATE sessions(1) + UPDATE teaching_progress(1)
      // + UPDATE teaching_state(1) = 6
      expect(mockDb.runAsync.mock.calls.length).toBeGreaterThanOrEqual(6);
    });

    test('NO_OP 症候：同症候同严重度时跳过 INSERT', async () => {
      mockDb.getFirstAsync
        .mockResolvedValueOnce({
          syndromes: JSON.stringify([
            { syndrome_id: 'P001', name: '句式单调', severity: 'L2', evidence: [] },
          ]),
        }) // 上轮：P001 也是 L2 → NO_OP
        .mockResolvedValueOnce({ total: 5, resolved: 2 }) // counts
        .mockResolvedValueOnce({ current_phase: 'P1_WORLD' }); // getPhase

      await commitDiagnosis(baseResult);

      // 第 1 次 runAsync：INSERT diagnosis_results，filteredSyndromes 只有 P002
      const insertCall = mockDb.runAsync.mock.calls[0];
      const syndromesJson = insertCall[1][3] as string;
      const syndromes = JSON.parse(syndromesJson);
      expect(syndromes).toHaveLength(1);
      expect(syndromes[0].syndrome_id).toBe('P002');
    });

    test('target_ref 优先使用传入值，不调 getPrimaryReference', async () => {
      mockDb.getFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: 2, resolved: 0 })
        .mockResolvedValueOnce({ current_phase: 'P0_ENGAGE' });

      await commitDiagnosis({
        ...baseResult,
        target_ref_type: 'chapter',
        target_ref_id: 'c1',
      });

      expect(referenceDao.getPrimaryReference).not.toHaveBeenCalled();
      const insertCall = mockDb.runAsync.mock.calls[0];
      expect(insertCall[1][10]).toBe('chapter');
      expect(insertCall[1][11]).toBe('c1');
    });

    test('target_ref 缺省时取主引用', async () => {
      (referenceDao.getPrimaryReference as jest.Mock).mockResolvedValue({
        ref_type: 'manuscript',
        ref_id: 'm999',
      });
      mockDb.getFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: 2, resolved: 0 })
        .mockResolvedValueOnce({ current_phase: 'P0_ENGAGE' });

      await commitDiagnosis(baseResult);

      expect(referenceDao.getPrimaryReference).toHaveBeenCalledWith('s1');
      const insertCall = mockDb.runAsync.mock.calls[0];
      expect(insertCall[1][10]).toBe('manuscript');
      expect(insertCall[1][11]).toBe('m999');
    });

    test('合法阶段迁移时更新 teaching_state', async () => {
      (phaseTransition.validatePhaseTransition as jest.Mock).mockReturnValue(true);
      mockDb.getFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: 5, resolved: 2 })
        .mockResolvedValueOnce({ current_phase: 'P1_DIAGNOSIS' });

      await commitDiagnosis({
        ...baseResult,
        suggested_phase: 'P2_PRACTICE_LOOP',
      });

      const updateTeachCall = mockDb.runAsync.mock.calls.find(
        (call: unknown[]) => typeof call[0] === 'string' && (call[0] as string).includes('UPDATE teaching_state'),
      );
      expect(updateTeachCall).toBeDefined();
      expect(updateTeachCall![1]).toContain('P2_PRACTICE_LOOP');
    });

    test('不合法阶段迁移时保持当前阶段', async () => {
      (phaseTransition.validatePhaseTransition as jest.Mock).mockReturnValue(false);
      mockDb.getFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: 2, resolved: 0 })
        .mockResolvedValueOnce({ current_phase: 'P0_ENGAGE' });

      await commitDiagnosis({
        ...baseResult,
        suggested_phase: 'P2_PRACTICE_LOOP',
      });

      const updateSessionCall = mockDb.runAsync.mock.calls.find(
        (call: unknown[]) => typeof call[0] === 'string' && (call[0] as string).includes('UPDATE sessions SET diagnosis_summary'),
      );
      const summaryJson = JSON.parse(updateSessionCall![1][0] as string);
      expect(summaryJson.current_phase).toBe('P0_ENGAGE');
    });

    test('章节引用时更新 chapters.last_diagnosed_at', async () => {
      mockDb.getFirstAsync
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ total: 2, resolved: 0 })
        .mockResolvedValueOnce({ current_phase: 'P0_ENGAGE' });

      await commitDiagnosis({
        ...baseResult,
        target_ref_type: 'chapter',
        target_ref_id: 'c1',
      });

      expect(basicDao.updateChapterDiagnosedAt).toHaveBeenCalledWith('c1');
    });
  });

  describe('resolveProblem', () => {
    test('标记症候为已解决', async () => {
      // T-004 修复后 resolveSyndromesBatch 加了 summary 重算：
      //   1) UPDATE active_problem（status='resolved'）
      //   2) SELECT counts（total/resolved）
      //   3) SELECT sessionRow（diagnosis_summary）
      //   4) UPDATE sessions（diagnosis_summary）
      mockDb.getFirstAsync
        .mockResolvedValueOnce({ total: 1, resolved: 1 })
        .mockResolvedValueOnce({ diagnosis_summary: '{}' });

      await resolveProblem('s1', 'P001');

      // T-004 修复后参数顺序：[resolvedAt, sessionId, ...syndromeIds]（去掉 updated_at）
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining("status = 'resolved'"),
        [1700000000, 's1', 'P001'],
      );
    });
  });

  // confirmDiagnosis / disputeDiagnosis 内部使用动态 import('./student-model-dao')
  // Jest 默认不支持动态 import 而需要 --experimental-vm-modules
  // 已通过集成测试（diagnosis-store.test.ts）间接覆盖这些路径

  describe('listDiagnosesForRef', () => {
    test('按 target_ref 聚合诊断', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'd1', session_id: 's1', message_id: 'm1', syndromes: '[]', confidence: 0.8, timestamp: 1700000000 },
      ]);

      const result = await listDiagnosesForRef('chapter', 'c1');

      expect(result).toHaveLength(1);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('target_ref_type = ? AND target_ref_id = ?'),
        ['chapter', 'c1'],
      );
    });
  });

  describe('listActiveProblems', () => {
    test('返回活跃症候列表', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { syndrome_id: 'P001', syndrome_name: '句式单调', severity: 'L2' },
      ]);

      const result = await listActiveProblems('s1');

      expect(result).toHaveLength(1);
      expect(result[0].syndrome_id).toBe('P001');
    });

    test('空列表', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);
      expect(await listActiveProblems('s1')).toEqual([]);
    });
  });

  describe('getAllDiagnoses', () => {
    test('全量扁平化症候列表', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        {
          syndromes: JSON.stringify([
            { syndrome_id: 'P001', name: '句式单调', severity: 'L2', evidence: [] },
          ]),
          session_id: 's1',
          timestamp: 1700000000,
        },
      ]);

      const result = await getAllDiagnoses();

      expect(result).toHaveLength(1);
      expect(result[0].syndromeId).toBe('P001');
      expect(result[0].severity).toBe('L2');
      expect(result[0].sessionId).toBe('s1');
    });

    test('指定 sessionId 过滤', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      await getAllDiagnoses('s1');

      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('WHERE session_id = ?'),
        ['s1'],
      );
    });

    test('JSON 解析失败跳过', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { syndromes: 'not-json', session_id: 's1', timestamp: 0 },
      ]);

      const result = await getAllDiagnoses();

      expect(result).toEqual([]);
    });
  });

  describe('getLatestDiagnosis', () => {
    test('返回最新诊断', async () => {
      const row = { id: 'd1', session_id: 's1', syndromes: '[]', timestamp: 1700000000 };
      mockDb.getFirstAsync.mockResolvedValueOnce(row);

      const result = await getLatestDiagnosis('s1');

      expect(result).toEqual(row);
    });

    test('无诊断返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);
      expect(await getLatestDiagnosis('s1')).toBeNull();
    });
  });

  describe('listDiagnosisHistory', () => {
    test('返回诊断历史列表', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'd2', session_id: 's1', syndromes: '[]', timestamp: 1700000000 },
        { id: 'd1', session_id: 's1', syndromes: '[]', timestamp: 1699999990 },
      ]);

      const result = await listDiagnosisHistory('s1');

      expect(result).toHaveLength(2);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY timestamp DESC'),
        ['s1'],
      );
    });
  });


  // ========== P2-v3 B2: 新增 focus 相关函数测试 ==========

  describe('getLatestTeachingFocus', () => {
    test('返回最新非 null 的 current_teaching_focus_id', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        current_teaching_focus_id: 'P019',
      });

      const result = await getLatestTeachingFocus('s1');

      expect(result).toBe('P019');
      expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
        expect.stringContaining('current_teaching_focus_id IS NOT NULL'),
        ['s1'],
      );
      expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY timestamp DESC LIMIT 1'),
        ['s1'],
      );
    });

    test('无诊断记录时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getLatestTeachingFocus('s1');

      expect(result).toBeNull();
    });

    test('最新诊断的 focus_id 为 null 时返回 null', async () => {
      // SQL 已过滤 NULL，DB 返回 null 表示无匹配行
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getLatestTeachingFocus('s1');

      expect(result).toBeNull();
    });

    test('返回的 focus_id 来自最新一条（ORDER BY timestamp DESC）', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        current_teaching_focus_id: 'P004',
      });

      const result = await getLatestTeachingFocus('s1');

      expect(result).toBe('P004');
      const sqlArg = mockDb.getFirstAsync.mock.calls[0][0] as string;
      expect(sqlArg).toMatch(/ORDER BY timestamp DESC/i);
    });
  });

  describe('getRecentFocusHistory', () => {
    test('返回最近 N 条 focus 历史（按时间倒序）', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { current_teaching_focus_id: 'P019', timestamp: 1700000010 },
        { current_teaching_focus_id: 'P004', timestamp: 1700000005 },
        { current_teaching_focus_id: 'P019', timestamp: 1700000000 },
      ]);

      const result = await getRecentFocusHistory('s1', 3);

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ focus_id: 'P019', timestamp: 1700000010 });
      expect(result[1]).toEqual({ focus_id: 'P004', timestamp: 1700000005 });
      expect(result[2]).toEqual({ focus_id: 'P019', timestamp: 1700000000 });
    });

    test('默认 limit=3', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      await getRecentFocusHistory('s1');

      const args = mockDb.getAllAsync.mock.calls[0];
      expect(args[1]).toEqual(['s1', 3]);
    });

    test('自定义 limit', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      await getRecentFocusHistory('s1', 5);

      const args = mockDb.getAllAsync.mock.calls[0];
      expect(args[1]).toEqual(['s1', 5]);
    });

    test('无 focus 历史时返回空数组', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      const result = await getRecentFocusHistory('s1');

      expect(result).toEqual([]);
    });

    test('SQL 过滤 NULL focus_id', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      await getRecentFocusHistory('s1');

      const sqlArg = mockDb.getAllAsync.mock.calls[0][0] as string;
      expect(sqlArg).toMatch(/current_teaching_focus_id IS NOT NULL/i);
    });

    test('返回字段映射正确（current_teaching_focus_id → focus_id）', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { current_teaching_focus_id: 'P021', timestamp: 1700000020 },
      ]);

      const result = await getRecentFocusHistory('s1');

      expect(result[0]).toHaveProperty('focus_id', 'P021');
      expect(result[0]).toHaveProperty('timestamp', 1700000020);
      // 不应保留原始的 current_teaching_focus_id 字段
      expect(result[0]).not.toHaveProperty('current_teaching_focus_id');
    });
  });
});

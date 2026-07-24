import {
  insertTeacherSuggestion,
  getActiveSuggestions,
  getAllSuggestions,
  resolveSuggestion,
} from '../teacher-suggestion-dao';
import type { TeacherSuggestionRow } from '../../../types/db';

// Mock DB 句柄（参考 diagnosis-dao.test.ts 模式）
const mockDb = {
  runAsync: jest.fn(),
  getAllAsync: jest.fn(),
  getFirstAsync: jest.fn(),
  withTransactionAsync: jest.fn(),
  execAsync: jest.fn(),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  uuid: jest.fn(() => 'mock-suggestion-uuid'),
  nowSec: jest.fn(() => 1700000000),
  stringifyJson: (v: unknown) => JSON.stringify(v ?? null),
}));

/** Editor 分支基础参数（target_syndrome_id 为 null） */
const editorParams = {
  session_id: 's1',
  message_id: 'msg1',
  source: 'editor' as const,
  teaching_decision: 'guide' as const,
  target_syndrome_id: null,
  target_dimension: 'pacing_control' as const,
  task_type: 'rewrite' as const,
  task_description: '改写这段对话',
  difficulty: 'medium' as const,
  evaluation_criteria: ['节奏紧凑', '无冗余对话'],
};

/** Diagnosis 分支基础参数（target_dimension 为 null） */
const diagnosisParams = {
  session_id: 's1',
  message_id: 'msg1',
  source: 'diagnosis' as const,
  teaching_decision: 'train' as const,
  target_syndrome_id: 'P001',
  target_dimension: null,
  task_type: 'analyze' as const,
  task_description: '分析冲突层次',
  difficulty: 'hard' as const,
  evaluation_criteria: ['识别表层冲突', '识别深层冲突'],
};

/** 构造一行原始数据（evaluation_criteria 为 JSON 字符串） */
function makeRow(overrides: Partial<TeacherSuggestionRow> = {}): TeacherSuggestionRow {
  return {
    id: 'sug1',
    session_id: 's1',
    message_id: 'msg1',
    source: 'editor',
    teaching_decision: 'guide',
    target_syndrome_id: null,
    target_dimension: 'pacing_control',
    task_type: 'rewrite',
    task_description: '改写这段对话',
    difficulty: 'medium',
    evaluation_criteria: '["节奏紧凑","无冗余对话"]',
    status: 'active',
    created_at: 1700000000,
    resolved_at: null,
    ...overrides,
  };
}

function resetMocks() {
  jest.clearAllMocks();
  mockDb.runAsync.mockReset().mockResolvedValue({ changes: 1 });
  mockDb.getAllAsync.mockReset().mockResolvedValue([]);
  mockDb.getFirstAsync.mockReset().mockResolvedValue(null);
  mockDb.withTransactionAsync.mockReset().mockImplementation(async (fn: () => Promise<void>) => {
    await fn();
  });
  mockDb.execAsync.mockReset().mockResolvedValue(undefined);
}

beforeEach(() => {
  resetMocks();
});

describe('teacher-suggestion-dao', () => {
  describe('insertTeacherSuggestion', () => {
    test('1. insert 成功返回 id', async () => {
      // active 数为 0，不触发 FIFO 淘汰
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 0 });

      const id = await insertTeacherSuggestion(editorParams);

      expect(id).toBe('mock-suggestion-uuid');
      // 仅一次 runAsync（INSERT），无淘汰 UPDATE
      expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
      expect(mockDb.runAsync.mock.calls[0][0]).toContain('INSERT INTO teacher_suggestion');
    });

    test('2. insert 后 getActiveSuggestions 能查到', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 0 });
      await insertTeacherSuggestion(editorParams);

      mockDb.getAllAsync.mockResolvedValueOnce([makeRow({ id: 'mock-suggestion-uuid' })]);

      const active = await getActiveSuggestions('s1');
      expect(active).toHaveLength(1);
      expect(active[0].id).toBe('mock-suggestion-uuid');
    });

    test('3. FIFO 淘汰：第 4 个 insert 时最旧的被 resolved', async () => {
      // active 数已达上限 3 → 触发淘汰
      mockDb.getFirstAsync
        .mockResolvedValueOnce({ count: 3 }) // active count
        .mockResolvedValueOnce({ id: 'oldest-sug' }); // 最旧的 active id

      const id = await insertTeacherSuggestion(editorParams);

      expect(id).toBe('mock-suggestion-uuid');
      // 两次 runAsync：1) UPDATE 淘汰最旧 2) INSERT 新的
      expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
      const updateCall = mockDb.runAsync.mock.calls[0];
      expect(updateCall[0]).toContain("status = 'resolved'");
      expect(updateCall[0]).toContain('UPDATE teacher_suggestion');
      expect(updateCall[1]).toEqual([1700000000, 'oldest-sug']);
      const insertCall = mockDb.runAsync.mock.calls[1];
      expect(insertCall[0]).toContain('INSERT INTO teacher_suggestion');
    });

    test('4. resolveSuggestion 后 status 变 resolved + resolved_at 非空', async () => {
      await resolveSuggestion('sug1');

      expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
      const [sql, params] = mockDb.runAsync.mock.calls[0];
      expect(sql).toContain("status = 'resolved'");
      expect(sql).toContain('resolved_at = ?');
      expect(params[0]).toBe(1700000000); // resolved_at
      expect(params[1]).toBe('sug1'); // id
    });

    test('5. getActiveSuggestions 只返回 active', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([makeRow({ id: 'a1', status: 'active' })]);

      const result = await getActiveSuggestions('s1');

      expect(result).toHaveLength(1);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining("status = 'active'"),
        ['s1'],
      );
    });

    test('6. getAllSuggestions 返回含 resolved', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        makeRow({ id: 'a1', status: 'active' }),
        makeRow({ id: 'r1', status: 'resolved', resolved_at: 1700000010 }),
      ]);

      const result = await getAllSuggestions('s1');

      expect(result).toHaveLength(2);
      expect(result[0].status).toBe('active');
      expect(result[1].status).toBe('resolved');
      // SQL 不带 status 过滤
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.not.stringContaining("status = 'active'"),
        ['s1'],
      );
    });

    test('7. evaluation_criteria JSON 序列化/反序列化正确', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 0 });

      const criteria = ['节奏紧凑', '无冗余对话', '情绪递进'];
      await insertTeacherSuggestion({ ...editorParams, evaluation_criteria: criteria });

      // 序列化：INSERT 参数中 evaluation_criteria 为 JSON 字符串
      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[10] = evaluation_criteria（见 DAO INSERT 参数顺序）
      expect(params[10]).toBe(JSON.stringify(criteria));

      // 反序列化：getActiveSuggestions 返回时 parse 回数组
      mockDb.getAllAsync.mockResolvedValueOnce([
        makeRow({ evaluation_criteria: JSON.stringify(criteria) }),
      ]);
      const active = await getActiveSuggestions('s1');
      expect(active[0].evaluation_criteria).toEqual(criteria);
      expect(Array.isArray(active[0].evaluation_criteria)).toBe(true);
    });

    test('8. target_syndrome_id null（Editor 分支）', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 0 });

      await insertTeacherSuggestion(editorParams);

      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[5] = target_syndrome_id
      expect(params[5]).toBeNull();
      // params[3] = source
      expect(params[3]).toBe('editor');
    });

    test('9. target_dimension null（Diagnosis 分支）', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 0 });

      await insertTeacherSuggestion(diagnosisParams);

      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[6] = target_dimension
      expect(params[6]).toBeNull();
      // params[3] = source
      expect(params[3]).toBe('diagnosis');
      // params[5] = target_syndrome_id（Diagnosis 分支填）
      expect(params[5]).toBe('P001');
    });

    test('10. R3 事务包裹：不触发淘汰时仍调用 withTransactionAsync', async () => {
      // active 数为 0，不触发淘汰，但核心逻辑应在事务内执行
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 0 });

      await insertTeacherSuggestion(editorParams);

      // 事务被调用 1 次
      expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
      // 事务内仍执行 COUNT 查询 + INSERT
      expect(mockDb.getFirstAsync).toHaveBeenCalledTimes(1);
      expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
      expect(mockDb.runAsync.mock.calls[0][0]).toContain('INSERT INTO teacher_suggestion');
    });

    test('11. R3 事务包裹：触发淘汰时 COUNT + UPDATE + INSERT 全在事务内', async () => {
      // active 数达上限 → 触发淘汰
      mockDb.getFirstAsync
        .mockResolvedValueOnce({ count: 3 })   // COUNT 查询
        .mockResolvedValueOnce({ id: 'oldest' }); // 最旧 active id

      await insertTeacherSuggestion(editorParams);

      // 事务被调用 1 次（整个 COUNT + UPDATE + INSERT 原子化）
      expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
      // 事务内执行：2 次 getFirstAsync（COUNT + oldest）+ 2 次 runAsync（UPDATE + INSERT）
      expect(mockDb.getFirstAsync).toHaveBeenCalledTimes(2);
      expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
    });
  });
});

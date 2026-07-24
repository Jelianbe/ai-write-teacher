import {
  insertEditorObservation,
  getRecentObservations,
  getAllObservations,
  getObservationByMessage,
  getObservationById,
  getObservationsByTarget,
  countObservations,
  countTriggeredObservations,
  deleteObservationsBySession,
} from '../editor-observation-dao';
import type { EditorObservationRow } from '../../../types/db';
import type { EditorResult } from '../../../services/editor-validator';

// Mock DB 句柄（参考 teacher-suggestion-dao.test.ts 模式）
const mockDb = {
  runAsync: jest.fn(),
  getAllAsync: jest.fn(),
  getFirstAsync: jest.fn(),
  withTransactionAsync: jest.fn(),
  execAsync: jest.fn(),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  uuid: jest.fn(() => 'mock-observation-uuid'),
  nowSec: jest.fn(() => 1700000000),
  stringifyJson: (v: unknown) => JSON.stringify(v ?? null),
}));

// Mock getPrimaryReference（target_ref 缺省解析依赖）
jest.mock('../reference-dao', () => ({
  getPrimaryReference: jest.fn(),
}));

import { getPrimaryReference } from '../reference-dao';
const mockedGetPrimaryReference = getPrimaryReference as jest.Mock;

/** 构造一个最小合法的 EditorResult（含 1 个 pronounced + 1 个 against 维度） */
function makeEditorResult(opts?: {
  visibility?: 'subtle' | 'moderate' | 'pronounced';
  alignment?: 'aligned' | 'against' | 'unclear';
}): EditorResult {
  return {
    possible_intent: '测试意图',
    intent_confidence: 'moderate',
    observations: [
      {
        dimension: 'character_agency',
        dimension_name: '角色主动性',
        phenomenon: '主角主动选择场景较少',
        evidence: ['片段1', '片段2'],
        reader_impact: '读者可能感到角色被动',
        observation_visibility: opts?.visibility ?? 'pronounced',
        intent_alignment: opts?.alignment ?? 'against',
      },
      {
        dimension: 'character_depth',
        dimension_name: '角色深度',
        phenomenon: '心理描写较少',
        evidence: ['片段3'],
        reader_impact: '角色立体感不足',
        observation_visibility: 'subtle',
        intent_alignment: 'aligned',
      },
      {
        dimension: 'pacing_control',
        dimension_name: '节奏控制',
        phenomenon: '节奏较平稳',
        evidence: ['片段4'],
        reader_impact: '阅读体验流畅',
        observation_visibility: 'subtle',
        intent_alignment: 'aligned',
      },
    ],
    overall_impression: '整体印象',
    strengths: ['优点1', '优点2'],
  };
}

/** 基础插入参数 */
const baseParams = {
  session_id: 's1',
  message_id: 'msg1',
  editorResult: makeEditorResult(),
  teacher_triggered: true,
  pronounced_count: 1,
  against_count: 1,
};

/** 构造一行原始数据（observations/strengths 为 JSON 字符串） */
function makeRow(overrides: Partial<EditorObservationRow> = {}): EditorObservationRow {
  const editorResult = makeEditorResult();
  return {
    id: 'obs1',
    session_id: 's1',
    message_id: 'msg1',
    possible_intent: editorResult.possible_intent,
    intent_confidence: editorResult.intent_confidence,
    observations: JSON.stringify(editorResult.observations),
    overall_impression: editorResult.overall_impression,
    strengths: JSON.stringify(editorResult.strengths),
    teacher_triggered: 1,
    pronounced_count: 1,
    against_count: 1,
    target_ref_type: 'chapter',
    target_ref_id: 'ch-1',
    timestamp: 1700000000,
    created_at: 1700000000,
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
  mockedGetPrimaryReference.mockReset().mockResolvedValue(null);
}

beforeEach(() => {
  resetMocks();
});

describe('editor-observation-dao', () => {
  describe('insertEditorObservation', () => {
    test('1. insert 成功返回 id', async () => {
      const id = await insertEditorObservation(baseParams);

      expect(id).toBe('mock-observation-uuid');
      expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
      expect(mockDb.runAsync.mock.calls[0][0]).toContain('INSERT OR REPLACE INTO editor_observation');
    });

    test('2. insert 后 getObservationByMessage 能查到', async () => {
      await insertEditorObservation(baseParams);

      mockDb.getFirstAsync.mockResolvedValueOnce(makeRow({ id: 'mock-observation-uuid' }));

      const obs = await getObservationByMessage('msg1');
      expect(obs).not.toBeNull();
      expect(obs!.id).toBe('mock-observation-uuid');
    });

    test('3. INSERT OR REPLACE 覆盖同 (session_id, message_id)', async () => {
      // 同一 (session_id, message_id) 第二次 insert 应使用 INSERT OR REPLACE
      await insertEditorObservation(baseParams);
      await insertEditorObservation({ ...baseParams, teacher_triggered: false });

      expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
      // 两次都应是 INSERT OR REPLACE
      expect(mockDb.runAsync.mock.calls[0][0]).toContain('INSERT OR REPLACE');
      expect(mockDb.runAsync.mock.calls[1][0]).toContain('INSERT OR REPLACE');
    });

    test('4. observations JSON 序列化/反序列化（含 evidence 数组）', async () => {
      const editorResult = makeEditorResult();
      await insertEditorObservation({ ...baseParams, editorResult });

      // 序列化：INSERT 参数中 observations 为 JSON 字符串
      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[5] = observations（见 DAO INSERT 参数顺序）
      const serialized = JSON.parse(params[5] as string);
      expect(serialized).toHaveLength(3);
      expect(serialized[0].evidence).toEqual(['片段1', '片段2']);

      // 反序列化：getObservationByMessage 返回时 parse 回对象
      mockDb.getFirstAsync.mockResolvedValueOnce(
        makeRow({ observations: JSON.stringify(editorResult.observations) }),
      );
      const obs = await getObservationByMessage('msg1');
      expect(obs!.observations).toHaveLength(3);
      expect(obs!.observations[0].evidence).toEqual(['片段1', '片段2']);
      expect(Array.isArray(obs!.observations)).toBe(true);
    });

    test('5. strengths JSON 序列化/反序列化', async () => {
      const strengths = ['优点1', '优点2', '优点3'];
      const editorResult = makeEditorResult();
      editorResult.strengths = strengths;
      await insertEditorObservation({ ...baseParams, editorResult });

      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[7] = strengths
      expect(params[7]).toBe(JSON.stringify(strengths));

      mockDb.getFirstAsync.mockResolvedValueOnce(
        makeRow({ strengths: JSON.stringify(strengths) }),
      );
      const obs = await getObservationByMessage('msg1');
      expect(obs!.strengths).toEqual(strengths);
      expect(Array.isArray(obs!.strengths)).toBe(true);
    });

    test('6. teacher_triggered=true 时存为 1', async () => {
      await insertEditorObservation({ ...baseParams, teacher_triggered: true });

      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[8] = teacher_triggered
      expect(params[8]).toBe(1);
    });

    test('7. teacher_triggered=false 时存为 0', async () => {
      await insertEditorObservation({ ...baseParams, teacher_triggered: false });

      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      expect(params[8]).toBe(0);
    });

    test('8. pronounced_count / against_count 正确存取', async () => {
      await insertEditorObservation({
        ...baseParams,
        pronounced_count: 3,
        against_count: 2,
      });

      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[9] = pronounced_count, params[10] = against_count
      expect(params[9]).toBe(3);
      expect(params[10]).toBe(2);

      // 反查
      mockDb.getFirstAsync.mockResolvedValueOnce(
        makeRow({ pronounced_count: 3, against_count: 2 }),
      );
      const obs = await getObservationByMessage('msg1');
      expect(obs!.pronounced_count).toBe(3);
      expect(obs!.against_count).toBe(2);
    });

    test('9. teacher_triggered 反查为 boolean', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(makeRow({ teacher_triggered: 1 }));
      const obsTrue = await getObservationByMessage('msg1');
      expect(obsTrue!.teacher_triggered).toBe(true);
      expect(typeof obsTrue!.teacher_triggered).toBe('boolean');

      mockDb.getFirstAsync.mockResolvedValueOnce(makeRow({ teacher_triggered: 0 }));
      const obsFalse = await getObservationByMessage('msg1');
      expect(obsFalse!.teacher_triggered).toBe(false);
      expect(typeof obsFalse!.teacher_triggered).toBe('boolean');
    });

    test('10. target_ref 缺省时从 getPrimaryReference 解析', async () => {
      mockedGetPrimaryReference.mockResolvedValueOnce({
        ref_type: 'chapter',
        ref_id: 'ch-from-primary',
      });

      await insertEditorObservation(baseParams);

      expect(mockedGetPrimaryReference).toHaveBeenCalledWith('s1');
      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      // params[11] = target_ref_type, params[12] = target_ref_id
      expect(params[11]).toBe('chapter');
      expect(params[12]).toBe('ch-from-primary');
    });

    test('11. target_ref 显式传入时不调 getPrimaryReference', async () => {
      await insertEditorObservation({
        ...baseParams,
        target_ref_type: 'manuscript',
        target_ref_id: 'm-explicit',
      });

      expect(mockedGetPrimaryReference).not.toHaveBeenCalled();
      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      expect(params[11]).toBe('manuscript');
      expect(params[12]).toBe('m-explicit');
    });

    test('12. target_ref 只传 type 不传 id 时仍从主引用解析 id', async () => {
      mockedGetPrimaryReference.mockResolvedValueOnce({
        ref_type: 'manuscript',
        ref_id: 'm-from-primary',
      });

      await insertEditorObservation({
        ...baseParams,
        target_ref_type: 'manuscript',
        target_ref_id: null,
      });

      expect(mockedGetPrimaryReference).toHaveBeenCalledWith('s1');
      const insertCall = mockDb.runAsync.mock.calls[0];
      const params = insertCall[1] as unknown[];
      expect(params[11]).toBe('manuscript');
      expect(params[12]).toBe('m-from-primary');
    });
  });

  describe('getRecentObservations', () => {
    test('11. 按 timestamp DESC 排序 + limit 生效', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        makeRow({ id: 'obs2', timestamp: 1700000010 }),
        makeRow({ id: 'obs1', timestamp: 1700000000 }),
      ]);

      const result = await getRecentObservations('s1', 20);

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('obs2');
      expect(result[1].id).toBe('obs1');
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY timestamp DESC LIMIT ?'),
        ['s1', 20],
      );
    });
  });

  describe('getAllObservations', () => {
    test('12. 按 timestamp ASC 排序', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        makeRow({ id: 'obs1', timestamp: 1700000000 }),
        makeRow({ id: 'obs2', timestamp: 1700000010 }),
      ]);

      const result = await getAllObservations('s1');

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('obs1');
      expect(result[1].id).toBe('obs2');
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY timestamp ASC'),
        ['s1'],
      );
    });
  });

  describe('getObservationsByTarget', () => {
    test('13. 按 target_ref 过滤', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        makeRow({ id: 'obs1', target_ref_type: 'chapter', target_ref_id: 'ch-1' }),
      ]);

      const result = await getObservationsByTarget('chapter', 'ch-1', 50);

      expect(result).toHaveLength(1);
      expect(result[0].target_ref_type).toBe('chapter');
      expect(result[0].target_ref_id).toBe('ch-1');
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('target_ref_type = ? AND target_ref_id = ?'),
        ['chapter', 'ch-1', 50],
      );
    });
  });

  describe('countObservations', () => {
    test('14. 返回正确总数', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 5 });

      const count = await countObservations('s1');

      expect(count).toBe(5);
      expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
        expect.stringContaining('SELECT COUNT(*) as count FROM editor_observation WHERE session_id = ?'),
        ['s1'],
      );
    });

    test('count 为 0 时返回 0（row 为 null 降级）', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const count = await countObservations('s1');

      expect(count).toBe(0);
    });
  });

  describe('countTriggeredObservations', () => {
    test('15. 只统计 teacher_triggered=1', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ count: 3 });

      const count = await countTriggeredObservations('s1');

      expect(count).toBe(3);
      expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
        expect.stringContaining('teacher_triggered = 1'),
        ['s1'],
      );
    });
  });

  describe('deleteObservationsBySession', () => {
    test('16. 删除后 count 为 0', async () => {
      await deleteObservationsBySession('s1');

      expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
      expect(mockDb.runAsync.mock.calls[0][0]).toContain('DELETE FROM editor_observation WHERE session_id = ?');
      expect(mockDb.runAsync.mock.calls[0][1]).toEqual(['s1']);
    });
  });

  describe('rowToObservation 降级', () => {
    test('17. observations 空字符串 → 空数组', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(makeRow({ observations: '' }));

      const obs = await getObservationByMessage('msg1');

      expect(obs!.observations).toEqual([]);
      expect(Array.isArray(obs!.observations)).toBe(true);
    });

    test('strengths 空字符串 → 空数组', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(makeRow({ strengths: '' }));

      const obs = await getObservationByMessage('msg1');

      expect(obs!.strengths).toEqual([]);
      expect(Array.isArray(obs!.strengths)).toBe(true);
    });
  });

  describe('getObservationById', () => {
    test('按 id 查询单条', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(makeRow({ id: 'obs-by-id' }));

      const obs = await getObservationById('obs-by-id');

      expect(obs).not.toBeNull();
      expect(obs!.id).toBe('obs-by-id');
      expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
        expect.stringContaining('WHERE id = ?'),
        ['obs-by-id'],
      );
    });

    test('未查到时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const obs = await getObservationById('not-exist');

      expect(obs).toBeNull();
    });
  });
});

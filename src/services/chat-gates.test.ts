/**
 * chat-gates 单元测试
 *
 * 覆盖三个导出函数：
 * - shouldTriggerTeacherForEditor：Editor observation 触发条件
 * - shouldTriggerTeacherForDiagnosis：Diagnosis syndromes 触发条件
 * - persistTeacherSuggestion：Teacher suggestion 持久化（含降级）
 *
 * 设计依据：R4+R5+R6 抽取的设计文档 + TEACHER_GATE.ENABLED=true 启用后的回归保障。
 */

import { insertTeacherSuggestion } from '../db/dao/teacher-suggestion-dao';
import { TEACHER_GATE } from '@/config/shared-constants';
import type { EditorResult } from './editor-validator';
import type { TeacherResult } from './teacher-validator';
import type { Severity } from '../types/db';

import {
  shouldTriggerTeacherForEditor,
  shouldTriggerTeacherForDiagnosis,
  persistTeacherSuggestion,
  SYNDROME_ID_COMPAT,
  normalizeSyndromeId,
} from './chat-gates';

jest.mock('../db/dao/teacher-suggestion-dao', () => ({
  insertTeacherSuggestion: jest.fn(() => Promise.resolve('suggestion-id')),
}));

// ─── 测试辅助 ─────────────────────────────────────────────────

function makeEditorResult(
  observations: Array<{
    observation_visibility?: 'pronounced' | 'subtle';
    intent_alignment?: 'aligned' | 'against' | 'neutral';
  }>,
): EditorResult {
  return {
    verdict: 'pass',
    observations: observations.map((o, i) => ({
      dimension: 'character_agency' as const,
      observation_visibility: o.observation_visibility ?? 'subtle',
      intent_alignment: o.intent_alignment ?? 'aligned',
      description: `obs-${i}`,
    })),
  } as unknown as EditorResult;
}

function makeDiagnosis(
  syndromes: Array<{ severity: Severity }>,
): { syndromes: Array<{ severity: Severity }> } {
  return { syndromes };
}

function makeTeacherResult(
  overrides: Partial<TeacherResult> = {},
): TeacherResult {
  return {
    teaching_decision: 'guide',
    teaching_reason: 'reason',
    natural_language: 'feedback',
    training_task: {
      target_syndrome_id: 'P001',
      target_dimension: 'character_agency',
      task_type: 'rewrite',
      task_description: 'desc',
      difficulty: 'easy',
      evaluation_criteria: ['criteria'],
    },
    ...overrides,
  } as TeacherResult;
}

// ─── shouldTriggerTeacherForEditor ───────────────────────────

describe('shouldTriggerTeacherForEditor', () => {
  const originalEnabled = TEACHER_GATE.ENABLED;
  afterEach(() => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = originalEnabled;
  });

  it('ENABLED=false 时返回 false（无论 observation 内容）', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = false;
    const result = makeEditorResult([
      { observation_visibility: 'pronounced' },
      { observation_visibility: 'pronounced' },
    ]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(false);
  });

  it('ENABLED=true 且 pronounced >= 阈值(1) 时返回 true', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeEditorResult([
      { observation_visibility: 'pronounced' },
      { observation_visibility: 'subtle' },
    ]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(true);
  });

  it('ENABLED=true 且 against >= 阈值(2) 时返回 true', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeEditorResult([
      { intent_alignment: 'against' },
      { intent_alignment: 'against' },
      { intent_alignment: 'aligned' },
    ]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(true);
  });

  it('ENABLED=true 且无 pronounced 也无 against 时返回 false', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeEditorResult([
      { observation_visibility: 'subtle', intent_alignment: 'aligned' },
      { observation_visibility: 'subtle', intent_alignment: 'neutral' },
    ]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(false);
  });

  it('ENABLED=true 且只有 1 个 against（< 阈值 2）时返回 false', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeEditorResult([
      { intent_alignment: 'against' },
      { intent_alignment: 'aligned' },
    ]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(false);
  });

  it('ENABLED=true 且 observations 为空数组时返回 false', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeEditorResult([]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(false);
  });

  it('ENABLED=true 且 pronounced=1 + against=0 时返回 true（pronounced 优先）', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeEditorResult([
      { observation_visibility: 'pronounced', intent_alignment: 'aligned' },
    ]);
    expect(shouldTriggerTeacherForEditor(result)).toBe(true);
  });
});

// ─── shouldTriggerTeacherForDiagnosis ─────────────────────────

describe('shouldTriggerTeacherForDiagnosis', () => {
  const originalEnabled = TEACHER_GATE.ENABLED;
  afterEach(() => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = originalEnabled;
  });

  it('ENABLED=false 时返回 false', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = false;
    const result = makeDiagnosis([{ severity: 'L2' }, { severity: 'L3' }]);
    expect(shouldTriggerTeacherForDiagnosis(result)).toBe(false);
  });

  it('ENABLED=true 且含 L2 症候时返回 true', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeDiagnosis([
      { severity: 'L1' },
      { severity: 'L2' },
    ]);
    expect(shouldTriggerTeacherForDiagnosis(result)).toBe(true);
  });

  it('ENABLED=true 且含 L3 症候时返回 true', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeDiagnosis([{ severity: 'L3' }]);
    expect(shouldTriggerTeacherForDiagnosis(result)).toBe(true);
  });

  it('ENABLED=true 且仅含 L1 症候但数量 >= 阈值(3) 时返回 true', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeDiagnosis([
      { severity: 'L1' },
      { severity: 'L1' },
      { severity: 'L1' },
    ]);
    expect(shouldTriggerTeacherForDiagnosis(result)).toBe(true);
  });

  it('ENABLED=true 且仅含 L1 症候且数量 < 阈值(3) 时返回 false', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeDiagnosis([{ severity: 'L1' }, { severity: 'L1' }]);
    expect(shouldTriggerTeacherForDiagnosis(result)).toBe(false);
  });

  it('ENABLED=true 且 syndromes 为空数组时返回 false（前置失败保护）', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    expect(shouldTriggerTeacherForDiagnosis(makeDiagnosis([]))).toBe(false);
  });

  it('ENABLED=true 且含 L2 + 数量超阈值时也返回 true（不重复触发）', () => {
    (TEACHER_GATE as { ENABLED: boolean }).ENABLED = true;
    const result = makeDiagnosis([
      { severity: 'L1' },
      { severity: 'L1' },
      { severity: 'L1' },
      { severity: 'L2' },
    ]);
    expect(shouldTriggerTeacherForDiagnosis(result)).toBe(true);
  });
});

// ─── persistTeacherSuggestion ─────────────────────────────────

describe('persistTeacherSuggestion', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('teaching_decision=guide 且有 training_task 时写入 DB', async () => {
    const result = makeTeacherResult({ teaching_decision: 'guide' });
    const id = await persistTeacherSuggestion(
      result,
      'session-1',
      'msg-1',
      'editor',
    );
    expect(id).toBe('suggestion-id');
    expect(insertTeacherSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        session_id: 'session-1',
        message_id: 'msg-1',
        source: 'editor',
        teaching_decision: 'guide',
        task_type: 'rewrite',
      }),
    );
  });

  it('teaching_decision=train 且有 training_task 时写入 DB', async () => {
    const result = makeTeacherResult({ teaching_decision: 'train' });
    const id = await persistTeacherSuggestion(
      result,
      'session-1',
      'msg-1',
      'diagnosis',
    );
    expect(id).toBe('suggestion-id');
    expect(insertTeacherSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'diagnosis',
        teaching_decision: 'train',
      }),
    );
  });

  it('teaching_decision=encourage 时不写入（返回 null）', async () => {
    const result = makeTeacherResult({
      teaching_decision: 'encourage',
      training_task: undefined,
    });
    const id = await persistTeacherSuggestion(
      result,
      'session-1',
      'msg-1',
      'editor',
    );
    expect(id).toBe(null);
    expect(insertTeacherSuggestion).not.toHaveBeenCalled();
  });

  it('teaching_decision=defer 时不写入（返回 null）', async () => {
    const result = makeTeacherResult({
      teaching_decision: 'defer',
      training_task: undefined,
    });
    const id = await persistTeacherSuggestion(
      result,
      'session-1',
      'msg-1',
      'editor',
    );
    expect(id).toBe(null);
    expect(insertTeacherSuggestion).not.toHaveBeenCalled();
  });

  it('guide 档但 training_task=undefined 时不写入（返回 null）', async () => {
    const result = makeTeacherResult({
      teaching_decision: 'guide',
      training_task: undefined,
    });
    const id = await persistTeacherSuggestion(
      result,
      'session-1',
      'msg-1',
      'editor',
    );
    expect(id).toBe(null);
    expect(insertTeacherSuggestion).not.toHaveBeenCalled();
  });

  it('DB 写入抛错时返回 null（降级保护）', async () => {
    (insertTeacherSuggestion as jest.Mock).mockRejectedValueOnce(
      new Error('DB locked'),
    );
    const result = makeTeacherResult({ teaching_decision: 'guide' });
    const id = await persistTeacherSuggestion(
      result,
      'session-1',
      'msg-1',
      'editor',
    );
    expect(id).toBe(null);
  });

  it('正确透传 training_task 字段到 DB（含 null 字段）', async () => {
    const result = makeTeacherResult({
      teaching_decision: 'guide',
      training_task: {
        target_syndrome_id: null,
        target_dimension: 'pacing_control',
        task_type: 'analyze',
        task_description: 'desc',
        difficulty: 'medium',
        evaluation_criteria: ['criteria'],
      },
    });
    await persistTeacherSuggestion(result, 's', 'm', 'diagnosis');
    expect(insertTeacherSuggestion).toHaveBeenCalledWith(
      expect.objectContaining({
        target_syndrome_id: null,
        target_dimension: 'pacing_control',
        task_type: 'analyze',
        difficulty: 'medium',
      }),
    );
  });
});

// ─── A1 编号重排兼容性测试 ─────────────────────────────────

describe('SYNDROME_ID_COMPAT 编号兼容映射（A1 编号重排）', () => {
  it('旧编号 P003 → 新编号 P001', () => {
    expect(SYNDROME_ID_COMPAT['P003']).toBe('P001');
  });

  it('旧编号 P021 → 新编号 P019', () => {
    expect(SYNDROME_ID_COMPAT['P021']).toBe('P019');
  });

  it('覆盖全部 19 个旧编号（P003-P021）', () => {
    expect(Object.keys(SYNDROME_ID_COMPAT)).toHaveLength(19);
    for (let i = 3; i <= 21; i++) {
      const oldId = `P${String(i).padStart(3, '0')}`;
      expect(SYNDROME_ID_COMPAT[oldId]).toBeDefined();
    }
  });
});

describe('normalizeSyndromeId 标准化函数', () => {
  it('旧编号 P003 → 标准化为新编号 P001', () => {
    expect(normalizeSyndromeId('P003')).toBe('P001');
  });

  it('新编号 P001 → 原样返回', () => {
    expect(normalizeSyndromeId('P001')).toBe('P001');
  });

  it('未知编号 → 原样返回（不阻断流程）', () => {
    expect(normalizeSyndromeId('P999')).toBe('P999');
    expect(normalizeSyndromeId('UNKNOWN')).toBe('UNKNOWN');
  });

  it('映射规则一致性：新 = 旧 - 2（P003→P001 ... P021→P019）', () => {
    for (let i = 3; i <= 21; i++) {
      const oldId = `P${String(i).padStart(3, '0')}`;
      const expectedNewId = `P${String(i - 2).padStart(3, '0')}`;
      expect(normalizeSyndromeId(oldId)).toBe(expectedNewId);
    }
  });
});

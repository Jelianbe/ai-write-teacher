/**
 * editor-validator.ts 测试
 * 覆盖：validateEditorSchema / detectVerdictWords / checkHardLimits / validateEditorOutput / formatEditorErrors
 */

import {
  validateEditorSchema,
  detectVerdictWords,
  checkHardLimits,
  validateEditorOutput,
  formatEditorErrors,
} from './editor-validator';
import type { EditorResult } from './editor-validator';

const makeValidEditorResult = (): EditorResult => ({
  possible_intent: '表现都市情感的细腻波动',
  intent_confidence: 'moderate',
  observations: [
    {
      dimension: 'character_agency',
      dimension_name: '角色主动性',
      phenomenon: '主角行为变化主要由外部事件推动，主动选择场景较少',
      evidence: ['林晓扶起醉酒的赵磊'],
      reader_impact: '读者可能较难形成对角色目标的持续期待',
      observation_visibility: 'moderate',
      intent_alignment: 'unclear',
    },
    {
      dimension: 'pacing_control',
      dimension_name: '节奏控制',
      phenomenon: '前半部分事件推进速度较慢，信息变化集中在后段',
      evidence: ['两人沉默地走完一条街'],
      reader_impact: '读者可能在前半段感到节奏略缓',
      observation_visibility: 'subtle',
      intent_alignment: 'aligned',
    },
    {
      dimension: 'theme_expression',
      dimension_name: '主题表达',
      phenomenon: '主题通过人物对话自然呈现，未直接点明',
      evidence: ['"我们都变了。"'],
      reader_impact: '读者在对话中自行体会主题',
      observation_visibility: 'subtle',
      intent_alignment: 'aligned',
    },
  ],
  overall_impression: '都市情感文本，整体氛围克制内敛',
  strengths: ['对话留白较多，给读者想象空间', '场景描写有画面感'],
});

// ============================================================
// validateEditorSchema
// ============================================================
describe('validateEditorSchema', () => {
  it('returns valid=true for a well-formed editor object', () => {
    const result = validateEditorSchema(makeValidEditorResult());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data).toBeDefined();
    expect(result.data!.observations).toHaveLength(3);
  });

  it('returns valid=false when observations has fewer than 3 items', () => {
    const obj = makeValidEditorResult();
    obj.observations = obj.observations.slice(0, 2);
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.field.includes('observations'))).toBe(true);
  });

  it('returns valid=false when possible_intent is empty', () => {
    const obj = makeValidEditorResult();
    obj.possible_intent = '';
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when strengths is empty', () => {
    const obj = makeValidEditorResult();
    obj.strengths = [];
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when dimension is invalid', () => {
    const obj = makeValidEditorResult();
    (obj.observations[0] as any).dimension = 'invalid_dimension';
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when observation_visibility is invalid', () => {
    const obj = makeValidEditorResult();
    (obj.observations[0] as any).observation_visibility = 'L2';
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when intent_alignment is invalid', () => {
    const obj = makeValidEditorResult();
    (obj.observations[0] as any).intent_alignment = 'maybe';
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when evidence array is empty', () => {
    const obj = makeValidEditorResult();
    obj.observations[0].evidence = [];
    const result = validateEditorSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when input is not an object', () => {
    expect(validateEditorSchema(null).valid).toBe(false);
    expect(validateEditorSchema('string').valid).toBe(false);
    expect(validateEditorSchema(undefined).valid).toBe(false);
  });
});

// ============================================================
// detectVerdictWords
// ============================================================
describe('detectVerdictWords', () => {
  it('returns empty array for clean phenomenon text', () => {
    const text = '主角行为变化主要由外部事件推动，主动选择场景较少';
    expect(detectVerdictWords(text)).toEqual([]);
  });

  it('detects "应该" verdict word', () => {
    expect(detectVerdictWords('角色应该有更多成长')).toEqual(['应该']);
  });

  it('detects "必须" verdict word', () => {
    expect(detectVerdictWords('必须重写这段')).toEqual(['必须', '重写']);
  });

  it('detects "拖沓" verdict word', () => {
    expect(detectVerdictWords('节奏拖沓')).toEqual(['拖沓']);
  });

  it('detects "需要修改" verdict word', () => {
    expect(detectVerdictWords('这段需要修改')).toEqual(['需要修改']);
  });

  it('does NOT detect "不足" (context word, not in dangerous list)', () => {
    // 上级 AI 反馈：不足是合法描述词，不应误杀
    expect(detectVerdictWords('冲突升级不足的部分集中在第三幕')).toEqual([]);
  });

  it('detects multiple verdict words', () => {
    const hits = detectVerdictWords('应该重写，节奏糟糕');
    expect(hits).toContain('应该');
    expect(hits).toContain('重写');
    expect(hits).toContain('糟糕');
  });
});

// ============================================================
// checkHardLimits
// ============================================================
describe('checkHardLimits', () => {
  it('passes when no verdict words in any observation', () => {
    const result = checkHardLimits(makeValidEditorResult());
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('fails when phenomenon contains verdict word', () => {
    const obj = makeValidEditorResult();
    obj.observations[0].phenomenon = '角色应该有更多主动选择';
    const result = checkHardLimits(obj);
    expect(result.passed).toBe(false);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].dimension).toBe('character_agency');
    expect(result.violations[0].field).toBe('phenomenon');
    expect(result.violations[0].verdictWords).toContain('应该');
  });

  it('fails when reader_impact contains verdict word', () => {
    const obj = makeValidEditorResult();
    obj.observations[1].reader_impact = '读者会觉得节奏拖沓';
    const result = checkHardLimits(obj);
    expect(result.passed).toBe(false);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].field).toBe('reader_impact');
    expect(result.violations[0].verdictWords).toContain('拖沓');
  });

  it('reports multiple violations across observations', () => {
    const obj = makeValidEditorResult();
    obj.observations[0].phenomenon = '应该增加冲突';
    obj.observations[1].reader_impact = '读者会觉得糟糕';
    const result = checkHardLimits(obj);
    expect(result.passed).toBe(false);
    expect(result.violations).toHaveLength(2);
  });

  it('passes for legitimate "不足" usage (not in dangerous list)', () => {
    const obj = makeValidEditorResult();
    obj.observations[0].phenomenon = '冲突升级不足的部分集中在第三幕';
    const result = checkHardLimits(obj);
    expect(result.passed).toBe(true);
  });
});

// ============================================================
// validateEditorOutput (full validation)
// ============================================================
describe('validateEditorOutput', () => {
  it('passes for valid editor result without verdict words', () => {
    const result = validateEditorOutput(makeValidEditorResult());
    expect(result.passed).toBe(true);
    expect(result.data).not.toBeNull();
    expect(result.hardLimit.passed).toBe(true);
  });

  it('fails at schema level when observations < 3', () => {
    const obj = makeValidEditorResult();
    obj.observations = obj.observations.slice(0, 2);
    const result = validateEditorOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(false);
    expect(result.data).toBeNull();
  });

  it('fails at hard limit level when verdict words present', () => {
    const obj = makeValidEditorResult();
    obj.observations[0].phenomenon = '角色应该有更多成长';
    const result = validateEditorOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(true);
    expect(result.hardLimit.passed).toBe(false);
    expect(result.data).toBeNull();
  });
});

// ============================================================
// formatEditorErrors
// ============================================================
describe('formatEditorErrors', () => {
  it('returns empty string when all validations pass', () => {
    const result = validateEditorOutput(makeValidEditorResult());
    expect(formatEditorErrors(result)).toBe('');
  });

  it('includes schema errors in formatted output', () => {
    const obj = makeValidEditorResult();
    obj.observations = [];
    const result = validateEditorOutput(obj);
    const formatted = formatEditorErrors(result);
    expect(formatted).toContain('[Schema 校验]');
    expect(formatted).toContain('observations');
  });

  it('includes hard limit violations in formatted output', () => {
    const obj = makeValidEditorResult();
    obj.observations[0].phenomenon = '应该重写这段';
    const result = validateEditorOutput(obj);
    const formatted = formatEditorErrors(result);
    expect(formatted).toContain('[硬限制]');
    expect(formatted).toContain('应该');
    expect(formatted).toContain('重写');
  });
});

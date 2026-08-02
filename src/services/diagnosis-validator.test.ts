/**
 * diagnosis-validator.ts 测试
 * 覆盖：validateDiagnosisSchema / validateNaturalLanguage / validateDiagnosisOutput / formatValidationErrors
 */

import {
  validateDiagnosisSchema,
  validateNaturalLanguage,
  validateDiagnosisOutput,
  formatValidationErrors,
} from './diagnosis-validator';

const makeValidDiagnosisObj = () => ({
  syndromes: [
    {
      syndrome_id: 'P001',
      name: '开篇平淡',
      severity: 'L2',
      evidence: ['缺少钩子'],
      explanation: '开头需要更多冲突',
      reader_impact: '读者感到无聊',
    },
  ],
  suggested_actions: ['增加冲突', '缩短描写'],
  confidence: 0.8,
  root_cause_analysis: '新手常见问题',
  next_focus: '悬念构建',
  feedback_summary: '总体可圈可点',
  suggested_phase: 'P0_ENGAGE',
  teaching_mode: 'socratic',
});

// ============================================================
// validateDiagnosisSchema
// ============================================================
describe('validateDiagnosisSchema', () => {
  it('returns valid=true for a well-formed diagnosis object', () => {
    const result = validateDiagnosisSchema(makeValidDiagnosisObj());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data).toBeDefined();
    expect(result.data!.syndromes).toHaveLength(1);
  });

  it('returns valid=false when syndromes is empty array', () => {
    const obj = { ...makeValidDiagnosisObj(), syndromes: [] };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field.includes('syndromes'))).toBe(true);
  });

  it('returns valid=false when syndromes is missing', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { syndromes: _syndromes, ...rest } = makeValidDiagnosisObj();
    const result = validateDiagnosisSchema(rest);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when syndrome_id is empty', () => {
    const obj = makeValidDiagnosisObj();
    obj.syndromes[0].syndrome_id = '';
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when severity is invalid', () => {
    const obj = makeValidDiagnosisObj();
    (obj.syndromes[0] as any).severity = 'L4';
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when confidence < 0', () => {
    const obj = { ...makeValidDiagnosisObj(), confidence: -0.1 };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when confidence > 1', () => {
    const obj = { ...makeValidDiagnosisObj(), confidence: 1.1 };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('accepts null/undefined for optional string fields', () => {
    const obj = makeValidDiagnosisObj();
    (obj as any).root_cause_analysis = null;
    (obj as any).next_focus = null;
    (obj as any).feedback_summary = null;
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('accepts undefined suggested_phase and teaching_mode', () => {
    const obj = makeValidDiagnosisObj();
    delete (obj as any).suggested_phase;
    delete (obj as any).teaching_mode;
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
  });

  // DESIGN-002 B1: suggested_beginner_level 校验
  it('accepts valid suggested_beginner_level', () => {
    const obj = { ...makeValidDiagnosisObj(), suggested_beginner_level: 'N0_ENGAGE' };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
    expect(result.data!.suggested_beginner_level).toBe('N0_ENGAGE');
  });

  it('rejects invalid suggested_beginner_level', () => {
    const obj = { ...makeValidDiagnosisObj(), suggested_beginner_level: 'N5_INVALID' };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.field.includes('suggested_beginner_level'))).toBe(true);
  });

  it('accepts undefined suggested_beginner_level', () => {
    const obj = makeValidDiagnosisObj();
    delete (obj as any).suggested_beginner_level;
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
    expect(result.data!.suggested_beginner_level).toBeUndefined();
  });

  it('rejects non-object input', () => {
    expect(validateDiagnosisSchema(null).valid).toBe(false);
    expect(validateDiagnosisSchema('string').valid).toBe(false);
    expect(validateDiagnosisSchema(123).valid).toBe(false);
  });
});

// ============================================================
// validateNaturalLanguage
// ============================================================
describe('validateNaturalLanguage', () => {
  // V-03: syndrome/action code leak detection
  it('detects and replaces syndrome codes (P0xx)', () => {
    const result = validateNaturalLanguage('此处发现 P001 问题，需要修改');
    expect(result.valid).toBe(false);
    expect(result.fixes).toHaveLength(1);
    expect(result.fixes[0].type).toBe('V-03');
    expect(result.cleaned).not.toContain('P001');
    expect(result.cleaned).toContain('【症候】');
  });

  it('detects and replaces action codes (A0xx)', () => {
    // ACTION_CODE_RE = /A0[0-9]{2}/ → needs A0 + 2 digits
    const result = validateNaturalLanguage('建议执行 A012 修复');
    expect(result.valid).toBe(false);
    expect(result.fixes[0].type).toBe('V-03');
    expect(result.cleaned).not.toContain('A012');
    expect(result.cleaned).toContain('【动作】');
  });

  it('valid is true when no code leaks', () => {
    const result = validateNaturalLanguage('写得不错，这里注意一下节奏。');
    expect(result.valid).toBe(true);
    expect(result.fixes.filter((f) => f.type === 'V-03')).toHaveLength(0);
  });

  // V-01: rewrite detection (>80 chars without quotes)
  it('detects long paragraphs without quotation marks as potential rewrite', () => {
    const longPara = 'A'.repeat(100);
    const result = validateNaturalLanguage(longPara);
    expect(result.fixes.some((f) => f.type === 'V-01')).toBe(true);
  });

  it('does not flag long paragraphs that contain double quotes', () => {
    const longWithQuote = 'A'.repeat(100) + ' " ' + 'B'.repeat(20);
    const result = validateNaturalLanguage(longWithQuote);
    expect(result.fixes.some((f) => f.type === 'V-01')).toBe(false);
  });

  it('does not flag long paragraphs that contain Chinese quotes 「」', () => {
    const longCN = 'A'.repeat(40) + '「' + 'A'.repeat(40) + '」';
    const result = validateNaturalLanguage(longCN);
    expect(result.fixes.some((f) => f.type === 'V-01')).toBe(false);
  });

  it('does not flag short paragraphs', () => {
    const short = '这是一个很短的段落。';
    const result = validateNaturalLanguage(short);
    expect(result.fixes.some((f) => f.type === 'V-01')).toBe(false);
  });

  // V-04: sensei mode bans sugary words
  it('flags sugary words when attitude is sensei', () => {
    const result = validateNaturalLanguage('加油！你已经写得很好了！', 'sensei');
    const v04Fixes = result.fixes.filter((f) => f.type === 'V-04');
    expect(v04Fixes.length).toBeGreaterThan(0);
  });

  it('does not flag sugary words when attitude is doubao', () => {
    const result = validateNaturalLanguage('加油！真棒！', 'doubao');
    const v04Fixes = result.fixes.filter((f) => f.type === 'V-04');
    expect(v04Fixes).toHaveLength(0);
  });

  it('does not flag sugary words when attitude is yuesheng', () => {
    const result = validateNaturalLanguage('继续努力，你可以的', 'yuesheng');
    const v04Fixes = result.fixes.filter((f) => f.type === 'V-04');
    expect(v04Fixes).toHaveLength(0);
  });

  it('does not flag sugary words when attitude is undefined', () => {
    const result = validateNaturalLanguage('没关系，别灰心');
    const v04Fixes = result.fixes.filter((f) => f.type === 'V-04');
    expect(v04Fixes).toHaveLength(0);
  });

  // V-02: decision word detection
  it('detects decision words like 你应该', () => {
    const result = validateNaturalLanguage('你应该在这里加入冲突');
    expect(result.fixes.some((f) => f.type === 'V-02')).toBe(true);
  });

  it('detects decision words like 你务必', () => {
    const result = validateNaturalLanguage('你务必注意对话节奏');
    expect(result.fixes.some((f) => f.type === 'V-02')).toBe(true);
  });

  it('detects decision words like 你必须', () => {
    const result = validateNaturalLanguage('你必须修改这一段');
    expect(result.fixes.some((f) => f.type === 'V-02')).toBe(true);
  });

  it('does not flag text without decision words', () => {
    const result = validateNaturalLanguage('这里可以调整一下节奏。');
    expect(result.fixes.some((f) => f.type === 'V-02')).toBe(false);
  });

  // Combined
  it('detects multiple violation types simultaneously', () => {
    const result = validateNaturalLanguage(
      '你应该修改 P010。' + '\n' + 'A'.repeat(90) + '\n加油！',
      'sensei',
    );
    const types = result.fixes.map((f) => f.type);
    expect(types).toContain('V-02'); // 你应该
    expect(types).toContain('V-03'); // P010
    expect(types).toContain('V-01'); // long para
    expect(types).toContain('V-04'); // 加油 in sensei
  });

  it('cleaned replaces codes but keeps other content', () => {
    const result = validateNaturalLanguage('发现 P001 和 A012 两个问题，请注意。');
    expect(result.cleaned).toContain('【症候】');
    expect(result.cleaned).toContain('【动作】');
    expect(result.cleaned).toContain('请注意');
    expect(result.cleaned).not.toContain('P001');
    expect(result.cleaned).not.toContain('A012');
  });
});

// ============================================================
// validateDiagnosisOutput
// ============================================================
describe('validateDiagnosisOutput', () => {
  // DESIGN-002 B1: suggested_beginner_level 映射测试
  it('maps suggested_beginner_level to diagnosis output', () => {
    const obj = { ...makeValidDiagnosisObj(), suggested_beginner_level: 'N2_SCENE' };
    const result = validateDiagnosisOutput('valid content', obj);
    expect(result.passed).toBe(true);
    expect(result.diagnosis!.suggested_beginner_level).toBe('N2_SCENE');
  });

  it('sets suggested_beginner_level to undefined when missing', () => {
    const obj = makeValidDiagnosisObj();
    delete (obj as any).suggested_beginner_level;
    const result = validateDiagnosisOutput('valid content', obj);
    expect(result.passed).toBe(true);
    expect(result.diagnosis!.suggested_beginner_level).toBeUndefined();
  });

  it('returns passed=true when both JSON and NL are valid', () => {
    const result = validateDiagnosisOutput(
      '这是一个很好的开头。',
      makeValidDiagnosisObj(),
    );
    expect(result.passed).toBe(true);
    expect(result.diagnosis).not.toBeNull();
  });

  it('returns passed=false when JSON is invalid', () => {
    const result = validateDiagnosisOutput(
      'ok',
      { syndromes: [] },
    );
    expect(result.passed).toBe(false);
    expect(result.jsonValidation.valid).toBe(false);
  });

  it('returns passed=false when NL has code leaks', () => {
    const result = validateDiagnosisOutput(
      '发现 P001 问题',
      makeValidDiagnosisObj(),
    );
    expect(result.passed).toBe(false);
    expect(result.nlValidation.valid).toBe(false);
  });

  it('uses cleaned display content from NL validation', () => {
    const result = validateDiagnosisOutput(
      '发现 P001 问题',
      makeValidDiagnosisObj(),
    );
    expect(result.displayContent).not.toContain('P001');
    expect(result.displayContent).toContain('【症候】');
  });

  it('passes attitude through to NL validation', () => {
    const result = validateDiagnosisOutput(
      '加油！',
      makeValidDiagnosisObj(),
      'sensei',
    );
    expect(result.nlValidation.fixes.some((f) => f.type === 'V-04')).toBe(true);
    // T-052: V-04 改真拦截后，sensei 档糖水词应让 valid=false 和 passed=false
    expect(result.nlValidation.valid).toBe(false);
    expect(result.passed).toBe(false);
  });

  // T-052 新增：V-04 在 sensei 档下真拦截，valid=false
  it('returns valid=false when V-04 sugary words present in sensei mode', () => {
    const result = validateNaturalLanguage('加油！', 'sensei');
    expect(result.valid).toBe(false);
    expect(result.fixes.some(f => f.type === 'V-04')).toBe(true);
  });

  // T-052 新增：V-04 在 doubao/yuesheng 档下不触发（保持允许糖水词）
  it('returns valid=true when V-04 sugary words present in doubao mode', () => {
    const result = validateNaturalLanguage('加油！真棒！', 'doubao');
    expect(result.valid).toBe(true);
    expect(result.fixes.filter(f => f.type === 'V-04')).toHaveLength(0);
  });

  it('returns valid=true when V-04 sugary words present in yuesheng mode', () => {
    const result = validateNaturalLanguage('继续努力，你可以的', 'yuesheng');
    expect(result.valid).toBe(true);
    expect(result.fixes.filter(f => f.type === 'V-04')).toHaveLength(0);
  });

  // T-052 新增：V-04 与 V-03 同时存在时，valid=false（任一真拦截类型触发）
  it('returns valid=false when both V-03 and V-04 violations present', () => {
    const result = validateNaturalLanguage('P001 加油', 'sensei');
    expect(result.valid).toBe(false);
    expect(result.fixes.some(f => f.type === 'V-03')).toBe(true);
    expect(result.fixes.some(f => f.type === 'V-04')).toBe(true);
  });

  // T-052 验证：V-01/V-02 仍是装饰品（只记录不拦截）
  it('returns valid=true when only V-01 (long para) violation present', () => {
    const longPara = 'A'.repeat(100);
    const result = validateNaturalLanguage(longPara);
    expect(result.fixes.some(f => f.type === 'V-01')).toBe(true);
    expect(result.valid).toBe(true); // V-01 保持装饰品
  });

  it('returns valid=true when only V-02 (decision word) violation present', () => {
    const result = validateNaturalLanguage('你应该在这里加入冲突');
    expect(result.fixes.some(f => f.type === 'V-02')).toBe(true);
    expect(result.valid).toBe(true); // V-02 保持装饰品
  });

  it('diagnosis is null when jsonValidation is invalid', () => {
    const result = validateDiagnosisOutput('text', { invalid: true });
    expect(result.diagnosis).toBeNull();
  });

  it('includes reader_impact when present', () => {
    const obj = makeValidDiagnosisObj();
    (obj.syndromes[0] as any).reader_impact = '读者会感到困惑';
    const result = validateDiagnosisOutput('text', obj);
    expect((result.diagnosis!.syndromes[0] as any).reader_impact).toBe('读者会感到困惑');
  });

  it('handles missing reader_impact as null', () => {
    const obj = makeValidDiagnosisObj();
    delete (obj.syndromes[0] as any).reader_impact;
    const result = validateDiagnosisOutput('text', obj);
    expect((result.diagnosis!.syndromes[0] as any).reader_impact).toBeNull();
  });
});

// ============================================================
// P2-v3 B3: teaching_plan 子对象校验
// ============================================================
describe('teaching_plan schema (P2-v3 B3)', () => {
  // ---------- validateDiagnosisSchema ----------

  it('validateDiagnosisSchema 接受完整 teaching_plan 子对象', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: '角色情绪表达缺少具体行为支撑',
        next_step: '强化角色内心描写',
      },
    };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
    expect(result.data!.teaching_plan).toBeDefined();
    expect(result.data!.teaching_plan!.current_teaching_focus_id).toBe('P017');
    expect(result.data!.teaching_plan!.focus_reason).toBe('角色情绪表达缺少具体行为支撑');
    expect(result.data!.teaching_plan!.next_step).toBe('强化角色内心描写');
  });

  it('validateDiagnosisSchema 接受缺失 teaching_plan（可选字段）', () => {
    const obj = makeValidDiagnosisObj();
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
    expect(result.data!.teaching_plan).toBeUndefined();
  });

  it('validateDiagnosisSchema 接受 teaching_plan = null', () => {
    const obj = { ...makeValidDiagnosisObj(), teaching_plan: null };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('validateDiagnosisSchema 接受空 teaching_plan 对象', () => {
    const obj = { ...makeValidDiagnosisObj(), teaching_plan: {} };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
    expect(result.data!.teaching_plan).toEqual({});
  });

  it('validateDiagnosisSchema 接受 teaching_plan 中字段为 null', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: null,
        focus_reason: null,
        next_step: null,
      },
    };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('validateDiagnosisSchema 接受 teaching_plan 中字段缺失（可选）', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        // focus_reason 和 next_step 缺失
      },
    };
    const result = validateDiagnosisSchema(obj);
    expect(result.valid).toBe(true);
    expect(result.data!.teaching_plan!.current_teaching_focus_id).toBe('P017');
  });

  // ---------- validateDiagnosisOutput 对象映射 ----------

  it('validateDiagnosisOutput 映射 current_teaching_focus_id 到 DiagnosisResult', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: 'step',
      },
    };
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.current_teaching_focus_id).toBe('P017');
    expect(result.diagnosis!.focus_reason).toBe('reason');
  });

  it('validateDiagnosisOutput 漏 teaching_plan 时 current_teaching_focus_id = null', () => {
    const obj = makeValidDiagnosisObj();
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
    expect(result.diagnosis!.focus_reason).toBeNull();
  });

  it('validateDiagnosisOutput: teaching_plan.next_step 有值且 next_focus 为空时回写 next_focus', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: '强化角色内心描写',
      },
      // 删除 next_focus
    };
    delete (obj as any).next_focus;
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.next_focus).toBe('强化角色内心描写');
  });

  it('validateDiagnosisOutput: next_focus 有值时保留原值，不被 teaching_plan.next_step 覆盖', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      next_focus: '原 next_focus',
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: 'teaching_plan 的 next_step',
      },
    };
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.next_focus).toBe('原 next_focus');
  });

  it('validateDiagnosisOutput: teaching_plan.next_step 为 null 时不回写 next_focus', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: null,
      },
    };
    delete (obj as any).next_focus;
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.next_focus).toBeNull();
  });

  it('validateDiagnosisOutput: teaching_plan.current_teaching_focus_id 为 null 时映射为 null', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: null,
        focus_reason: 'reason',
        next_step: 'step',
      },
    };
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
  });

  it('validateDiagnosisOutput: teaching_plan.focus_reason 缺失时映射为 null', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        // focus_reason 缺失
        next_step: 'step',
      },
    };
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.focus_reason).toBeNull();
  });

  it('validateDiagnosisOutput: teaching_plan = null 时所有 teaching_plan 字段为 null', () => {
    const obj = { ...makeValidDiagnosisObj(), teaching_plan: null };
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
    expect(result.diagnosis!.focus_reason).toBeNull();
  });

  it('validateDiagnosisOutput: 完整 teaching_plan + next_focus 同时存在', () => {
    const obj = {
      ...makeValidDiagnosisObj(),
      next_focus: '自然语言 next_focus',
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: '为什么选 P017',
        next_step: 'teaching_plan next_step',
      },
    };
    const result = validateDiagnosisOutput('text', obj);
    expect(result.diagnosis!.next_focus).toBe('自然语言 next_focus');
    expect(result.diagnosis!.current_teaching_focus_id).toBe('P017');
    expect(result.diagnosis!.focus_reason).toBe('为什么选 P017');
  });
});

// ============================================================
// formatValidationErrors
// ============================================================
describe('formatValidationErrors', () => {
  it('returns empty string when all validations pass', () => {
    const result = validateDiagnosisOutput('good text', makeValidDiagnosisObj());
    const formatted = formatValidationErrors(result);
    expect(formatted).toBe('');
  });

  it('formats JSON validation errors', () => {
    const jsonResult = validateDiagnosisSchema({ syndromes: [] });
    const fullResult = {
      passed: false,
      displayContent: '',
      diagnosis: null,
      jsonValidation: jsonResult,
      nlValidation: validateNaturalLanguage('clean text'),
    };
    const formatted = formatValidationErrors(fullResult);
    expect(formatted).toContain('[JSON 校验]');
    expect(formatted).toContain('错误');
  });

  it('formats NL code leak errors (V-03)', () => {
    const nlResult = validateNaturalLanguage('发现 P001 和 A012');
    const fullResult = {
      passed: false,
      displayContent: '',
      diagnosis: null,
      jsonValidation: validateDiagnosisSchema(makeValidDiagnosisObj()),
      nlValidation: nlResult,
    };
    const formatted = formatValidationErrors(fullResult);
    expect(formatted).toContain('[V-03 编号泄漏]');
    expect(formatted).toContain('P001');
    expect(formatted).toContain('A012');
  });

  it('formats both JSON and NL errors together', () => {
    const jsonResult = validateDiagnosisSchema({ syndromes: [] });
    const nlResult = validateNaturalLanguage('发现 P001');
    const fullResult = {
      passed: false,
      displayContent: '',
      diagnosis: null,
      jsonValidation: jsonResult,
      nlValidation: nlResult,
    };
    const formatted = formatValidationErrors(fullResult);
    expect(formatted).toContain('[JSON 校验]');
    expect(formatted).toContain('[V-03 编号泄漏]');
  });
});

/**
 * diagnosis-parser.ts 测试
 * 覆盖：parseDiagnosis / getPendingMarkerPrefix / validateDiagnosis（内部）
 */

import { parseDiagnosis, getPendingMarkerPrefix } from './diagnosis-parser';

const makeValidDiagnosisJson = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    syndromes: [
      {
        syndrome_id: 'P001',
        name: '开篇平淡',
        severity: 'L2',
        evidence: ['第一段缺乏钩子'],
        explanation: '开头没有抓住读者注意力',
      },
    ],
    suggested_actions: ['在开头加入悬念', '缩短环境描写'],
    confidence: 0.85,
    ...overrides,
  });

const wrap = (display: string, diagnosisJson: string) =>
  `${display}\n[YS_DIAGNOSIS]\n${diagnosisJson}\n[/YS_DIAGNOSIS]`;

// ============================================================
// parseDiagnosis
// ============================================================
describe('parseDiagnosis', () => {
  it('returns displayContent = rawText when no marker present', () => {
    const raw = '这是一段普通的回复文本，没有任何诊断标记。';
    const result = parseDiagnosis(raw);
    expect(result.displayContent).toBe(raw);
    expect(result.diagnosis).toBeNull();
  });

  it('parses valid diagnosis with all required fields', () => {
    const json = makeValidDiagnosisJson();
    const raw = wrap('这里是你写得不错的地方。', json);
    const result = parseDiagnosis(raw);
    expect(result.displayContent).toBe('这里是你写得不错的地方。');
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.syndromes).toHaveLength(1);
    expect(result.diagnosis!.syndromes[0].syndrome_id).toBe('P001');
    expect(result.diagnosis!.syndromes[0].severity).toBe('L2');
    expect(result.diagnosis!.confidence).toBe(0.85);
    expect(result.diagnosis!.suggested_actions).toEqual([
      '在开头加入悬念',
      '缩短环境描写',
    ]);
  });

  it('returns null when missing end marker', () => {
    const raw = 'display text\n[YS_DIAGNOSIS]\n{"syndromes":[]}';
    const result = parseDiagnosis(raw);
    expect(result.displayContent).toBe('display text');
    expect(result.diagnosis).toBeNull();
  });

  it('returns null when JSON is invalid', () => {
    const raw = 'display\n[YS_DIAGNOSIS]\n{not valid json}\n[/YS_DIAGNOSIS]';
    const result = parseDiagnosis(raw);
    expect(result.displayContent).toBe('display');
    expect(result.diagnosis).toBeNull();
  });

  it('parses JSON with Chinese full-width quotes (LLM 偶发输出容错)', () => {
    // 模拟 DeepSeek 偶发输出中文引号（U+201C/U+201D）导致原生 JSON.parse 失败
    // 来源: P4-008 四层 smoke test 文本1 的真实失败案例
    const chineseQuoteJson =
      '{\u201Csyndromes\u201D:[{\u201Csyndrome_id\u201D:\u201CP001\u201D,\u201Cname\u201D:\u201C开篇平淡\u201D,\u201Cseverity\u201D:\u201CL2\u201D,\u201Cevidence\u201D:[\u201C缺钩子\u201D],\u201Cexplanation\u201D:\u201C开头没抓住注意力\u201D}],\u201Csuggested_actions\u201D:[\u201C加悬念\u201D],\u201Cconfidence\u201D:0.85}';
    const raw = wrap('display', chineseQuoteJson);
    const result = parseDiagnosis(raw);

    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.syndromes).toHaveLength(1);
    expect(result.diagnosis!.syndromes[0].syndrome_id).toBe('P001');
    expect(result.diagnosis!.syndromes[0].severity).toBe('L2');
    expect(result.diagnosis!.confidence).toBe(0.85);
  });

  it('returns null when JSON is valid but missing required fields', () => {
    const raw = 'display\n[YS_DIAGNOSIS]\n{"hello": "world"}\n[/YS_DIAGNOSIS]';
    const result = parseDiagnosis(raw);
    expect(result.displayContent).toBe('display');
    expect(result.diagnosis).toBeNull();
  });

  it('returns null when syndromes is not an array', () => {
    const raw = wrap('display', JSON.stringify({ syndromes: 'not-array', suggested_actions: [], confidence: 0.5 }));
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).toBeNull();
  });

  it('returns null when severity is invalid', () => {
    const json = makeValidDiagnosisJson();
    const parsed = JSON.parse(json);
    parsed.syndromes[0].severity = 'HIGH'; // 不在 L1/L2/L3
    const raw = wrap('display', JSON.stringify(parsed));
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).toBeNull();
  });

  it('returns null when evidence contains non-strings', () => {
    const json = makeValidDiagnosisJson();
    const parsed = JSON.parse(json);
    parsed.syndromes[0].evidence = ['text', 123]; // number in string[]
    const raw = wrap('display', JSON.stringify(parsed));
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).toBeNull();
  });

  it('returns null when confidence is out of range', () => {
    const json = makeValidDiagnosisJson();
    const parsed = JSON.parse(json);
    parsed.confidence = 1.5; // > 1
    const raw = wrap('display', JSON.stringify(parsed));
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).toBeNull();
  });

  it('returns null when suggested_actions is not a string array', () => {
    const json = makeValidDiagnosisJson();
    const parsed = JSON.parse(json);
    parsed.suggested_actions = 'should be array';
    const raw = wrap('display', JSON.stringify(parsed));
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).toBeNull();
  });

  it('handles optional fields (root_cause_analysis, next_focus, feedback_summary)', () => {
    const json = makeValidDiagnosisJson({
      root_cause_analysis: '经验不足导致开头平淡',
      next_focus: '练习悬念设置',
      feedback_summary: '整体节奏尚可',
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.root_cause_analysis).toBe('经验不足导致开头平淡');
    expect(result.diagnosis!.next_focus).toBe('练习悬念设置');
    expect(result.diagnosis!.feedback_summary).toBe('整体节奏尚可');
  });

  it('handles missing optional fields as null', () => {
    const json = makeValidDiagnosisJson(); // no root_cause_analysis etc
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.root_cause_analysis).toBeNull();
    expect(result.diagnosis!.next_focus).toBeNull();
    expect(result.diagnosis!.feedback_summary).toBeNull();
  });

  it('accepts optional suggested_phase when valid', () => {
    const json = makeValidDiagnosisJson({ suggested_phase: 'P0_ENGAGE' });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.suggested_phase).toBe('P0_ENGAGE');
  });

  it('rejects invalid suggested_phase', () => {
    const json = makeValidDiagnosisJson({ suggested_phase: 'P9_INVALID' });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.suggested_phase).toBeUndefined();
  });

  // DESIGN-002 B1: suggested_beginner_level 解析
  it('accepts optional suggested_beginner_level when valid', () => {
    const json = makeValidDiagnosisJson({ suggested_beginner_level: 'N0_ENGAGE' });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.suggested_beginner_level).toBe('N0_ENGAGE');
  });

  it('rejects invalid suggested_beginner_level', () => {
    const json = makeValidDiagnosisJson({ suggested_beginner_level: 'N5_INVALID' });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.suggested_beginner_level).toBeUndefined();
  });

  it('sets suggested_beginner_level to undefined when missing', () => {
    const json = makeValidDiagnosisJson();
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.suggested_beginner_level).toBeUndefined();
  });

  it('accepts optional teaching_mode when valid', () => {
    const json = makeValidDiagnosisJson({ teaching_mode: 'socratic' });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.teaching_mode).toBe('socratic');
  });

  it('rejects invalid teaching_mode', () => {
    const json = makeValidDiagnosisJson({ teaching_mode: 'lecture' });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.teaching_mode).toBeUndefined();
  });

  it('handles confidence at boundaries (0 and 1)', () => {
    const json0 = makeValidDiagnosisJson({ confidence: 0 });
    const json1 = makeValidDiagnosisJson({ confidence: 1 });
    const r0 = parseDiagnosis(wrap('display', json0));
    const r1 = parseDiagnosis(wrap('display', json1));
    expect(r0.diagnosis!.confidence).toBe(0);
    expect(r1.diagnosis!.confidence).toBe(1);
  });

  it('handles multiple syndromes', () => {
    const json = makeValidDiagnosisJson({
      syndromes: [
        {
          syndrome_id: 'P001',
          name: '开篇平淡',
          severity: 'L2',
          evidence: ['缺钩子'],
          explanation: 'blah',
        },
        {
          syndrome_id: 'P002',
          name: '对话生硬',
          severity: 'L1',
          evidence: ['缺语气词'],
          explanation: 'blah',
        },
      ],
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.syndromes).toHaveLength(2);
  });

  it('handles empty displayContent before marker', () => {
    const json = makeValidDiagnosisJson();
    const raw = `[YS_DIAGNOSIS]\n${json}\n[/YS_DIAGNOSIS]`;
    const result = parseDiagnosis(raw);
    expect(result.displayContent).toBe('');
    expect(result.diagnosis).not.toBeNull();
  });
});

// ============================================================
// P2-v3 B3: teaching_plan 子块解析
// ============================================================
describe('teaching_plan parsing (P2-v3 B3)', () => {
  it('解析完整 teaching_plan：current_teaching_focus_id + focus_reason 被正确提取', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: '角色情绪表达缺少具体行为支撑',
        next_step: '强化角色内心描写',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.current_teaching_focus_id).toBe('P017');
    expect(result.diagnosis!.focus_reason).toBe('角色情绪表达缺少具体行为支撑');
  });

  it('teaching_plan.next_step 被忽略（不映射到 DiagnosisResult，仅用于回写 next_focus）', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: '强化角色内心描写',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    // DiagnosisResult 没有 next_step 字段（它是 teaching_plan 内部字段）
    expect(result.diagnosis).not.toBeNull();
    expect((result.diagnosis as any).next_step).toBeUndefined();
  });

  it('AI 漏输出 teaching_plan 时，current_teaching_focus_id = null', () => {
    const json = makeValidDiagnosisJson(); // 无 teaching_plan
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
    expect(result.diagnosis!.focus_reason).toBeNull();
  });

  it('AI 漏输出 teaching_plan 时，next_focus 保留原值', () => {
    const json = makeValidDiagnosisJson({
      next_focus: '练习悬念设置',
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.next_focus).toBe('练习悬念设置');
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
  });

  it('AI 只输出 teaching_plan.next_step 不输出 next_focus 时，next_focus 被回写', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: '强化角色内心描写',
      },
      // 注意：不输出 next_focus
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.next_focus).toBe('强化角色内心描写');
    expect(result.diagnosis!.current_teaching_focus_id).toBe('P017');
  });

  it('teaching_plan.next_step 与 next_focus 同时存在且不一致时，以 teaching_plan.next_step 为准（设计 5.8.4）', () => {
    const json = makeValidDiagnosisJson({
      next_focus: '原 next_focus 值',
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: 'teaching_plan 的 next_step',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    // 两者都有且不一致时，结构化字段 teaching_plan.next_step 优先
    expect(result.diagnosis!.next_focus).toBe('teaching_plan 的 next_step');
  });

  it('teaching_plan.current_teaching_focus_id 为 null 时，结果也是 null', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: null,
        focus_reason: 'reason',
        next_step: 'step',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
  });

  it('teaching_plan.current_teaching_focus_id 为非 string 类型时，结果为 null', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: 123, // 非 string
        focus_reason: 'reason',
        next_step: 'step',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
  });

  it('teaching_plan.focus_reason 为非 string 类型时，结果为 null', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 456, // 非 string
        next_step: 'step',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.focus_reason).toBeNull();
  });

  it('teaching_plan 为非对象类型时，current_teaching_focus_id = null', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: 'invalid-string',
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis).not.toBeNull();
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
    expect(result.diagnosis!.focus_reason).toBeNull();
  });

  it('teaching_plan.next_step 为非 string 类型时，不回写 next_focus', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: 'reason',
        next_step: 789, // 非 string
      },
      // 不输出 next_focus
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.next_focus).toBeNull();
  });

  it('teaching_plan 子对象为空时，所有 teaching_plan 字段为 null', () => {
    const json = makeValidDiagnosisJson({
      teaching_plan: {},
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    expect(result.diagnosis!.current_teaching_focus_id).toBeNull();
    expect(result.diagnosis!.focus_reason).toBeNull();
    expect(result.diagnosis!.next_focus).toBeNull();
  });

  it('完整 teaching_plan + next_focus 同时存在：以 teaching_plan.next_step 为准（设计 5.8.4），teaching_plan 字段独立存储', () => {
    const json = makeValidDiagnosisJson({
      next_focus: '自然语言 next_focus',
      teaching_plan: {
        current_teaching_focus_id: 'P017',
        focus_reason: '为什么选 P017',
        next_step: 'teaching_plan 的 next_step',
      },
    });
    const raw = wrap('display', json);
    const result = parseDiagnosis(raw);
    // 设计 5.8.4：两者都有且不一致时，以 teaching_plan.next_step 为准
    expect(result.diagnosis!.next_focus).toBe('teaching_plan 的 next_step');
    expect(result.diagnosis!.current_teaching_focus_id).toBe('P017');
    expect(result.diagnosis!.focus_reason).toBe('为什么选 P017');
  });
});

// ============================================================
// getPendingMarkerPrefix
// ============================================================
describe('getPendingMarkerPrefix', () => {

  it('returns 0 for content that does not end with any marker prefix', () => {
    expect(getPendingMarkerPrefix('hello world')).toBe(0);
    expect(getPendingMarkerPrefix('some text')).toBe(0);
  });

  it('returns correct prefix length for partial marker', () => {
    // marker = [YS_DIAGNOSIS] (15 chars)
    expect(getPendingMarkerPrefix('text [')).toBe(1);       // '['
    expect(getPendingMarkerPrefix('text [Y')).toBe(2);       // '[Y'
    expect(getPendingMarkerPrefix('text [YS')).toBe(3);      // '[YS'
    expect(getPendingMarkerPrefix('text [YS_')).toBe(4);     // '[YS_'
    expect(getPendingMarkerPrefix('text [YS_D')).toBe(5);    // '[YS_D'
    expect(getPendingMarkerPrefix('text [YS_DIAGNOSI')).toBe(12); // almost full (12 of 14 chars)
    expect(getPendingMarkerPrefix('text [YS_DIAGNOSIS')).toBe(13); // full minus 1 (13 of 14 chars)
  });

  it('returns 0 for complete marker (should be handled upstream)', () => {
    // Full marker should be caught by indexOf before calling this function
    // But getPendingMarkerPrefix returns 0 because it excludes full match
    expect(getPendingMarkerPrefix('text [YS_DIAGNOSIS]')).toBe(0);
  });

  it('returns 0 for empty string', () => {
    expect(getPendingMarkerPrefix('')).toBe(0);
  });

  it('handles multi-byte content before prefix', () => {
    expect(getPendingMarkerPrefix('你好世界 [YS_DI')).toBe(6);
  });
});

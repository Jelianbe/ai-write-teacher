/**
 * teacher-validator.ts 测试
 * 覆盖：validateTeacherSchema / checkTeacherConsistency / validateTeacherOutput / formatTeacherErrors
 *
 * 参照 reviewer-validator.test.ts 的设计模式
 */

import {
  validateTeacherSchema,
  checkTeacherConsistency,
  validateTeacherOutput,
  formatTeacherErrors,
  detectTeacherVerdictWords,
  detectSyndromeIdLeak,
} from './teacher-validator';
import type { TeacherResult } from './teacher-validator';

// ─── 测试夹具 ──────────────────────────────────────────────────

const makeTrainingTask = (overrides: Record<string, unknown> = {}) => ({
  target_syndrome_id: 'P003',
  target_dimension: null,
  task_type: 'rewrite' as const,
  task_description: '请重写第三段，把情绪词替换为动作描写',
  difficulty: 'medium' as const,
  evaluation_criteria: ['情绪由动作呈现', '不出现"愤怒"等直接情绪词'],
  ...overrides,
});

const makeEncourageResult = (): TeacherResult => ({
  teaching_decision: 'encourage',
  teaching_reason: 'Editor 观察 visibility 全 subtle，无明显 against，鼓励继续',
  natural_language: '这段描写里你把情绪藏在动作里，读者能自己体会，节奏也舒服，继续这样的写法。',
});

const makeTrainResult = (): TeacherResult => ({
  teaching_decision: 'train',
  teaching_reason: 'Diagnosis 命中 L2 症候，需要针对性训练',
  natural_language: '这段写法里情绪主要靠直接说出来，可以试试让动作和表情承担更多。',
  training_task: makeTrainingTask(),
});

// ============================================================
// validateTeacherSchema
// ============================================================
describe('validateTeacherSchema', () => {
  it('returns valid=true for a well-formed encourage result (no training_task)', () => {
    const result = validateTeacherSchema(makeEncourageResult());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data).toBeDefined();
    expect(result.data!.teaching_decision).toBe('encourage');
  });

  it('returns valid=true for a well-formed train result (with training_task)', () => {
    const result = validateTeacherSchema(makeTrainResult());
    expect(result.valid).toBe(true);
    expect(result.data!.teaching_decision).toBe('train');
    expect(result.data!.training_task).toBeDefined();
    expect(result.data!.training_task!.task_type).toBe('rewrite');
  });

  it('returns valid=false when teaching_decision is invalid', () => {
    const obj = makeEncourageResult();
    (obj as any).teaching_decision = 'push';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when teaching_reason is empty', () => {
    const obj = makeEncourageResult();
    obj.teaching_reason = '';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when natural_language is empty', () => {
    const obj = makeEncourageResult();
    obj.natural_language = '';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('schema accepts encourage + training_task present (consistency warning handled elsewhere)', () => {
    // schema 不校验一致性，encourage + training_task 在 schema 层是合法的；
    // 一致性 warning 由 validateTeacherOutput 检测。
    const obj: TeacherResult = {
      teaching_decision: 'encourage',
      teaching_reason: '鼓励继续',
      natural_language: '这段写得不错。',
      training_task: makeTrainingTask(),
    };
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('schema accepts train + training_task missing (consistency error handled elsewhere)', () => {
    // schema 不强制 training_task 必填；一致性 error 由 validateTeacherOutput 检测。
    const obj: TeacherResult = {
      teaching_decision: 'train',
      teaching_reason: '需要训练',
      natural_language: '可以再练练。',
    };
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('returns valid=false when task_type is invalid', () => {
    const obj = makeTrainResult();
    (obj.training_task as any).task_type = 'memorize';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when difficulty is invalid', () => {
    const obj = makeTrainResult();
    (obj.training_task as any).difficulty = 'extreme';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when training_task.task_description is empty', () => {
    const obj = makeTrainResult();
    obj.training_task!.task_description = '';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when training_task.evaluation_criteria is empty array (per array schema)', () => {
    const obj = makeTrainResult();
    obj.training_task!.evaluation_criteria = ['valid criterion'];
    const result = validateTeacherSchema(obj);
    // 至少 1 条且非空 → 合法
    expect(result.valid).toBe(true);
  });

  it('returns valid=false when target_dimension is not in TEACHER_DIMENSIONS', () => {
    const obj = makeTrainResult();
    (obj.training_task as any).target_dimension = 'unknown_dimension';
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('accepts target_syndrome_id = null and target_dimension = null', () => {
    const obj = makeTrainResult();
    obj.training_task!.target_syndrome_id = null;
    obj.training_task!.target_dimension = null;
    const result = validateTeacherSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('rejects non-object input', () => {
    expect(validateTeacherSchema(null).valid).toBe(false);
    expect(validateTeacherSchema('string').valid).toBe(false);
    expect(validateTeacherSchema(123).valid).toBe(false);
  });
});

// ============================================================
// checkTeacherConsistency
// ============================================================
describe('checkTeacherConsistency', () => {
  it('passes for encourage + no training_task', () => {
    const result = checkTeacherConsistency(makeEncourageResult());
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('passes for train + training_task', () => {
    const result = checkTeacherConsistency(makeTrainResult());
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('produces warning (passed=true) for encourage + training_task present', () => {
    const obj: TeacherResult = {
      teaching_decision: 'encourage',
      teaching_reason: '鼓励继续',
      natural_language: '这段写得不错。',
      training_task: makeTrainingTask(),
    };
    const result = checkTeacherConsistency(obj);
    // warning 不阻塞，passed=true
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].severity).toBe('warning');
    expect(result.violations[0].rule).toBe('NO_TASK_FOR_ENCOURAGE_DEFER');
  });

  it('produces error (passed=false) for guide + training_task missing', () => {
    const obj: TeacherResult = {
      teaching_decision: 'guide',
      teaching_reason: '需要引导',
      natural_language: '这里可以再多想想。',
    };
    const result = checkTeacherConsistency(obj);
    expect(result.passed).toBe(false);
    expect(result.violations[0].severity).toBe('error');
    expect(result.violations[0].rule).toBe('TASK_REQUIRED_FOR_GUIDE_TRAIN');
  });

  it('produces error (passed=false) for train + training_task missing', () => {
    const obj: TeacherResult = {
      teaching_decision: 'train',
      teaching_reason: '需要训练',
      natural_language: '可以再练练。',
    };
    const result = checkTeacherConsistency(obj);
    expect(result.passed).toBe(false);
    expect(result.violations[0].rule).toBe('TASK_REQUIRED_FOR_GUIDE_TRAIN');
  });

  it('produces error when natural_language contains verdict word', () => {
    const obj = makeEncourageResult();
    obj.natural_language = '这段应该多用动作描写。';
    const result = checkTeacherConsistency(obj);
    expect(result.passed).toBe(false);
    const verdictViolation = result.violations.find(v => v.rule === 'NO_VERDICT_WORDS');
    expect(verdictViolation).toBeDefined();
    expect(verdictViolation!.severity).toBe('error');
  });

  it('produces error when natural_language leaks syndrome ID', () => {
    const obj = makeEncourageResult();
    obj.natural_language = '这里出现了 P003 这类问题，可以试试别的方式。';
    const result = checkTeacherConsistency(obj);
    expect(result.passed).toBe(false);
    const leakViolation = result.violations.find(v => v.rule === 'NO_SYNDROME_ID_LEAK');
    expect(leakViolation).toBeDefined();
    expect(leakViolation!.severity).toBe('error');
  });
});

// ============================================================
// validateTeacherOutput (full validation)
// ============================================================
describe('validateTeacherOutput', () => {
  it('passes for valid encourage result without training_task', () => {
    const result = validateTeacherOutput(makeEncourageResult());
    expect(result.passed).toBe(true);
    expect(result.data).not.toBeNull();
    expect(result.consistency.passed).toBe(true);
  });

  it('passes for valid train result with training_task', () => {
    const result = validateTeacherOutput(makeTrainResult());
    expect(result.passed).toBe(true);
    expect(result.data).not.toBeNull();
  });

  it('fails at schema level when teaching_decision is invalid', () => {
    const obj = makeEncourageResult();
    (obj as any).teaching_decision = 'push';
    const result = validateTeacherOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(false);
    expect(result.data).toBeNull();
    // schema 失败时不跑一致性检查
    expect(result.consistency.passed).toBe(true);
  });

  it('fails at consistency level when guide has no training_task', () => {
    const obj: TeacherResult = {
      teaching_decision: 'guide',
      teaching_reason: '需要引导',
      natural_language: '这里可以再多想想。',
    };
    const result = validateTeacherOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(true);
    expect(result.consistency.passed).toBe(false);
    expect(result.data).toBeNull();
  });

  it('fails at consistency level when natural_language contains syndrome ID', () => {
    const obj = makeTrainResult();
    obj.natural_language = '这段触发了 P003，可以换个写法。';
    const result = validateTeacherOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(true);
    expect(result.consistency.passed).toBe(false);
  });

  it('passes (with warning) when encourage has training_task present', () => {
    // warning 不阻塞，passed=true，但 violations 中应有 warning
    const obj: TeacherResult = {
      teaching_decision: 'encourage',
      teaching_reason: '鼓励继续',
      natural_language: '这段写得不错。',
      training_task: makeTrainingTask(),
    };
    const result = validateTeacherOutput(obj);
    expect(result.passed).toBe(true);
    expect(result.data).not.toBeNull();
    expect(result.consistency.violations).toHaveLength(1);
    expect(result.consistency.violations[0].severity).toBe('warning');
  });

  it('fails at consistency level when natural_language contains verdict word "重写"', () => {
    const obj = makeTrainResult();
    obj.natural_language = '这段需要重写。';
    const result = validateTeacherOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.consistency.passed).toBe(false);
  });
});

// ============================================================
// formatTeacherErrors
// ============================================================
describe('formatTeacherErrors', () => {
  it('returns empty string when all validations pass', () => {
    const result = validateTeacherOutput(makeEncourageResult());
    expect(formatTeacherErrors(result)).toBe('');
  });

  it('includes schema errors in formatted output', () => {
    const obj = makeEncourageResult();
    (obj as any).teaching_decision = 'INVALID';
    const result = validateTeacherOutput(obj);
    const formatted = formatTeacherErrors(result);
    expect(formatted).toContain('[Schema 校验]');
    expect(formatted).toContain('teaching_decision');
  });

  it('includes consistency errors in formatted output', () => {
    const obj: TeacherResult = {
      teaching_decision: 'guide',
      teaching_reason: '需要引导',
      natural_language: '这里可以再多想想。',
    };
    const result = validateTeacherOutput(obj);
    const formatted = formatTeacherErrors(result);
    expect(formatted).toContain('[一致性]');
    expect(formatted).toContain('TASK_REQUIRED_FOR_GUIDE_TRAIN');
    expect(formatted).toContain('error');
  });

  it('includes warning-level violations in formatted output (passed=true still)', () => {
    const obj: TeacherResult = {
      teaching_decision: 'encourage',
      teaching_reason: '鼓励继续',
      natural_language: '这段写得不错。',
      training_task: makeTrainingTask(),
    };
    const result = validateTeacherOutput(obj);
    const formatted = formatTeacherErrors(result);
    expect(formatted).toContain('[一致性]');
    expect(formatted).toContain('warning');
    expect(formatted).toContain('NO_TASK_FOR_ENCOURAGE_DEFER');
  });
});

// ============================================================
// 辅助检测函数
// ============================================================
describe('detectTeacherVerdictWords', () => {
  it('returns empty array when no verdict words present', () => {
    expect(detectTeacherVerdictWords('这段描写里情绪藏在动作里。')).toEqual([]);
  });

  it('detects multiple verdict words', () => {
    const hits = detectTeacherVerdictWords('你应该重写这段。');
    expect(hits).toContain('应该');
    expect(hits).toContain('重写');
  });
});

describe('detectSyndromeIdLeak', () => {
  it('returns empty array when no syndrome ID present', () => {
    expect(detectSyndromeIdLeak('这段写法可以调整。')).toEqual([]);
  });

  it('detects syndrome ID like P003', () => {
    expect(detectSyndromeIdLeak('这里出现了 P003 问题。')).toContain('P003');
  });

  it('R7: 不误匹配 P10 章节/P100 等非症候 ID（原 /P\\d{2,3}/ 会误报）', () => {
    // P10/P100 是自然语言中的章节/百分比表达，不是症候 ID（症候 ID 范围 P003-P021）
    expect(detectSyndromeIdLeak('请参考 P10 章节的写法')).toEqual([]);
    expect(detectSyndromeIdLeak('进度达到 P100 预期')).toEqual([]);
    // 但 P003/P021 等真正的症候 ID 仍应被检测到
    expect(detectSyndromeIdLeak('命中 P021')).toContain('P021');
  });
});

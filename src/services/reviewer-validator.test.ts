/**
 * reviewer-validator.ts 测试
 * 覆盖：validateReviewerSchema / checkConsistency / validateReviewerOutput / formatReviewerErrors
 */

import {
  validateReviewerSchema,
  checkConsistency,
  validateReviewerOutput,
  formatReviewerErrors,
} from './reviewer-validator';
import type { ReviewerResult } from './reviewer-validator';

const makePassResult = (): ReviewerResult => ({
  genre: '言情',
  verdict: 'PASS',
  matched_signals: [],
  reason: '文本符合言情类型标准，未命中任何技术问题信号',
  needs_editor: true,
});

const makeFailResult = (): ReviewerResult => ({
  genre: '玄幻',
  verdict: 'FAIL',
  matched_signals: ['开篇前 300 字纯设定说明', '连续多段无新事件'],
  reason: '开篇设定说明无角色体验，且连续多段原地打转',
  needs_editor: false,
});

// ============================================================
// validateReviewerSchema
// ============================================================
describe('validateReviewerSchema', () => {
  it('returns valid=true for a well-formed PASS result', () => {
    const result = validateReviewerSchema(makePassResult());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data).toBeDefined();
    expect(result.data!.verdict).toBe('PASS');
  });

  it('returns valid=true for a well-formed FAIL result', () => {
    const result = validateReviewerSchema(makeFailResult());
    expect(result.valid).toBe(true);
    expect(result.data!.verdict).toBe('FAIL');
    expect(result.data!.matched_signals).toHaveLength(2);
  });

  it('returns valid=false when genre is empty', () => {
    const obj = makePassResult();
    obj.genre = '';
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when genre is missing', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { genre: _g, ...rest } = makePassResult();
    const result = validateReviewerSchema(rest);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when verdict is invalid', () => {
    const obj = makePassResult();
    (obj as any).verdict = 'MAYBE';
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when verdict is missing', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { verdict: _v, ...rest } = makePassResult();
    const result = validateReviewerSchema(rest);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when reason is empty', () => {
    const obj = makePassResult();
    obj.reason = '';
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when matched_signals contains non-strings', () => {
    const obj = makeFailResult();
    (obj as any).matched_signals = ['valid signal', 123];
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when matched_signals contains empty string', () => {
    const obj = makeFailResult();
    (obj as any).matched_signals = ['valid signal', ''];
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when needs_editor is not boolean', () => {
    const obj = makePassResult();
    (obj as any).needs_editor = 'yes';
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });

  it('returns valid=false when needs_editor is missing', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { needs_editor: _n, ...rest } = makePassResult();
    const result = validateReviewerSchema(rest);
    expect(result.valid).toBe(false);
  });

  it('rejects non-object input', () => {
    expect(validateReviewerSchema(null).valid).toBe(false);
    expect(validateReviewerSchema('string').valid).toBe(false);
    expect(validateReviewerSchema(123).valid).toBe(false);
  });

  it('accepts empty matched_signals array for PASS', () => {
    const obj = makePassResult();
    obj.matched_signals = [];
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(true);
  });

  it('accepts lowercase verdict via schema (case-insensitive? no, strict)', () => {
    // verdict enum is strict; lowercase should fail
    const obj = makePassResult();
    (obj as any).verdict = 'pass';
    const result = validateReviewerSchema(obj);
    expect(result.valid).toBe(false);
  });
});

// ============================================================
// checkConsistency
// ============================================================
describe('checkConsistency', () => {
  it('passes for PASS + empty matched_signals', () => {
    const result = checkConsistency(makePassResult());
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('passes for FAIL + non-empty matched_signals', () => {
    const result = checkConsistency(makeFailResult());
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('fails for PASS + non-empty matched_signals', () => {
    const obj = makePassResult();
    obj.matched_signals = ['某信号'];
    const result = checkConsistency(obj);
    expect(result.passed).toBe(false);
    expect(result.violations[0].rule).toBe('PASS_NO_SIGNALS');
  });

  it('fails for FAIL + empty matched_signals', () => {
    const obj = makeFailResult();
    obj.matched_signals = [];
    const result = checkConsistency(obj);
    expect(result.passed).toBe(false);
    expect(result.violations[0].rule).toBe('FAIL_NEEDS_SIGNALS');
  });

  it('reports violation count correctly', () => {
    const obj = makePassResult();
    obj.matched_signals = ['信号1', '信号2'];
    const result = checkConsistency(obj);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0].message).toContain('2');
  });
});

// ============================================================
// validateReviewerOutput (full validation)
// ============================================================
describe('validateReviewerOutput', () => {
  it('passes for valid PASS result with empty signals', () => {
    const result = validateReviewerOutput(makePassResult());
    expect(result.passed).toBe(true);
    expect(result.data).not.toBeNull();
    expect(result.consistency.passed).toBe(true);
  });

  it('passes for valid FAIL result with non-empty signals', () => {
    const result = validateReviewerOutput(makeFailResult());
    expect(result.passed).toBe(true);
    expect(result.data).not.toBeNull();
  });

  it('fails at schema level when verdict is missing', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { verdict: _v, ...rest } = makePassResult();
    const result = validateReviewerOutput(rest);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(false);
    expect(result.data).toBeNull();
    // schema 失败时不跑一致性检查
    expect(result.consistency.passed).toBe(true);
  });

  it('fails at consistency level when PASS has signals', () => {
    const obj = makePassResult();
    obj.matched_signals = ['矛盾信号'];
    const result = validateReviewerOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(true);
    expect(result.consistency.passed).toBe(false);
    expect(result.data).toBeNull();
  });

  it('fails at consistency level when FAIL has no signals', () => {
    const obj = makeFailResult();
    obj.matched_signals = [];
    const result = validateReviewerOutput(obj);
    expect(result.passed).toBe(false);
    expect(result.schemaValidation.valid).toBe(true);
    expect(result.consistency.passed).toBe(false);
  });
});

// ============================================================
// formatReviewerErrors
// ============================================================
describe('formatReviewerErrors', () => {
  it('returns empty string when all validations pass', () => {
    const result = validateReviewerOutput(makePassResult());
    expect(formatReviewerErrors(result)).toBe('');
  });

  it('includes schema errors in formatted output', () => {
    const obj = makePassResult();
    (obj as any).verdict = 'INVALID';
    const result = validateReviewerOutput(obj);
    const formatted = formatReviewerErrors(result);
    expect(formatted).toContain('[Schema 校验]');
    expect(formatted).toContain('verdict');
  });

  it('includes consistency violations in formatted output', () => {
    const obj = makePassResult();
    obj.matched_signals = ['矛盾信号'];
    const result = validateReviewerOutput(obj);
    const formatted = formatReviewerErrors(result);
    expect(formatted).toContain('[一致性]');
    expect(formatted).toContain('PASS_NO_SIGNALS');
  });

  it('includes both schema and consistency errors when both fail', () => {
    const obj = makePassResult();
    (obj as any).verdict = 'INVALID';
    obj.matched_signals = ['矛盾信号'];
    // schema 失败时一致性不跑，所以这里只验证 schema 错误显示
    const result = validateReviewerOutput(obj);
    const formatted = formatReviewerErrors(result);
    expect(formatted).toContain('[Schema 校验]');
  });
});

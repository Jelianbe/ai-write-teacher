/**
 * Reviewer Validator
 *
 * 使用 zod schema 校验 Reviewer Agent 输出的结构化 JSON，并执行业务一致性检查
 * （verdict 与 matched_signals 的一致性）。
 *
 * 设计依据: dev-docs/research/v2d2-test-report-and-plan.md
 *           三层 Agent 架构第一层——审稿门控
 * 模式参考: editor-validator.ts（zod schema + 业务校验）
 *
 * 输出字段:
 *   - genre: 类型名称（非空字符串）
 *   - verdict: PASS | FAIL
 *   - matched_signals: 命中的信号简述数组（PASS 时通常为空）
 *   - reason: 判断理由（非空字符串）
 *   - needs_editor: 是否触发 Editor Agent（成本控制 flag）
 *
 * 来源: P4 V2-方向2 后续——Reviewer Agent 工程化
 */

import { z } from 'zod';

// ─── 常量 ──────────────────────────────────────────────────────

export const REVIEW_VERDICTS = ['PASS', 'FAIL'] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

// ─── Schema ────────────────────────────────────────────────────

const ReviewerSchema = z.object({
  genre: z.string().min(1),
  verdict: z.enum(REVIEW_VERDICTS),
  matched_signals: z.array(z.string().min(1)),
  reason: z.string().min(1),
  needs_editor: z.boolean(),
});

// ─── 类型导出 ──────────────────────────────────────────────────

export interface ReviewerResult {
  genre: string;
  verdict: ReviewVerdict;
  matched_signals: string[];
  reason: string;
  needs_editor: boolean;
}

// ─── Schema 校验 ───────────────────────────────────────────────

export interface ValidationError {
  field: string;
  message: string;
}

export interface ReviewerValidationResult {
  valid: boolean;
  errors: ValidationError[];
  data?: ReviewerResult;
}

export function validateReviewerSchema(raw: unknown): ReviewerValidationResult {
  const result = ReviewerSchema.safeParse(raw);
  if (result.success) {
    return { valid: true, errors: [], data: result.data as ReviewerResult };
  }

  const errors: ValidationError[] = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));

  return { valid: false, errors };
}

// ─── 业务一致性检查 ─────────────────────────────────────────────

export interface ConsistencyViolation {
  rule: string;
  message: string;
}

export interface ConsistencyResult {
  passed: boolean;
  violations: ConsistencyViolation[];
}

/**
 * 业务一致性检查：
 * - PASS + matched_signals 非空 → 警告（PASS 不应命中信号）
 * - FAIL + matched_signals 为空 → 警告（FAIL 应至少命中 1 个信号）
 *
 * 注意：这是"警告级"违规，不强制 reject——LLM 可能写出"PASS 但有轻微信号"的边界情况。
 * 调用方可根据 passed=false 决定是否降级处理。
 */
export function checkConsistency(result: ReviewerResult): ConsistencyResult {
  const violations: ConsistencyViolation[] = [];

  if (result.verdict === 'PASS' && result.matched_signals.length > 0) {
    violations.push({
      rule: 'PASS_NO_SIGNALS',
      message: `PASS 时不应命中信号，但 matched_signals 有 ${result.matched_signals.length} 条`,
    });
  }

  if (result.verdict === 'FAIL' && result.matched_signals.length === 0) {
    violations.push({
      rule: 'FAIL_NEEDS_SIGNALS',
      message: 'FAIL 时应至少命中 1 个信号，但 matched_signals 为空',
    });
  }

  return { passed: violations.length === 0, violations };
}

// ─── 完整校验入口 ──────────────────────────────────────────────

export interface FullReviewerValidationResult {
  passed: boolean;
  schemaValidation: ReviewerValidationResult;
  consistency: ConsistencyResult;
  data: ReviewerResult | null;
}

/**
 * 完整校验：schema + 一致性。
 * passed = schemaValidation.valid && consistency.passed
 */
export function validateReviewerOutput(raw: unknown): FullReviewerValidationResult {
  const schemaValidation = validateReviewerSchema(raw);

  if (!schemaValidation.valid || !schemaValidation.data) {
    return {
      passed: false,
      schemaValidation,
      consistency: { passed: true, violations: [] },
      data: null,
    };
  }

  const consistency = checkConsistency(schemaValidation.data);

  return {
    passed: consistency.passed,
    schemaValidation,
    consistency,
    data: consistency.passed ? schemaValidation.data : null,
  };
}

/**
 * 格式化错误信息（用于日志/DEV warn）
 */
export function formatReviewerErrors(result: FullReviewerValidationResult): string {
  const parts: string[] = [];

  if (!result.schemaValidation.valid) {
    parts.push(`[Schema 校验] ${result.schemaValidation.errors.length} 个错误:`);
    for (const e of result.schemaValidation.errors) {
      parts.push(`  - ${e.field}: ${e.message}`);
    }
  }

  if (!result.consistency.passed) {
    parts.push(`[一致性] ${result.consistency.violations.length} 个违规:`);
    for (const v of result.consistency.violations) {
      parts.push(`  - ${v.rule}: ${v.message}`);
    }
  }

  return parts.join('\n');
}

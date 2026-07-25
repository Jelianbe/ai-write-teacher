/**
 * Editor Observation Validator
 *
 * 使用 zod schema 校验 Editor Agent 输出的结构化 JSON，并执行硬限制检查
 * （两级判决句检测），防止 Editor 偷偷变成诊断器。
 *
 * 设计依据: dev-docs/research/editor-agent-design.md §六（硬限制）
 *           上级 AI 反馈：两级检测——Level 1 危险词直接拒，Level 2 不检测上下文词
 *
 * 来源: P4 V2-方向2 后续——Editor Agent 设计规范
 */

import { z } from 'zod';
import { VERDICT_DANGEROUS_WORDS } from '@/config/shared-constants';

// ─── 维度常量 ─────────────────────────────────────────────────

export const EDITOR_DIMENSIONS = [
  'character_agency',
  'character_depth',
  'pacing_control',
  'conflict_dynamics',
  'narrative_turn',
  'theme_expression',
  'plot_mechanics',
  'world_consistency',
  'dialogue_dynamics',
] as const;

export type EditorDimension = (typeof EDITOR_DIMENSIONS)[number];

export const VISIBILITY_LEVELS = ['subtle', 'moderate', 'pronounced'] as const;
export type VisibilityLevel = (typeof VISIBILITY_LEVELS)[number];

export const INTENT_ALIGNMENTS = ['aligned', 'against', 'unclear'] as const;
export type IntentAlignment = (typeof INTENT_ALIGNMENTS)[number];

export const INTENT_CONFIDENCES = ['low', 'moderate', 'high'] as const;
export type IntentConfidence = (typeof INTENT_CONFIDENCES)[number];

// ─── Schema ───────────────────────────────────────────────────

const ObservationSchema = z.object({
  dimension: z.enum(EDITOR_DIMENSIONS),
  dimension_name: z.string().min(1),
  phenomenon: z.string().min(1),
  evidence: z.array(z.string().min(1)).min(1),
  reader_impact: z.string().min(1),
  observation_visibility: z.enum(VISIBILITY_LEVELS),
  intent_alignment: z.enum(INTENT_ALIGNMENTS),
});

const EditorSchema = z.object({
  possible_intent: z.string().min(1),
  intent_confidence: z.enum(INTENT_CONFIDENCES),
  observations: z.array(ObservationSchema).min(3),
  overall_impression: z.string().min(1),
  strengths: z.array(z.string().min(1)).min(1),
});

// ─── 类型导出 ─────────────────────────────────────────────────

export interface EditorObservation {
  dimension: EditorDimension;
  dimension_name: string;
  phenomenon: string;
  evidence: string[];
  reader_impact: string;
  observation_visibility: VisibilityLevel;
  intent_alignment: IntentAlignment;
}

export interface EditorResult {
  possible_intent: string;
  intent_confidence: IntentConfidence;
  observations: EditorObservation[];
  overall_impression: string;
  strengths: string[];
}

// ─── Schema 校验 ──────────────────────────────────────────────

export interface ValidationError {
  field: string;
  message: string;
}

export interface EditorValidationResult {
  valid: boolean;
  errors: ValidationError[];
  data?: EditorResult;
}

export function validateEditorSchema(raw: unknown): EditorValidationResult {
  const result = EditorSchema.safeParse(raw);
  if (result.success) {
    return { valid: true, errors: [], data: result.data as EditorResult };
  }

  const errors: ValidationError[] = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));

  return { valid: false, errors };
}

// ─── 硬限制：两级判决句检测 ────────────────────────────────────

/**
 * Level 1: 危险词黑名单
 * 这些词几乎只出现在判决/命令语境，直接拒。
 * 注意：不包含"不足"等上下文词（合法描述也可能用，避免误杀）。
 * R9：本常量已提取到 src/config/shared-constants.ts 的 VERDICT_DANGEROUS_WORDS，
 *     与 teacher-validator 共享，确保判决词检测口径一致。
 */

/**
 * 检查单条 observation 是否含判决词。
 * 返回命中的判决词数组（空 = 无命中）。
 */
export function detectVerdictWords(text: string): string[] {
  const hits: string[] = [];
  for (const word of VERDICT_DANGEROUS_WORDS) {
    if (text.includes(word)) {
      hits.push(word);
    }
  }
  return hits;
}

export interface HardLimitViolation {
  dimension: string;
  field: 'phenomenon' | 'reader_impact';
  verdictWords: string[];
}

export interface HardLimitResult {
  passed: boolean;
  violations: HardLimitViolation[];
}

/**
 * 硬限制检查：所有 observation 的 phenomenon 和 reader_impact
 * 都不能含判决词。
 */
export function checkHardLimits(observation: EditorResult): HardLimitResult {
  const violations: HardLimitViolation[] = [];

  for (const obs of observation.observations) {
    const phenomenonHits = detectVerdictWords(obs.phenomenon);
    if (phenomenonHits.length > 0) {
      violations.push({
        dimension: obs.dimension,
        field: 'phenomenon',
        verdictWords: phenomenonHits,
      });
    }

    const impactHits = detectVerdictWords(obs.reader_impact);
    if (impactHits.length > 0) {
      violations.push({
        dimension: obs.dimension,
        field: 'reader_impact',
        verdictWords: impactHits,
      });
    }
  }

  return { passed: violations.length === 0, violations };
}

// ─── 完整校验入口 ──────────────────────────────────────────────

export interface FullEditorValidationResult {
  passed: boolean;
  schemaValidation: EditorValidationResult;
  hardLimit: HardLimitResult;
  data: EditorResult | null;
}

/**
 * 完整校验：schema + 硬限制。
 * passed = schemaValidation.valid && hardLimit.passed
 */
export function validateEditorOutput(raw: unknown): FullEditorValidationResult {
  const schemaValidation = validateEditorSchema(raw);

  if (!schemaValidation.valid || !schemaValidation.data) {
    return {
      passed: false,
      schemaValidation,
      hardLimit: { passed: true, violations: [] },
      data: null,
    };
  }

  const hardLimit = checkHardLimits(schemaValidation.data);

  return {
    passed: hardLimit.passed,
    schemaValidation,
    hardLimit,
    data: hardLimit.passed ? schemaValidation.data : null,
  };
}

/**
 * 格式化错误信息（用于日志/DEV warn）
 */
export function formatEditorErrors(result: FullEditorValidationResult): string {
  const parts: string[] = [];

  if (!result.schemaValidation.valid) {
    parts.push(`[Schema 校验] ${result.schemaValidation.errors.length} 个错误:`);
    for (const e of result.schemaValidation.errors) {
      parts.push(`  - ${e.field}: ${e.message}`);
    }
  }

  if (!result.hardLimit.passed) {
    parts.push(`[硬限制] ${result.hardLimit.violations.length} 个判决词违规:`);
    for (const v of result.hardLimit.violations) {
      parts.push(`  - ${v.dimension}.${v.field}: 含判决词 [${v.verdictWords.join(', ')}]`);
    }
  }

  return parts.join('\n');
}

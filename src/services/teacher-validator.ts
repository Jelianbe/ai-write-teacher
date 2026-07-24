/**
 * Teacher Validator
 *
 * 使用 zod schema 校验 Teacher Agent 输出的结构化 JSON，并执行业务一致性检查
 * （teaching_decision 与 training_task 的一致性、natural_language 判决词检测、
 *  natural_language 症候 ID 泄漏检测），防止 Teacher 偏离"教练而非评判器"姿态。
 *
 * 设计依据: dev-docs/research/teacher-agent-design.md §四（输出格式）+ §五（自然语言反馈规范）
 * 模式参考: reviewer-validator.ts（zod schema + 业务一致性检查）
 *           editor-validator.ts（DANGEROUS_WORDS 判决词检测模式）
 *
 * 输出字段:
 *   - teaching_decision: encourage | guide | train | defer
 *   - teaching_reason: 决策理由（非空字符串）
 *   - natural_language: 给学员的自然语言反馈（非空字符串，禁判决词，禁症候 ID 泄漏）
 *   - training_task?: 仅 guide/train 时必填；encourage/defer 时省略
 *
 * 来源: P4 V2-方向2 后续——Teacher Agent 工程化（批 4）
 */

import { z } from 'zod';

// ─── 常量 ──────────────────────────────────────────────────────

export const TEACHING_DECISIONS = ['encourage', 'guide', 'train', 'defer'] as const;
export type TeachingDecision = (typeof TEACHING_DECISIONS)[number];

export const TASK_TYPES = ['rewrite', 'analyze', 'compare', 'generate'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const DIFFICULTY_LEVELS = ['easy', 'medium', 'hard'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

// 复用 editor-validator 的 9 个维度
export const TEACHER_DIMENSIONS = [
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
export type TeacherDimension = (typeof TEACHER_DIMENSIONS)[number];

// ─── Schema ────────────────────────────────────────────────────

const TrainingTaskSchema = z.object({
  target_syndrome_id: z.string().nullable().optional(),
  target_dimension: z.enum(TEACHER_DIMENSIONS).nullable().optional(),
  task_type: z.enum(TASK_TYPES),
  task_description: z.string().min(1),
  difficulty: z.enum(DIFFICULTY_LEVELS),
  evaluation_criteria: z.array(z.string().min(1)),
}).optional();

const TeacherSchema = z.object({
  teaching_decision: z.enum(TEACHING_DECISIONS),
  teaching_reason: z.string().min(1),
  natural_language: z.string().min(1),
  training_task: TrainingTaskSchema,
});

// ─── 类型导出 ──────────────────────────────────────────────────

export interface TrainingTask {
  target_syndrome_id?: string | null;
  target_dimension?: TeacherDimension | null;
  task_type: TaskType;
  task_description: string;
  difficulty: DifficultyLevel;
  evaluation_criteria: string[];
}

export interface TeacherResult {
  teaching_decision: TeachingDecision;
  teaching_reason: string;
  natural_language: string;
  training_task?: TrainingTask;
}

// ─── Schema 校验 ───────────────────────────────────────────────

export interface ValidationError {
  field: string;
  message: string;
}

export interface TeacherValidationResult {
  valid: boolean;
  errors: ValidationError[];
  data?: TeacherResult;
}

export function validateTeacherSchema(raw: unknown): TeacherValidationResult {
  const result = TeacherSchema.safeParse(raw);
  if (result.success) {
    return { valid: true, errors: [], data: result.data as TeacherResult };
  }

  const errors: ValidationError[] = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));

  return { valid: false, errors };
}

// ─── 业务一致性检查 ─────────────────────────────────────────────

/**
 * Teacher 判决词黑名单
 * 参考 editor-validator DANGEROUS_WORDS，针对 Teacher natural_language 反馈场景。
 * 这些词几乎只出现在"评判/命令"语境，与 Teacher"教练而非评判器"姿态冲突。
 */
const TEACHER_DANGEROUS_WORDS = [
  '应该', '必须', '务必', '应当', '你要',
  '需要修改', '需要重写', '需要调整', '需要增加', '需要删除', '需要补充',
  '重写', '不好', '失败', '糟糕', '拖沓', '平庸', '缺陷', '建议你',
  '修改成', '改成',
];

/**
 * 症候 ID 泄漏检测正则：P0 后跟 2 位数字（覆盖 P003-P099，当前症候 ID 范围 P003-P021）。
 * R7 修复：原 /P\d{2,3}/ 会误匹配"P10 章节"等自然语言；收紧为 /P0\d{2}/ 与 config/skill-ids.ts 的
 * SYNDROME_CODE_RE 一致，避免误报。
 * natural_language 中不应出现症候 ID，避免把技术层概念暴露给学员。
 */
const SYNDROME_ID_PATTERN = /P0\d{2}/;

/**
 * 检测 natural_language 中的判决词。返回命中的判决词数组（空 = 无命中）。
 */
export function detectTeacherVerdictWords(text: string): string[] {
  const hits: string[] = [];
  for (const word of TEACHER_DANGEROUS_WORDS) {
    if (text.includes(word)) {
      hits.push(word);
    }
  }
  return hits;
}

/**
 * 检测 natural_language 中的症候 ID 泄漏。返回命中的 ID 数组（空 = 无命中）。
 */
export function detectSyndromeIdLeak(text: string): string[] {
  const matches = text.match(SYNDROME_ID_PATTERN);
  return matches ? Array.from(matches) : [];
}

export interface ConsistencyViolation {
  rule: string;
  severity: 'warning' | 'error';
  message: string;
}

export interface ConsistencyResult {
  passed: boolean;
  violations: ConsistencyViolation[];
}

/**
 * 业务一致性检查：
 * - encourage/defer + training_task 存在 → warning（不阻塞）
 * - guide/train + training_task 缺失 → error（阻塞）
 * - natural_language 含判决词 → error（阻塞）
 * - natural_language 含症候 ID → error（阻塞）
 *
 * passed = 无 error 级违规（warning 不阻塞）
 */
export function checkTeacherConsistency(result: TeacherResult): ConsistencyResult {
  const violations: ConsistencyViolation[] = [];

  // 1. teaching_decision 与 training_task 一致性
  if (result.teaching_decision === 'encourage' || result.teaching_decision === 'defer') {
    if (result.training_task !== undefined) {
      violations.push({
        rule: 'NO_TASK_FOR_ENCOURAGE_DEFER',
        severity: 'warning',
        message: `${result.teaching_decision} 时不应有 training_task，但字段存在`,
      });
    }
  }

  if (result.teaching_decision === 'guide' || result.teaching_decision === 'train') {
    if (result.training_task === undefined) {
      violations.push({
        rule: 'TASK_REQUIRED_FOR_GUIDE_TRAIN',
        severity: 'error',
        message: `${result.teaching_decision} 时 training_task 必填，但字段缺失`,
      });
    }
  }

  // 2. natural_language 判决词检测
  const verdictHits = detectTeacherVerdictWords(result.natural_language);
  if (verdictHits.length > 0) {
    violations.push({
      rule: 'NO_VERDICT_WORDS',
      severity: 'error',
      message: `natural_language 含判决词: [${verdictHits.join(', ')}]`,
    });
  }

  // 3. natural_language 症候 ID 泄漏检测
  const syndromeHits = detectSyndromeIdLeak(result.natural_language);
  if (syndromeHits.length > 0) {
    violations.push({
      rule: 'NO_SYNDROME_ID_LEAK',
      severity: 'error',
      message: `natural_language 泄漏症候 ID: [${syndromeHits.join(', ')}]`,
    });
  }

  const hasError = violations.some(v => v.severity === 'error');
  return { passed: !hasError, violations };
}

// ─── 完整校验入口 ──────────────────────────────────────────────

export interface FullTeacherValidationResult {
  passed: boolean;
  schemaValidation: TeacherValidationResult;
  consistency: ConsistencyResult;
  data: TeacherResult | null;
}

/**
 * 完整校验：schema + 一致性。
 * passed = schemaValidation.valid && consistency.passed（无 error 级违规）
 */
export function validateTeacherOutput(raw: unknown): FullTeacherValidationResult {
  const schemaValidation = validateTeacherSchema(raw);

  if (!schemaValidation.valid || !schemaValidation.data) {
    return {
      passed: false,
      schemaValidation,
      consistency: { passed: true, violations: [] },
      data: null,
    };
  }

  const consistency = checkTeacherConsistency(schemaValidation.data);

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
export function formatTeacherErrors(result: FullTeacherValidationResult): string {
  const parts: string[] = [];

  if (!result.schemaValidation.valid) {
    parts.push(`[Schema 校验] ${result.schemaValidation.errors.length} 个错误:`);
    for (const e of result.schemaValidation.errors) {
      parts.push(`  - ${e.field}: ${e.message}`);
    }
  }

  if (!result.consistency.passed || result.consistency.violations.length > 0) {
    const errorCount = result.consistency.violations.filter(v => v.severity === 'error').length;
    const warningCount = result.consistency.violations.filter(v => v.severity === 'warning').length;
    parts.push(`[一致性] ${errorCount} 个 error, ${warningCount} 个 warning:`);
    for (const v of result.consistency.violations) {
      parts.push(`  - [${v.severity}] ${v.rule}: ${v.message}`);
    }
  }

  return parts.join('\n');
}

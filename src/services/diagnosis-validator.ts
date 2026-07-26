import { z } from 'zod';
import type { BeginnerLevel, DiagnosisResult, TeachingMode, TeachingPhase } from '../types/db';
import { SYNDROME_CODE_RE, ACTION_CODE_RE } from '../config/skill-ids';
import { DIAGNOSIS_LIMITS } from '@/config/shared-constants';

const VALID_SEVERITIES = ['L1', 'L2', 'L3'] as const;
const VALID_PHASES: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'];
const VALID_BEGINNER_LEVELS: BeginnerLevel[] = ['N0_ENGAGE', 'N1_ELEMENTS', 'N2_SCENE', 'N3_DIAGNOSE', 'N4_INDEPENDENT'];
const VALID_TEACHING_MODES: TeachingMode[] = ['socratic', 'mirror', 'conflict', 'direct'];

const SyndromeSchema = z.object({
  syndrome_id: z.string().min(1),
  name: z.string().min(1),
  severity: z.enum(VALID_SEVERITIES),
  evidence: z.array(z.string()),
  explanation: z.string().min(1),
  reader_impact: z.string().optional(),
});

const teachingPlanSchema = z.object({
  current_teaching_focus_id: z.string().optional().nullable(),
  focus_reason: z.string().optional().nullable(),
  next_step: z.string().optional().nullable(),
}).optional().nullable();

const DiagnosisSchema = z.object({
  syndromes: z.array(SyndromeSchema).min(1),
  suggested_actions: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  root_cause_analysis: z.string().optional().nullable(),
  next_focus: z.string().optional().nullable(),
  feedback_summary: z.string().optional().nullable(),
  suggested_phase: z.enum(VALID_PHASES as [string, ...string[]]).optional().nullable(),
  suggested_beginner_level: z.enum(VALID_BEGINNER_LEVELS as [string, ...string[]]).optional().nullable(),
  teaching_mode: z.enum(VALID_TEACHING_MODES as [string, ...string[]]).optional().nullable(),
  teaching_plan: teachingPlanSchema,
});

export interface ValidationError {
  field: string;
  message: string;
}

export interface DiagnosisValidationResult {
  valid: boolean;
  errors: ValidationError[];
  data?: z.infer<typeof DiagnosisSchema>;
}

export function validateDiagnosisSchema(raw: unknown): DiagnosisValidationResult {
  const result = DiagnosisSchema.safeParse(raw);
  if (result.success) {
    return { valid: true, errors: [], data: result.data };
  }

  const errors: ValidationError[] = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));

  return { valid: false, errors };
}

// T-052 设计说明：
// - V-01 (REWRITE_THRESHOLD) 与 V-02 (DECISION_RE) 保持「记录不拦截」模式：
//   V-01 正则不区分「连续改写」vs「教学解释长段」，全拦截会误伤正常教学输出
//   V-02 正则不区分「命令」vs「建议」，"你可以试着调整"会被误判为决策句
// - V-04 (sensei 档糖水词) 改真拦截：sensei 档定义就是严师风格，糖水词是合规违规
//   见 BLOCKING_FIX_TYPES 常量定义
const REWRITE_THRESHOLD = 80;
const SUGARY_WORDS = ['加油', '真棒', '你可以的', '已经很好了', '没关系', '别灰心', '继续努力'];
const DECISION_RE = /你(应该|务必|必须|要|可以试着)/;

// 真拦截类型集合：V-03 (代码泄漏) + V-04 (sensei 档糖水词)
// V-01/V-02 保持装饰品模式（仅记录到 fixes，不影响 valid 判定）
const BLOCKING_FIX_TYPES = new Set(['V-03', 'V-04']);

export interface NLValidationResult {
  valid: boolean;
  fixes: Array<{ type: string; original: string; replacement: string }>;
  cleaned: string;
}

export function validateNaturalLanguage(raw: string, attitude?: 'doubao' | 'yuesheng' | 'sensei'): NLValidationResult {
  const fixes: NLValidationResult['fixes'] = [];
  let cleaned = raw;

  const codeFix: Array<{ code: string }> = [];
  cleaned = cleaned.replace(SYNDROME_CODE_RE, (match) => {
    codeFix.push({ code: match });
    return `【症候】`;
  });
  cleaned = cleaned.replace(ACTION_CODE_RE, (match) => {
    codeFix.push({ code: match });
    return `【动作】`;
  });
  if (codeFix.length > 0) {
    const codes = codeFix.map(c => c.code).join(', ');
    fixes.push({ type: 'V-03', original: codes, replacement: '【症候】/【动作】' });
  }

  const paragraphs = cleaned.split('\n').filter(p => p.trim().length > 0);
  for (const para of paragraphs) {
    if (para.length > REWRITE_THRESHOLD && !para.includes('"') && !para.includes('「') && !para.includes('『')) {
      fixes.push({ type: 'V-01', original: para.slice(0, DIAGNOSIS_LIMITS.REWRITE_PREVIEW_LENGTH) + '...', replacement: '（检测到连续改写，已在日志中记录）' });
    }
  }

  // V-04: sensei 档禁止情绪词（doubao/yuesheng 档允许）— T-052 改真拦截
  if (attitude === 'sensei') {
    for (const word of SUGARY_WORDS) {
      if (cleaned.includes(word)) {
        fixes.push({ type: 'V-04', original: word, replacement: '（sensei 档禁止糖水词，已拦截）' });
      }
    }
  }

  // V-02: 决策句检测（保持装饰品，仅记录不拦截）
  const decisionMatch = cleaned.match(DECISION_RE);
  if (decisionMatch) {
    fixes.push({ type: 'V-02', original: decisionMatch[0], replacement: '（已记录）' });
  }

  // T-052: V-04 加入真拦截集合 BLOCKING_FIX_TYPES
  return { valid: !fixes.some(f => BLOCKING_FIX_TYPES.has(f.type)), fixes, cleaned };
}

export interface FullValidationResult {
  passed: boolean;
  displayContent: string;
  diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'> | null;
  jsonValidation: DiagnosisValidationResult;
  nlValidation: NLValidationResult;
}

export function validateDiagnosisOutput(
  displayContent: string,
  diagnosisJson: unknown,
  attitude?: 'doubao' | 'yuesheng' | 'sensei',
): FullValidationResult {
  const jsonValidation = validateDiagnosisSchema(diagnosisJson);
  const nlValidation = validateNaturalLanguage(displayContent, attitude);

  const passed = jsonValidation.valid && nlValidation.valid;

  let diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'> | null = null;
  if (jsonValidation.valid && jsonValidation.data) {
    // P2-v3 B3: teaching_plan 字段映射 + next_focus 兼容性回写（设计文档 5.8.4）
    // - current_teaching_focus_id / focus_reason 来自 teaching_plan 子对象
    // - next_focus 优先取原值；若为空且 teaching_plan.next_step 有值，则回写（保持 DB 历史展示一致性）
    const teachingPlan = jsonValidation.data.teaching_plan ?? null;
    const nextFocusFromPlan = teachingPlan?.next_step ?? null;
    const nextFocus = jsonValidation.data.next_focus ?? nextFocusFromPlan ?? null;

    diagnosis = {
      syndromes: jsonValidation.data.syndromes.map(s => ({
        syndrome_id: s.syndrome_id,
        name: s.name,
        severity: s.severity as 'L1' | 'L2' | 'L3',
        evidence: s.evidence,
        explanation: s.explanation,
        reader_impact: s.reader_impact ?? null,
      })),
      suggested_actions: jsonValidation.data.suggested_actions,
      confidence: jsonValidation.data.confidence,
      root_cause_analysis: jsonValidation.data.root_cause_analysis ?? null,
      next_focus: nextFocus,
      feedback_summary: jsonValidation.data.feedback_summary ?? null,
      suggested_phase: (jsonValidation.data.suggested_phase as TeachingPhase) ?? undefined,
      suggested_beginner_level: (jsonValidation.data.suggested_beginner_level as BeginnerLevel) ?? undefined,
      teaching_mode: (jsonValidation.data.teaching_mode as TeachingMode) ?? undefined,
      current_teaching_focus_id: teachingPlan?.current_teaching_focus_id ?? null,
      focus_reason: teachingPlan?.focus_reason ?? null,
    };
  }

  return {
    passed,
    displayContent: nlValidation.cleaned,
    diagnosis,
    jsonValidation,
    nlValidation,
  };
}

export function formatValidationErrors(result: FullValidationResult): string {
  const parts: string[] = [];
  if (!result.jsonValidation.valid) {
    parts.push(`[JSON 校验] ${result.jsonValidation.errors.length} 个错误:`);
    for (const e of result.jsonValidation.errors) {
      parts.push(`  - ${e.field}: ${e.message}`);
    }
  }
  if (!result.nlValidation.valid) {
    for (const fix of result.nlValidation.fixes) {
      if (fix.type === 'V-03') {
        parts.push(`[V-03 编号泄漏] 已替换: ${fix.original} → ${fix.replacement}`);
      }
    }
  }
  return parts.join('\n');
}

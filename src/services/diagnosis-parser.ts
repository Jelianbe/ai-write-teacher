import type { BeginnerLevel, DiagnosisResult, Severity, Syndrome, TeachingMode, TeachingPhase } from '../types/db';
import { parseJsonLenient } from './json-parser-utils';

/** 诊断块分隔符 */
export const DIAGNOSIS_START = '[YS_DIAGNOSIS]';
export const DIAGNOSIS_END = '[/YS_DIAGNOSIS]';

const VALID_SEVERITIES: Severity[] = ['L1', 'L2', 'L3'];
const VALID_PHASES: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'];
const VALID_BEGINNER_LEVELS: BeginnerLevel[] = ['N0_ENGAGE', 'N1_ELEMENTS', 'N2_SCENE', 'N3_DIAGNOSE', 'N4_INDEPENDENT'];
const VALID_TEACHING_MODES: TeachingMode[] = ['socratic', 'mirror', 'conflict', 'direct'];

export interface ParseResult {
  displayContent: string;
  diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'> | null;
}

/**
 * 从完整回复文本中提取诊断 JSON。
 * 纯函数，无副作用，不 throw。
 * - 无标记 → displayContent = 原文，diagnosis = null
 * - 标记不完整/JSON 不合法/校验失败 → 降级 + DEV warn
 */
export function parseDiagnosis(rawText: string): ParseResult {
  const startIndex = rawText.indexOf(DIAGNOSIS_START);
  if (startIndex === -1) {
    return { displayContent: rawText, diagnosis: null };
  }

  const displayContent = rawText.slice(0, startIndex).trimEnd();

  const endIndex = rawText.indexOf(
    DIAGNOSIS_END,
    startIndex + DIAGNOSIS_START.length,
  );
  if (endIndex === -1) {
    if (__DEV__) console.warn('[parseDiagnosis] 缺少结束标记 [/YS_DIAGNOSIS]');
    return { displayContent, diagnosis: null };
  }

  const jsonStr = rawText
    .slice(startIndex + DIAGNOSIS_START.length, endIndex)
    .trim();

  let parsed: unknown;
  try {
    parsed = parseJsonLenient(jsonStr);
  } catch (e) {
    if (__DEV__) console.warn('[parseDiagnosis] JSON 解析失败', e);
    return { displayContent, diagnosis: null };
  }

  const diagnosis = validateDiagnosis(parsed);
  if (!diagnosis) {
    if (__DEV__) console.warn('[parseDiagnosis] 字段校验失败');
    return { displayContent, diagnosis: null };
  }

  return { displayContent, diagnosis };
}

/**
 * 字段白名单校验。校验失败返回 null，不 throw。
 */
function validateDiagnosis(
  raw: unknown,
): Omit<DiagnosisResult, 'session_id' | 'message_id'> | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;

  // syndromes 必填，数组
  if (!Array.isArray(obj.syndromes)) return null;
  const syndromes: Syndrome[] = [];
  for (const s of obj.syndromes) {
    if (typeof s !== 'object' || s === null) return null;
    const so = s as Record<string, unknown>;
    if (typeof so.syndrome_id !== 'string') return null;
    if (typeof so.name !== 'string') return null;
    if (
      typeof so.severity !== 'string' ||
      !VALID_SEVERITIES.includes(so.severity as Severity)
    )
      return null;
    if (
      !Array.isArray(so.evidence) ||
      so.evidence.some((e) => typeof e !== 'string')
    )
      return null;
    if (typeof so.explanation !== 'string') return null;
    syndromes.push({
      syndrome_id: so.syndrome_id,
      name: so.name,
      severity: so.severity as Severity,
      evidence: so.evidence as string[],
      explanation: so.explanation,
    });
  }

  // suggested_actions 必填，string[]
  if (
    !Array.isArray(obj.suggested_actions) ||
    obj.suggested_actions.some((a) => typeof a !== 'string')
  )
    return null;
  const suggested_actions = obj.suggested_actions as string[];

  // confidence 必填，number 0-1
  if (
    typeof obj.confidence !== 'number' ||
    obj.confidence < 0 ||
    obj.confidence > 1
  )
    return null;

  // 可选字段
  const root_cause_analysis =
    obj.root_cause_analysis === undefined || obj.root_cause_analysis === null
      ? null
      : typeof obj.root_cause_analysis === 'string'
        ? obj.root_cause_analysis
        : null;
  const next_focus =
    obj.next_focus === undefined || obj.next_focus === null
      ? null
      : typeof obj.next_focus === 'string'
        ? obj.next_focus
        : null;
  const feedback_summary =
    obj.feedback_summary === undefined || obj.feedback_summary === null
      ? null
      : typeof obj.feedback_summary === 'string'
        ? obj.feedback_summary
        : null;
  const suggested_phase =
    typeof obj.suggested_phase === 'string' &&
    VALID_PHASES.includes(obj.suggested_phase as TeachingPhase)
      ? (obj.suggested_phase as TeachingPhase)
      : undefined;

  // DESIGN-002 B1: 解析 AI 输出的 suggested_beginner_level（N0-N4）
  // 仅做白名单校验，不做迁移合法性校验（属批次 3 phase-mapper-resolver 范畴）
  const suggested_beginner_level =
    typeof obj.suggested_beginner_level === 'string' &&
    VALID_BEGINNER_LEVELS.includes(obj.suggested_beginner_level as BeginnerLevel)
      ? (obj.suggested_beginner_level as BeginnerLevel)
      : undefined;

  const teaching_mode =
    typeof obj.teaching_mode === 'string' &&
    VALID_TEACHING_MODES.includes(obj.teaching_mode as TeachingMode)
      ? (obj.teaching_mode as TeachingMode)
      : undefined;

  // P2-v3 B3: 解析 teaching_plan 子块（设计文档 5.8.4 兼容性策略）
  // - teaching_plan 是可选子对象；缺失时 current_teaching_focus_id / focus_reason = null
  // - current_teaching_focus_id 不回退到 next_focus（自然语言无法解析 ID）
  // - 若 teaching_plan.next_step 有值且 next_focus 为空，回写 next_focus（保持 DB 历史展示一致性）
  const teachingPlanRaw = obj.teaching_plan;
  const teachingPlan =
    typeof teachingPlanRaw === 'object' && teachingPlanRaw !== null
      ? (teachingPlanRaw as Record<string, unknown>)
      : null;

  const current_teaching_focus_id =
    teachingPlan !== null &&
    typeof teachingPlan.current_teaching_focus_id === 'string'
      ? teachingPlan.current_teaching_focus_id
      : null;

  const focus_reason =
    teachingPlan !== null && typeof teachingPlan.focus_reason === 'string'
      ? teachingPlan.focus_reason
      : null;

  const teachingPlanNextStep =
    teachingPlan !== null && typeof teachingPlan.next_step === 'string'
      ? teachingPlan.next_step
      : null;

  // 兼容性策略（设计 5.8.4）：
  // - teaching_plan.next_step 有值时优先（结构化字段优先于自然语言 next_focus）
  // - teaching_plan.next_step 为 null 时回退到 next_focus（保持向后兼容）
  // - 两者都有且不一致时，以 teaching_plan.next_step 为准
  const finalNextFocus = teachingPlanNextStep ?? next_focus;

  return {
    syndromes,
    suggested_actions,
    confidence: obj.confidence,
    root_cause_analysis,
    next_focus: finalNextFocus,
    feedback_summary,
    suggested_phase,
    suggested_beginner_level,
    teaching_mode,
    current_teaching_focus_id,
    focus_reason,
  };
}

/**
 * 检查 fullContent 尾部是否匹配 [YS_DIAGNOSIS] 的某个前缀。
 * 返回匹配的前缀长度（0 = 不匹配，>0 = 可能正在到达）。
 * 用于流式拦截，防止分隔符跨 chunk 到达时误转发。
 */
export function getPendingMarkerPrefix(fullContent: string): number {
  const marker = DIAGNOSIS_START;
  // 从最长前缀开始检查（排除完整匹配，完整匹配应被 indexOf 捕获）
  for (let len = marker.length - 1; len > 0; len--) {
    const prefix = marker.slice(0, len);
    if (fullContent.endsWith(prefix)) {
      return len;
    }
  }
  return 0;
}

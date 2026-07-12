import type { DiagnosisResult, Severity, TeachingPhase } from '../types/db';

/**
 * validateAndBuildDiagnosis —— 不信任 AI 原始输出，字段白名单校验后再落库。
 * 复用旧项目思路：宁可丢弃脏字段，也不让坏数据进 DB。
 * 输入：解析器（标记法主路径 / FC 增强路径）产出的 raw 对象。
 * 输出：干净的 DiagnosisResult；无法修复的关键缺失则抛错，由上层走纯文本兜底。
 */

const VALID_SEVERITY: Severity[] = ['L1', 'L2', 'L3'];
const VALID_PHASE: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP'];

export function validateAndBuildDiagnosis(
  raw: unknown,
  ctx: { session_id: string; message_id: string },
): DiagnosisResult {
  const obj = (raw ?? {}) as Record<string, unknown>;

  const rawSyndromes = Array.isArray(obj.syndromes) ? obj.syndromes : [];
  const syndromes = rawSyndromes
    .map((s) => {
      const it = (s ?? {}) as Record<string, unknown>;
      const severity = VALID_SEVERITY.includes(it.severity as Severity)
        ? (it.severity as Severity)
        : 'L2';
      return {
        syndrome_id: str(it.syndrome_id),
        name: str(it.name),
        severity,
        evidence: Array.isArray(it.evidence) ? it.evidence.map(str).filter(Boolean) : [],
        explanation: str(it.explanation),
      };
    })
    .filter((s) => s.syndrome_id !== '' && s.name !== '');

  if (syndromes.length === 0) {
    throw new Error('[diagnosis] 无有效症候，走纯文本兜底');
  }

  const suggested_actions = Array.isArray(obj.suggested_actions)
    ? obj.suggested_actions.map(str).filter(Boolean)
    : [];

  const suggested_phase = VALID_PHASE.includes(obj.suggested_phase as TeachingPhase)
    ? (obj.suggested_phase as TeachingPhase)
    : undefined;

  let confidence = Number(obj.confidence);
  if (!Number.isFinite(confidence)) confidence = 0;
  confidence = Math.min(1, Math.max(0, confidence));

  return {
    session_id: ctx.session_id,
    message_id: ctx.message_id,
    syndromes,
    suggested_actions,
    root_cause_analysis: obj.root_cause_analysis ? str(obj.root_cause_analysis) : null,
    next_focus: obj.next_focus ? str(obj.next_focus) : null,
    confidence,
    suggested_phase,
  };
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v == null ? '' : String(v);
}

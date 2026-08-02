/**
 * 消息卡片服务 — 确定性触发机制
 *
 * 解决 AUDIT-REF-5：卡片触发不再依赖 AI 自然语言输出中的标记，
 * 而是由系统事件确定性地插入消息卡片到消息流中。
 *
 * 支持的事件 → 卡片映射：
 * - 诊断完成 → diagnosis_result 卡片
 * - 阶段变更 → phase_upgrade 卡片
 * - 引用变更 → reference_change 卡片
 */

import { addMessage } from '@/db/dao/basic-dao';
import type { MessageType, TeachingPhase, Severity, TeacherSuggestion } from '@/types/db';
import type { SyndromeEvaluationDetail } from '@/types/display';

// ─── 卡片 Payload 类型定义 ───

export interface DiagnosisResultCardPayload {
  syndromeCount: number;
  syndromes: Array<{
    syndrome_id: string;
    name: string;
    severity: Severity;
    evidence_count: number;
  }>;
  suggestedActions: string[];
  confidence: number;
  diagnosisId: string;
}

export interface PhaseUpgradeCardPayload {
  from: TeachingPhase;
  to: TeachingPhase;
  reason?: string;
}

export interface ReferenceChangeCardPayload {
  action: 'set_primary' | 'add' | 'remove';
  refType: string;
  refTitle: string;
}

// ─── 核心插入函数 ───

/**
 * 诊断完成后，确定性插入诊断结果卡片
 * 在 commitDiagnosisWithHistory 成功后调用
 */
export async function insertDiagnosisResultCard(
  sessionId: string,
  payload: DiagnosisResultCardPayload,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'system',
    JSON.stringify(payload),
    'diagnosis_result' as MessageType,
  );
  return messageId;
}

/**
 * 阶段变更时，确定性插入阶段升级卡片
 */
export async function insertPhaseUpgradeCard(
  sessionId: string,
  payload: PhaseUpgradeCardPayload,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'system',
    JSON.stringify(payload),
    'phase_upgrade' as MessageType,
  );
  return messageId;
}

/**
 * 引用变更时，确定性插入引用变更卡片
 */
export async function insertReferenceChangeCard(
  sessionId: string,
  payload: ReferenceChangeCardPayload,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'system',
    JSON.stringify(payload),
    'reference_change' as MessageType,
  );
  return messageId;
}

// ─── 补充卡片类型 ───

export interface PartialAgreementCardPayload {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
}

export interface PhaseSummaryCardPayload {
  result: 'passed' | 'partial' | 'failed';
  resolvedSyndromeCount: number;
  trainingCount: number;
  trend: 'improving' | 'stable' | 'worsening';
  syndromeChanges: SyndromeEvaluationDetail[];
}

export interface DiagnosisFailedCardPayload {
  failureCount: number;
}

/**
 * 部分认同时，插入部分认同卡片
 */
export async function insertPartialAgreementCard(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'assistant',
    JSON.stringify({ syndromeId, syndromeName, severity }),
    'partial_agreement' as MessageType,
  );
  return messageId;
}

/**
 * 阶段总结时，插入阶段总结卡片
 */
export async function insertPhaseSummaryCard(
  sessionId: string,
  payload: PhaseSummaryCardPayload,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'assistant',
    JSON.stringify(payload),
    'phase_summary' as MessageType,
  );
  return messageId;
}

/**
 * 诊断失败时，插入诊断失败卡片
 */
export async function insertDiagnosisFailedCard(
  sessionId: string,
  failureCount: number,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'assistant',
    JSON.stringify({ failureCount }),
    'diagnosis_failed' as MessageType,
  );
  return messageId;
}

/**
 * 插入隐式用户消息（系统代为表达学员意图，如「已确认诊断」）
 */
export async function insertImplicitUserMessage(
  sessionId: string,
  text: string,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'user',
    `（${text}）`,
    'chat' as MessageType,
  );
  return messageId;
}

// ─── Teacher 教学建议卡片 ──────────────────────────────────────

/**
 * Teacher 教学建议卡片 Payload。
 * 显示症候名称而非代号，包含开始练习/跳过此建议/查看详情三按钮。
 */
export interface TeacherSuggestionCardPayload {
  /** teacher_suggestion 表行 ID，用于跳过/开始练习时定位 */
  suggestionId: string;
  /** 症候名称（用户可见，非代号）；无对应症候（如维度级训练）时为空字符串 */
  syndromeName: string;
  /** 症候代号（P003 等），用于查看详情跳转；无则空 */
  syndromeId: string;
  /** 训练任务描述（展示给用户） */
  taskDescription: string;
  /** 难度：easy/medium/hard */
  difficulty: TeacherSuggestion['difficulty'];
  /** 任务类型：rewrite/analyze/compare/generate */
  taskType: TeacherSuggestion['task_type'];
  /** 来源：editor/diagnosis（仅调试用，可省略展示） */
  source: TeacherSuggestion['source'];
}

/**
 * 写入 teacher_suggestion DB 记录后，向消息流插入一张可交互的教学建议卡片。
 * 卡片三按钮：开始练习 / 跳过此建议 / 查看详情。
 */
export async function insertTeacherSuggestionCard(
  sessionId: string,
  payload: TeacherSuggestionCardPayload,
): Promise<string> {
  const messageId = await addMessage(
    sessionId,
    'system',
    JSON.stringify(payload),
    'teacher_suggestion' as MessageType,
  );
  return messageId;
}

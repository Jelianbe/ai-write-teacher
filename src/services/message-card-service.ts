import { addMessage } from '@/db/dao/basic-dao';
import type { TeachingPhase, Severity } from '@/types/db';

/**
 * 消息卡片服务
 * 负责将各种卡片消息插入数据库，供 MessageBubble 渲染
 */

/**
 * 插入阶段升级卡片
 */
export async function insertPhaseUpgradeCard(
  sessionId: string,
  fromPhase: TeachingPhase,
  toPhase: TeachingPhase,
): Promise<string> {
  const payload = JSON.stringify({ from: fromPhase, to: toPhase });
  return addMessage(sessionId, 'assistant', payload, 'phase_upgrade');
}

/**
 * 插入部分认同卡片
 */
export async function insertPartialAgreementCard(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
): Promise<string> {
  const payload = JSON.stringify({ syndromeId, syndromeName, severity });
  return addMessage(sessionId, 'assistant', payload, 'partial_agreement');
}

/**
 * 插入阶段总结卡片
 */
export async function insertPhaseSummaryCard(
  sessionId: string,
  data: {
    result: 'passed' | 'partial' | 'failed';
    resolvedSyndromeCount: number;
    trainingCount: number;
    trend: 'improving' | 'stable' | 'worsening';
    syndromeChanges: any[];
  },
): Promise<string> {
  const payload = JSON.stringify(data);
  return addMessage(sessionId, 'assistant', payload, 'phase_summary');
}

/**
 * 插入诊断失败卡片
 */
export async function insertDiagnosisFailedCard(
  sessionId: string,
  failureCount: number,
): Promise<string> {
  const payload = JSON.stringify({ failureCount });
  return addMessage(sessionId, 'assistant', payload, 'diagnosis_failed');
}

/**
 * 插入隐式用户消息（用于卡片操作后的系统消息）
 */
export async function insertImplicitUserMessage(
  sessionId: string,
  action: string,
): Promise<string> {
  return addMessage(sessionId, 'user', `（${action}）`, 'chat');
}
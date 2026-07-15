import { addMessage } from '@/db/dao/basic-dao';
import type { TeachingPhase, Severity } from '@/types/db';
import type { SyndromeEvaluationDetail } from '@/types/display';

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
  try {
    const payload = JSON.stringify({ from: fromPhase, to: toPhase });
    return await addMessage(sessionId, 'assistant', payload, 'phase_upgrade');
  } catch (error) {
    console.error('[message-card-service] insertPhaseUpgradeCard 失败:', error);
    throw error;
  }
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
  try {
    const payload = JSON.stringify({ syndromeId, syndromeName, severity });
    return await addMessage(sessionId, 'assistant', payload, 'partial_agreement');
  } catch (error) {
    console.error('[message-card-service] insertPartialAgreementCard 失败:', error);
    throw error;
  }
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
    syndromeChanges: SyndromeEvaluationDetail[];
  },
): Promise<string> {
  try {
    const payload = JSON.stringify(data);
    return await addMessage(sessionId, 'assistant', payload, 'phase_summary');
  } catch (error) {
    console.error('[message-card-service] insertPhaseSummaryCard 失败:', error);
    throw error;
  }
}

/**
 * 插入诊断失败卡片
 */
export async function insertDiagnosisFailedCard(
  sessionId: string,
  failureCount: number,
): Promise<string> {
  try {
    const payload = JSON.stringify({ failureCount });
    return await addMessage(sessionId, 'assistant', payload, 'diagnosis_failed');
  } catch (error) {
    console.error('[message-card-service] insertDiagnosisFailedCard 失败:', error);
    throw error;
  }
}

/**
 * 插入隐式用户消息（用于卡片操作后的系统消息）
 */
export async function insertImplicitUserMessage(
  sessionId: string,
  action: string,
): Promise<string> {
  try {
    return await addMessage(sessionId, 'user', `（${action}）`, 'chat');
  } catch (error) {
    console.error('[message-card-service] insertImplicitUserMessage 失败:', error);
    throw error;
  }
}

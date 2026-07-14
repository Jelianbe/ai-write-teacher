import { streamChat, type ChatMessage } from './llm-client';
import { buildSystemPrompt } from './skill-dispatcher';
import {
  parseDiagnosis,
  DIAGNOSIS_START,
  getPendingMarkerPrefix,
} from './diagnosis-parser';
import {
  addMessage,
  listMessages,
  createBlankSession,
  listSessions,
} from '../db/dao/basic-dao';
import { getTeachingState, persistAttitudeTx, updateSubphase } from '../db/dao/teaching-state-dao';
import { commitDiagnosis, listActiveProblems, getAllDiagnoses, confirmDiagnosis as daoConfirmDiagnosis, disputeDiagnosis as daoDisputeDiagnosis } from '../db/dao/diagnosis-dao';
import { buildStudentContext } from './student-profile';
import { appendTeachingHistory } from '../db/dao/student-model-dao';
import { processNewDiagnosis, buildSchedulingText } from './syndrome-scheduler';
import { validateDiagnosisOutput, formatValidationErrors } from './diagnosis-validator';
import { useChatStore } from '../store/chat-store';
import type { AttitudeLevel, Message, Severity, TeachingPhase, TeachingSubphase } from '../types/db';
import type { TeachingState } from '../types/profile';

export interface SendMessageCallbacks {
  onStream: (delta: string) => void;
  onComplete: (fullContent: string, messageId: string) => Promise<void> | void;
  onError: (error: string) => void;
}

export interface SendMessageOptions {
  phase: TeachingPhase;
  attitude: AttitudeLevel;
  abortSignal?: AbortSignal;
}

/**
 * 取或建默认会话。
 * 优先复用最近会话（按 updated_at DESC），空则新建空白会话。
 */
export async function initSession(): Promise<string> {
  const sessions = await listSessions();
  if (sessions.length > 0) {
    return sessions[0].id;
  }
  return createBlankSession();
}

/**
 * 加载会话的态度状态（供 chat-store initSession 调用）。
 * teaching_state 不存在或字段为 NULL 时取默认值。
 */
export async function loadAttitudeState(
  sessionId: string,
): Promise<{ attitude: AttitudeLevel; phase: TeachingPhase }> {
  const ts = await getTeachingState(sessionId);
  return {
    attitude: ts?.attitude_level ?? 'doubao',
    phase: ts?.current_phase ?? 'P0_ENGAGE',
  };
}

/**
 * 持久化态度切换（供 chat-store setAttitude 调用）。
 * 委托 persistAttitudeTx 事务：同时更新 teaching_state.attitude_level 和
 * student_model.attitude_preference，student_model 不存在时自动创建，任一失败整体回滚。
 */
export async function persistAttitude(
  sessionId: string,
  attitude: AttitudeLevel,
): Promise<void> {
  await persistAttitudeTx(sessionId, attitude);
}

/**
 * 发送消息并接收流式回复。
 *
 * 流程：
 * 1. addMessage 写入用户消息（内部事务已更新 session.preview + updated_at）
 * 2. listMessages 获取历史（已含刚写入的 user 消息）
 * 3. buildSystemPrompt 拼接 skill 内容作为 system message
 * 4. 跨轮次诊断锁定注入（若有活跃症候，追加独立 system message）
 * 5. streamChat 流式调用，拦截 [YS_DIAGNOSIS] 标记后的内容不转发给 onStream
 * 6. parseDiagnosis 解析完整文本 → addMessage(清理后内容) → commitDiagnosis(若有诊断)
 *
 * 错误处理：任何步骤失败都走 callbacks.onError，不写入部分内容到 DB。
 * 诊断写入失败不阻断消息存储（消息已在 DB，诊断可后续补）。
 */
export async function sendMessage(
  sessionId: string,
  content: string,
  callbacks: SendMessageCallbacks,
  options: SendMessageOptions,
): Promise<void> {
  try {
    // 1. 写入用户消息
    await addMessage(sessionId, 'user', content);

    // 2. 获取历史消息（已含 user）
    const history = await listMessages(sessionId);

    // 2.5 获取活跃症候（用于跨轮次上下文注入）
    const activeProblems = await listActiveProblems(sessionId);

    // 3. 拼接 system prompt
    const systemPrompt = buildSystemPrompt(options.phase, options.attitude);

    // __DEV__ 插桩：供 DoD #2 + #8 验证（logcat 检查 5 core + attitude skill 内容）
    if (__DEV__) {
      console.log('[SystemPrompt]', systemPrompt);
    }

    // 4. 构建 LLM messages
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    // 4.1 学员画像注入（跨会话上下文）
    const { text: profileText } = await buildStudentContext(sessionId);
    if (profileText) {
      messages.push({
        role: 'system',
        content: profileText,
      });
      if (__DEV__) {
        console.log('[StudentProfile] 画像已注入', profileText.split('\n').length, '行');
      }
    }

    // 4.2 跨轮次诊断锁定注入（若有活跃症候）
    if (activeProblems.length > 0) {
      messages.push({
        role: 'system',
        content: formatActiveProblemsDiagnosisOnly(activeProblems),
      });
      if (__DEV__) {
        console.log(
          '[DiagnosisContext] 注入活跃症候',
          activeProblems.length,
          '条',
        );
      }
    }

    // 4.3 FSRS 复习调度注入
    try {
      const syndromeNameMap: Record<string, string> = {};
      for (const p of activeProblems) {
        syndromeNameMap[p.syndrome_id] = p.syndrome_name;
      }
      const schedulingText = await buildSchedulingText(syndromeNameMap);
      if (schedulingText) {
        messages.push({
          role: 'system',
          content: schedulingText,
        });
        if (__DEV__) {
          console.log('[FSRS] 复习调度已注入');
        }
      }
    } catch (e) {
      if (__DEV__) console.warn('[FSRS] 调度注入失败', e);
    }

    messages.push(
      ...history.map((m) => ({ role: m.role, content: m.content })),
    );

    // 5. 流式调用 + 拦截诊断块
    let fullContent = '';
    let inDiagnosisBlock = false;
    let displayLength = 0; // 已转发给 onStream 的字符数

    await streamChat(messages, (response) => {
      if (response.isDone) return;
      if (!response.content) return;

      fullContent += response.content;

      if (inDiagnosisBlock) return;

      const markerIndex = fullContent.indexOf(DIAGNOSIS_START);
      if (markerIndex !== -1) {
        const newDisplay = fullContent.slice(displayLength, markerIndex);
        if (newDisplay) callbacks.onStream(newDisplay);
        displayLength = markerIndex;
        inDiagnosisBlock = true;
        return;
      }

      const pendingLen = getPendingMarkerPrefix(fullContent);
      const safeEnd =
        pendingLen > 0 ? fullContent.length - pendingLen : fullContent.length;
      if (safeEnd > displayLength) {
        const newDisplay = fullContent.slice(displayLength, safeEnd);
        if (newDisplay) callbacks.onStream(newDisplay);
        displayLength = safeEnd;
      }
    }, options.abortSignal);

    // 6. 解析 + 第二层后置校验
    const { displayContent: rawDisplay, diagnosis: rawDiagnosis } = parseDiagnosis(fullContent);

    // 第二层校验（JSON schema + V-03 编号泄漏 + V-01/V-02/V-04）
    let displayContent = rawDisplay;
    let diagnosis = rawDiagnosis;
    if (rawDiagnosis) {
      const validation = validateDiagnosisOutput(
        rawDisplay,
        JSON.parse(
          fullContent.slice(
            fullContent.indexOf('[YS_DIAGNOSIS]') + '[YS_DIAGNOSIS]'.length,
            fullContent.indexOf('[/YS_DIAGNOSIS]'),
          ).trim(),
        ),
      );
      displayContent = validation.displayContent;
      diagnosis = validation.diagnosis;

      if (!validation.passed && __DEV__) {
        console.warn('[Validator] 校验未通过:\n', formatValidationErrors(validation));
      }
    }

    if (displayContent.trim()) {
      const messageId = await addMessage(
        sessionId,
        'assistant',
        displayContent,
      );

      // 诊断写入（不阻断消息存储）
      if (diagnosis) {
            try {
              await commitDiagnosis({
                ...diagnosis,
                session_id: sessionId,
                message_id: messageId,
              });
              if (__DEV__) {
                console.log(
                  '[commitDiagnosis] 诊断已写入',
                  diagnosis.syndromes.length,
                  '条症候',
                );
              }

              const maxSeverity = diagnosis.syndromes.reduce<import('../types/db').Severity>((max, s) => {
                const order: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
                return order[s.severity] > order[max] ? s.severity : max;
              }, 'L1' as import('../types/db').Severity);

              // 计算效果：对比上次同症候的严重度
              let effectiveness: 'improved' | 'no_change' | 'worsened' | undefined;
              if (diagnosis.syndromes.length > 0) {
                const pastEntries = await getAllDiagnoses();
                const syndromeIds = diagnosis.syndromes.map(s => s.syndrome_id);
                for (const sid of syndromeIds) {
                  const sameSyndrome = pastEntries
                    .filter(e => e.syndromeId === sid)
                    .sort((a, b) => b.timestamp - a.timestamp);
                  if (sameSyndrome.length >= 2) {
                    const prev = sameSyndrome[1].severity;
                    const curr = sameSyndrome[0].severity;
                    const order: Record<string, number> = { L1: 1, L2: 2, L3: 3 };
                    if (order[curr] < order[prev]) { effectiveness = 'improved'; break; }
                    if (order[curr] > order[prev]) { effectiveness = 'worsened'; break; }
                  }
                }
              }

              try {
                const historyRecord: Record<string, unknown> = {
                  type: 'diagnosis',
                  syndromes: diagnosis.syndromes.map(s => s.syndrome_id),
                  maxSeverity,
                  timestamp: Math.floor(Date.now() / 1000),
                  sessionId,
                };
                if (diagnosis.teaching_mode) {
                  historyRecord.teaching_mode = diagnosis.teaching_mode;
                } else {
                  historyRecord.teaching_mode = 'socratic'; // F6 fallback: AI 未输出时默认苏格拉底式
                }
                if (effectiveness) {
                  historyRecord.effectiveness = effectiveness;
                }
                await appendTeachingHistory(sessionId, historyRecord);
                if (__DEV__) {
                  console.log('[TeachingHistory] 教学历史已写入',
                    diagnosis.teaching_mode ? `模式:${diagnosis.teaching_mode}` : '',
                    effectiveness ? `效果:${effectiveness}` : '',
                  );
                }
              } catch (e) {
                if (__DEV__) console.warn('[TeachingHistory] 写入失败', e);
              }

              // FSRS 卡片更新
              try {
                await processNewDiagnosis(
                  diagnosis.syndromes.map(s => ({ syndromeId: s.syndrome_id, severity: s.severity }))
                );
                if (__DEV__) {
                  console.log('[FSRS] 卡片状态已更新');
                }
              } catch (e) {
                if (__DEV__) console.warn('[FSRS] 卡片更新失败', e);
              }
            } catch (e) {
              if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
            }
          }

          const trainingResult = parseTrainingResult(displayContent);
          if (trainingResult && useChatStore.getState().currentSubphase === 'FEEDBACK') {
            useChatStore.getState().setTrainingResult(trainingResult);
          }

        await callbacks.onComplete(displayContent, messageId);
    } else {
      callbacks.onError('AI 返回为空');
    }
  } catch (e) {
    callbacks.onError(e instanceof Error ? e.message : '发送失败');
  }
}

/** 构建已锁定症候的 system prompt 上下文（学员未确认，仅做自然语言讨论） */
function formatActiveProblemsDiagnosisOnly(
  problems: Array<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
  }>,
): string {
  const lines = problems.map(
    (p) => `- ${p.syndrome_name} (${p.severity === 'L3' ? '较明显' : p.severity === 'L2' ? '存在' : '轻微'})`,
  );
  return `# 已观察到的特征（学员尚未确认，仅做自然语言讨论，不进入训练模式）\n\n以下是你之前识别出的文本特征，但尚未得到学员确认。本轮对话不做任何训练，仅围绕这些特征做自然语言讨论：\n\n${lines.join('\n')}`;
}

/** 加载会话的消息历史 */
export async function loadMessages(sessionId: string): Promise<Message[]> {
  return listMessages(sessionId);
}

export async function loadSubphase(sessionId: string): Promise<TeachingSubphase | null> {
  const ts = await getTeachingState(sessionId);
  const subphase = ts?.current_subphase;
  if (!subphase) return null;
  if (subphase === 'DIAGNOSIS' || subphase === 'PRACTICE' || subphase === 'FEEDBACK') {
    return subphase;
  }
  return null;
}

export async function setSubphase(sessionId: string, subphase: TeachingSubphase | null): Promise<void> {
  await updateSubphase(sessionId, subphase);
}

// ========== P0-1: 诊断确认/质疑方法 ==========

/**
 * 确认诊断
 * 调用 diagnosis-dao.confirmDiagnosis，更新 active_problem 状态
 */
export async function confirmDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
  level: 'confirmed' | 'partial' = 'confirmed',
): Promise<void> {
  await daoConfirmDiagnosis(sessionId, syndromeId, syndromeName, severity);
  // 如果是部分认同，额外记录到 teaching_history
  if (level === 'partial') {
    await appendTeachingHistory(sessionId, {
      type: 'confirmation',
      syndromes: [syndromeId],
      syndromeName,
      severity,
      action: 'partial_confirmed',
      timestamp: Math.floor(Date.now() / 1000),
      sessionId,
    });
  }
}

/**
 * 质疑诊断
 * 调用 diagnosis-dao.disputeDiagnosis，标记症候为 resolved
 */
export async function disputeDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
): Promise<void> {
  await daoDisputeDiagnosis(sessionId, syndromeId, syndromeName);
}

// ========== P0-2: 训练结果解析 ==========

const TRAINING_RESULT_PATTERNS = {
  passed: ['达标', '通过', '很好', '完成', '成功'],
  partial: ['部分达标', '部分正确', '方向对了', '还需要'],
  failed: ['未达标', '未通过', '需要重新', '不太对'],
};

/**
 * 从AI回复中解析训练结果
 */
export function parseTrainingResult(content: string): 'passed' | 'partial' | 'failed' | null {
  // 优先匹配精确短语
  if (content.includes('部分达标')) return 'partial';
  if (content.includes('未达标')) return 'failed';
  if (content.includes('达标')) return 'passed';

  // 其次匹配关键词
  for (const [result, keywords] of Object.entries(TRAINING_RESULT_PATTERNS)) {
    for (const kw of keywords) {
      if (content.includes(kw)) {
        return result as 'passed' | 'partial' | 'failed';
      }
    }
  }

  return null;
}

// ========== P0-3: 症候教学状态加载 ==========

/**
 * 加载症候教学状态
 * 调用 student-profile.buildStudentContext，提取 teachingState
 */
export async function loadSyndromeTeachingStates(
  sessionId: string,
): Promise<Record<string, TeachingState>> {
  const { profile } = await buildStudentContext(sessionId);
  const result: Record<string, TeachingState> = {};
  for (const [id, agg] of Object.entries(profile.syndromeProfile)) {
    result[id] = agg.teachingState;
  }
  return result;
}

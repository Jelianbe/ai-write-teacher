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
import { commitDiagnosis, listActiveProblems } from '../db/dao/diagnosis-dao';
import type { AttitudeLevel, Message, Severity, TeachingPhase, TeachingSubphase } from '../types/db';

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

    // 4.1 跨轮次诊断锁定注入（若有活跃症候）
    const activeProblems = await listActiveProblems(sessionId);
    if (activeProblems.length > 0) {
      messages.push({
        role: 'system',
        content: formatActiveProblems(activeProblems),
      });
      if (__DEV__) {
        console.log(
          '[DiagnosisContext] 注入活跃症候',
          activeProblems.length,
          '条',
        );
      }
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

    // 6. 解析 + 写入
    const { displayContent, diagnosis } = parseDiagnosis(fullContent);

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
            } catch (e) {
              if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
            }
          }

          await callbacks.onComplete(displayContent, messageId);
    } else {
      callbacks.onError('AI 返回为空');
    }
  } catch (e) {
    callbacks.onError(e instanceof Error ? e.message : '发送失败');
  }
}

/**
 * 格式化活跃症候为 system prompt 上下文（跨轮次诊断锁定）。
 * 内部编号只在 system prompt 中，用户不可见（V-03 合规）。
 */
function formatActiveProblems(
  problems: Array<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
  }>,
): string {
  const lines = problems.map(
    (p) => `- [${p.syndrome_id}] ${p.syndrome_name} (${p.severity})`,
  );
  return `# 已锁定诊断（跨轮次上下文，内部使用，不可对用户暴露编号）\n\n以下是你之前已诊断出的活跃症候，本轮对话请围绕这些症候继续教学（训练/验证进步），不要重新诊断：\n\n${lines.join('\n')}`;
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

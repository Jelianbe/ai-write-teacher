import { streamChat, type ChatMessage } from './llm-client';
import { buildSystemPrompt } from './skill-dispatcher';
import {
  addMessage,
  listMessages,
  createBlankSession,
  listSessions,
} from '../db/dao/basic-dao';
import { getTeachingState, persistAttitudeTx } from '../db/dao/teaching-state-dao';
import type { AttitudeLevel, Message, TeachingPhase } from '../types/db';

export interface SendMessageCallbacks {
  onStream: (delta: string) => void;
  onComplete: (fullContent: string) => Promise<void> | void;
  onError: (error: string) => void;
}

export interface SendMessageOptions {
  phase: TeachingPhase;
  attitude: AttitudeLevel;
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
 * 4. streamChat 流式调用，回调累加内容
 * 5. addMessage 写入 AI 完整回复
 *
 * 错误处理：任何步骤失败都走 callbacks.onError，不写入部分内容到 DB。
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

    // 4. 构建 LLM messages（不重复追加 user）
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];

    // 5. 流式调用
    let fullContent = '';
    await streamChat(messages, (response) => {
      if (response.isDone) return;
      if (response.content) {
        fullContent += response.content;
        callbacks.onStream(response.content);
      }
    });

    // 6. 写入 AI 消息
    if (fullContent.trim()) {
      await addMessage(sessionId, 'assistant', fullContent);
      await callbacks.onComplete(fullContent);
    } else {
      callbacks.onError('AI 返回为空');
    }
  } catch (e) {
    callbacks.onError(e instanceof Error ? e.message : '发送失败');
  }
}

/** 加载会话的消息历史 */
export async function loadMessages(sessionId: string): Promise<Message[]> {
  return listMessages(sessionId);
}

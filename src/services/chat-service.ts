import { streamChat, type ChatMessage } from './llm-client';
import {
  addMessage,
  listMessages,
  createBlankSession,
  listSessions,
} from '../db/dao/basic-dao';
import type { Message } from '../types/db';

/** 硬编码 system prompt（Task 1.2 会替换为 Skill 系统拼接） */
const SYSTEM_PROMPT = '你是月笙写作教练，帮助用户提升写作能力。';

export interface SendMessageCallbacks {
  onStream: (delta: string) => void;
  onComplete: (fullContent: string) => Promise<void> | void;
  onError: (error: string) => void;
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
 * 发送消息并接收流式回复。
 *
 * 流程：
 * 1. addMessage 写入用户消息（内部事务已更新 session.preview + updated_at）
 * 2. listMessages 获取历史（已含刚写入的 user 消息）
 * 3. 构建 LLM messages 数组（system + history，不重复追加 user）
 * 4. streamChat 流式调用，回调累加内容
 * 5. addMessage 写入 AI 完整回复
 *
 * 错误处理：任何步骤失败都走 callbacks.onError，不写入部分内容到 DB。
 */
export async function sendMessage(
  sessionId: string,
  content: string,
  callbacks: SendMessageCallbacks,
): Promise<void> {
  try {
    // 1. 写入用户消息
    await addMessage(sessionId, 'user', content);

    // 2. 获取历史消息（已含 user）
    const history = await listMessages(sessionId);

    // 3. 构建 LLM messages（不重复追加 user）
    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map((m) => ({ role: m.role, content: m.content })),
    ];

    // 4. 流式调用
    let fullContent = '';
    await streamChat(messages, (response) => {
      if (response.isDone) return;
      if (response.content) {
        fullContent += response.content;
        callbacks.onStream(response.content);
      }
    });

    // 5. 写入 AI 消息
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

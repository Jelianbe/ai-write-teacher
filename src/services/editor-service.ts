/**
 * Editor Service
 *
 * 封装 Editor Agent 调用：用 streamChat 调 editor-observation skill，
 * 流式拦截 [YS_EDITOR] 块（不转发给用户），结束后 parseEditorObservation
 * + validateEditorOutput 做完整校验。
 *
 * 设计: 严格降级——任何失败点（API 错误/解析失败/校验失败）都不 throw，
 * 调用方拿到 displayContent 即可作为最终回复使用。
 *
 * 来源: P4-007 批 2 —— Editor 路由接入主流程
 */

import { streamChat, type ChatMessage } from './llm-client';
import {
  parseEditorObservation,
  getEditorPendingMarkerPrefix,
  EDITOR_START,
} from './editor-parser';
import { validateEditorOutput } from './editor-validator';
import type { EditorResult } from './editor-validator';
import { content as editorContent } from '@/assets/skills/editor-observation';

export interface EditorStreamResult {
  displayContent: string;
  observation: EditorResult | null;
}

/**
 * 调用 Editor Agent 对文本做叙事层编辑观察。
 *
 * @param text 待观察的章节内容
 * @param onStream 流式回调（收到的是去除 [YS_EDITOR] 块的自然语言部分）
 * @param abortSignal 可选的中断信号
 * @returns displayContent = 自然语言部分；observation = 校验通过的 EditorResult 或 null
 *
 * 失败处理（不 throw）：
 * - API 错误（streamChat 抛错）→ 返回兜底文案 displayContent，observation = null
 * - 解析失败 → 返回去标记原文 displayContent，observation = null + DEV warn
 * - 校验失败 → 同解析失败
 */
export async function callEditorStream(
  text: string,
  onStream: (delta: string) => void,
  abortSignal?: AbortSignal,
): Promise<EditorStreamResult> {
  try {
    const systemPrompt = editorContent;
    const userPrompt = `请对以下小说文本做编辑观察，输出 [YS_EDITOR] JSON。\n\n## 待观察文本\n\n${text}`;
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    // 流式拦截：与 chat-service 中 [YS_DIAGNOSIS] 拦截模式一致
    let fullContent = '';
    let inEditorBlock = false;
    let displayLength = 0; // 已转发给 onStream 的字符数

    await streamChat(
      messages,
      (response) => {
        if (response.isDone) return;
        if (!response.content) return;

        fullContent += response.content;

        if (inEditorBlock) return;

        // 检测完整 [YS_EDITOR] 标记：转发标记前的部分，进入拦截状态
        const markerIndex = fullContent.indexOf(EDITOR_START);
        if (markerIndex !== -1) {
          const newDisplay = fullContent.slice(displayLength, markerIndex);
          if (newDisplay) onStream(newDisplay);
          displayLength = markerIndex;
          inEditorBlock = true;
          return;
        }

        // 检测尾部是否正在形成 [YS_EDITOR] 标记（防止跨 chunk 拆分误转发）
        const pendingLen = getEditorPendingMarkerPrefix(fullContent);
        const safeEnd =
          pendingLen > 0 ? fullContent.length - pendingLen : fullContent.length;
        if (safeEnd > displayLength) {
          const newDisplay = fullContent.slice(displayLength, safeEnd);
          if (newDisplay) onStream(newDisplay);
          displayLength = safeEnd;
        }
      },
      abortSignal,
    );

    // 流式结束：分离 displayContent 和 observation
    const { displayContent, observation } = parseEditorObservation(fullContent);

    if (!observation) {
      // 解析失败 → 返回去标记原文 + DEV warn
      if (__DEV__) {
        console.warn(
          '[callEditorStream] observation 解析失败, 仅返回 displayContent',
        );
      }
      return { displayContent, observation: null };
    }

    // 完整校验（schema + 硬限制——判决句检测）
    const validation = validateEditorOutput(observation);
    if (!validation.passed || !validation.data) {
      if (__DEV__) {
        console.warn(
          '[callEditorStream] observation 校验失败, 仅返回 displayContent',
        );
      }
      return { displayContent, observation: null };
    }

    return { displayContent, observation: validation.data };
  } catch (e) {
    // API 错误（streamChat 抛错）→ 返回兜底文案，不抛出
    if (__DEV__) {
      console.warn('[callEditorStream] 失败, 降级返回兜底文案', e);
    }
    return {
      displayContent: '审稿通过，但生成编辑观察失败，请稍后重试',
      observation: null,
    };
  }
}

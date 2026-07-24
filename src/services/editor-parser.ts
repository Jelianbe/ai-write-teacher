/**
 * Editor Observation Parser
 *
 * 从完整回复文本中提取 [YS_EDITOR]...[/YS_EDITOR] 包裹的编辑观察 JSON。
 * 纯函数，无副作用，不 throw——遵循 diagnosis-parser.ts 的设计模式。
 *
 * - 无标记 → displayContent = 原文，observation = null
 * - 标记不完整/JSON 不合法/校验失败 → 降级 + DEV warn
 *
 * 来源: P4 V2-方向2 后续——Editor Agent 设计规范
 */

import { validateEditorSchema } from './editor-validator';
import type { EditorResult } from './editor-validator';
import { parseJsonLenient } from './json-parser-utils';

export const EDITOR_START = '[YS_EDITOR]';
export const EDITOR_END = '[/YS_EDITOR]';

export interface EditorParseResult {
  displayContent: string;
  observation: EditorResult | null;
}

/**
 * 从完整回复文本中提取编辑观察 JSON。
 * 纯函数，无副作用，不 throw。
 */
export function parseEditorObservation(rawText: string): EditorParseResult {
  const startIndex = rawText.indexOf(EDITOR_START);
  if (startIndex === -1) {
    return { displayContent: rawText, observation: null };
  }

  const displayContent = rawText.slice(0, startIndex).trimEnd();

  const endIndex = rawText.indexOf(EDITOR_END, startIndex + EDITOR_START.length);
  if (endIndex === -1) {
    if (__DEV__) console.warn('[parseEditorObservation] 缺少结束标记 [/YS_EDITOR]');
    return { displayContent, observation: null };
  }

  let jsonStr = rawText.slice(startIndex + EDITOR_START.length, endIndex).trim();
  // 容错：去除 markdown 代码块标记
  jsonStr = jsonStr.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');

  let parsed: unknown;
  try {
    parsed = parseJsonLenient(jsonStr);
  } catch (e) {
    if (__DEV__) console.warn('[parseEditorObservation] JSON 解析失败', e);
    return { displayContent, observation: null };
  }

  // 委托 validator 做字段校验
  const validation = validateEditorSchema(parsed);
  if (!validation.valid) {
    if (__DEV__) {
      console.warn('[parseEditorObservation] 字段校验失败:', validation.errors.map(e => `${e.field}: ${e.message}`).join('; '));
    }
    return { displayContent, observation: null };
  }

  return { displayContent, observation: validation.data! };
}

/**
 * 检查 fullContent 尾部是否匹配 [YS_EDITOR] 的某个前缀。
 * 返回匹配的前缀长度（0 = 不匹配，>0 = 可能正在到达）。
 * 用于流式拦截，防止分隔符跨 chunk 到达时误转发。
 */
export function getEditorPendingMarkerPrefix(fullContent: string): number {
  const marker = EDITOR_START;
  // 从最长前缀开始检查（排除完整匹配，完整匹配应被 indexOf 捕获）
  for (let len = marker.length - 1; len > 0; len--) {
    const prefix = marker.slice(0, len);
    if (fullContent.endsWith(prefix)) {
      return len;
    }
  }
  return 0;
}

/** 重新导出类型，方便调用方单点引用 */
export type { EditorResult } from './editor-validator';

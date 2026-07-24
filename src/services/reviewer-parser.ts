/**
 * Reviewer Parser
 *
 * 从完整回复文本中提取 [YS_REVIEW]...[/YS_REVIEW] 包裹的审稿门控 JSON。
 * 纯函数，无副作用，不 throw——遵循 diagnosis-parser.ts / editor-parser.ts 的设计模式。
 *
 * - 无标记 → displayContent = 原文，review = null
 * - 标记不完整/JSON 不合法/校验失败 → 降级 + DEV warn
 *
 * 来源: P4 V2-方向2 后续——Reviewer Agent 工程化
 *       测试脚本: scripts/smoke-test-v2d2.mjs
 */

import { validateReviewerSchema } from './reviewer-validator';
import type { ReviewerResult } from './reviewer-validator';
import { parseJsonLenient } from './json-parser-utils';

export const REVIEWER_START = '[YS_REVIEW]';
export const REVIEWER_END = '[/YS_REVIEW]';

export interface ReviewerParseResult {
  displayContent: string;
  review: ReviewerResult | null;
}

/**
 * 从完整回复文本中提取审稿门控 JSON。
 * 纯函数，无副作用，不 throw。
 */
export function parseReviewerReview(rawText: string): ReviewerParseResult {
  const startIndex = rawText.indexOf(REVIEWER_START);
  if (startIndex === -1) {
    return { displayContent: rawText, review: null };
  }

  const displayContent = rawText.slice(0, startIndex).trimEnd();

  const endIndex = rawText.indexOf(REVIEWER_END, startIndex + REVIEWER_START.length);
  if (endIndex === -1) {
    if (__DEV__) console.warn('[parseReviewerReview] 缺少结束标记 [/YS_REVIEW]');
    return { displayContent, review: null };
  }

  let jsonStr = rawText.slice(startIndex + REVIEWER_START.length, endIndex).trim();
  // 容错：去除 markdown 代码块标记
  jsonStr = jsonStr.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');

  let parsed: unknown;
  try {
    parsed = parseJsonLenient(jsonStr);
  } catch (e) {
    if (__DEV__) console.warn('[parseReviewerReview] JSON 解析失败', e);
    return { displayContent, review: null };
  }

  // 委托 validator 做字段校验
  const validation = validateReviewerSchema(parsed);
  if (!validation.valid) {
    if (__DEV__) {
      console.warn('[parseReviewerReview] 字段校验失败:', validation.errors.map(e => `${e.field}: ${e.message}`).join('; '));
    }
    return { displayContent, review: null };
  }

  return { displayContent, review: validation.data! };
}

/**
 * 检查 fullContent 尾部是否匹配 [YS_REVIEW] 的某个前缀。
 * 返回匹配的前缀长度（0 = 不匹配，>0 = 可能正在到达）。
 * 用于流式拦截，防止分隔符跨 chunk 到达时误转发。
 */
export function getReviewerPendingMarkerPrefix(fullContent: string): number {
  const marker = REVIEWER_START;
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
export type { ReviewerResult } from './reviewer-validator';

/**
 * Reviewer Service
 *
 * 封装 Reviewer Agent 调用：用 chatCompletion 调 reviewer skill，
 * parseReviewerReview + validateReviewerOutput，失败返回 null（降级）。
 *
 * 设计: 严格降级——任何失败点（网络/解析/校验）都返回 null，调用方走现有流程。
 *
 * 来源: P4-007 批 1 MVP —— Reviewer 门控接入 chat-service 主流程
 */

import { chatCompletion, type ChatMessage } from './llm-client';
import { parseReviewerReview } from './reviewer-parser';
import { validateReviewerOutput } from './reviewer-validator';
import type { ReviewerResult } from './reviewer-validator';
import { content as reviewerContent } from '@/assets/skills/reviewer';

/**
 * 调用 Reviewer Agent 对文本做 PASS/FAIL 二元判决。
 *
 * @param text 待审稿的章节内容
 * @returns 校验通过的 ReviewerResult，或 null（任何失败均降级返回 null）
 */
export async function callReviewer(text: string): Promise<ReviewerResult | null> {
  try {
    const systemPrompt = reviewerContent;
    const userPrompt = `请按审稿步骤审稿以下小说文本，输出 [YS_REVIEW] JSON。\n\n${text}`;
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    const raw = await chatCompletion(messages);

    const { review } = parseReviewerReview(raw);
    if (!review) return null;

    const validation = validateReviewerOutput(review);
    if (!validation.passed || !validation.data) return null;

    return validation.data;
  } catch (e) {
    if (__DEV__) console.warn('[callReviewer] 失败, 降级返回 null', e);
    return null;
  }
}

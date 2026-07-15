/**
 * 文本分块与位置筛选工具
 *
 * 用于位置感知诊断系统：
 * - splitByParagraphs：按自然段落边界分块，不切断句子
 * - filterSyndromesByPosition：根据位置筛选适用的症候
 */

import type { Syndrome } from '../assets/skills/syndrome-diagnosis';

export type TextPosition = 'beginning' | 'middle' | 'end' | 'global';

/**
 * 按段落边界分块（\n\n 为段落分隔符）
 *
 * 关键约束：
 * - 不切断段落
 * - 每块尽量接近 maxChunkSize，但绝不超过
 * - 单个段落超过 maxChunkSize 时，单独成块（不切断）
 *
 * @param text 原始文本
 * @param maxChunkSize 每块最大字符数，默认 12000
 * @returns 切分后的文本块数组
 */
export function splitByParagraphs(text: string, maxChunkSize: number = 12000): string[] {
  if (!text || text.trim() === '') {
    return [];
  }

  const paragraphs = text.split('\n\n').filter(p => p.trim() !== '');
  const chunks: string[] = [];
  let currentChunk: string[] = [];
  let currentSize = 0;

  for (const para of paragraphs) {
    const paraSize = para.length;

    // 如果加上这个段落会超限，且当前块非空 → 提交当前块，开始新块
    if (currentSize + paraSize + 2 > maxChunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.join('\n\n'));
      currentChunk = [para];
      currentSize = paraSize;
    } else {
      currentChunk.push(para);
      currentSize += paraSize + 2; // +2 for \n\n
    }
  }

  // 提交最后一块
  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join('\n\n'));
  }

  return chunks;
}

/**
 * 根据内容位置筛选适用的症候
 *
 * 规则：
 * - global：返回所有症候（不过滤）
 * - beginning/middle/end：返回 position_sensitivity 匹配该位置 + global 的症候
 *
 * @param syndromes 完整症候列表
 * @param position 检测到的内容位置
 * @returns 适用于该位置的症候子集
 */
export function filterSyndromesByPosition(
  syndromes: Syndrome[],
  position: TextPosition
): Syndrome[] {
  if (position === 'global') {
    return syndromes;
  }

  return syndromes.filter(s =>
    s.position_sensitivity === 'global' ||
    s.position_sensitivity === position
  );
}

import { searchChapterContent, searchFileContent } from '../db/dao/search-dao';
import type { PositionBias } from '../db/dao/search-dao';
import { CONTEXT_BUDGET } from '@/config/shared-constants';

/**
 * 证据段落定位注入（CONTEXT-SEARCH-001 阶段 1）+ 自由关键词检索注入（阶段 2A）。
 *
 * 背景：诊断侧 L3 注入的 evidence 片段（5-20 字）是从原文剪下的孤立碎片，
 * AI 看不到它所在的完整段落。本模块用 evidence 作为 LIKE 检索键反向定位原文段落，
 * 把"孤立碎片"还原为"完整段落上下文"注入，纠正可能脱离上下文的误判。
 * 阶段 2A 扩展：用户消息关键词（buildSearchKeys 提取）也能定位章节/素材段落。
 *
 * 设计约束：
 * - 纯 SQLite 原生 LIKE（中文 2 字词可用，FTS5 原生对中文失效）
 * - 失败降级返回 null，不阻断主流程
 * - 只做追加注入，不修改 buildReferencesContext 的截断逻辑
 */

/** evidenceMap 条目结构（与 chat-context-builder 的 getLatestEvidenceForSyndromes 返回值对齐） */
export interface EvidenceMapEntry {
  evidence: string[];
  explanation: string;
  diagnosedAt: number;
}

/**
 * 构建"证据原文段落"上下文。
 *
 * @param manuscriptId 作品 ID（null 时直接降级返回 null）
 * @param evidenceMap 症候 ID → evidence 条目（可 undefined）
 * @param budget 覆盖预算（测试用；默认 CONTEXT_BUDGET.EVIDENCE_BUDGET）
 * @returns 注入文本；无 manuscriptId / 无有效 evidence / 全部未命中 → null
 */
export async function buildEvidenceParagraphContext(
  manuscriptId: string | null,
  evidenceMap?: Map<string, EvidenceMapEntry> | null,
  budget?: number,
): Promise<string | null> {
  if (!manuscriptId || !evidenceMap || evidenceMap.size === 0) return null;

  const budgetLimit = budget ?? CONTEXT_BUDGET.EVIDENCE_BUDGET;
  const maxSyndromes = CONTEXT_BUDGET.EVIDENCE_MAX_SYNDROMES;
  const minKeywordLen = CONTEXT_BUDGET.EVIDENCE_MIN_KEYWORD_LEN;

  // 1. 每个症候取第一条足够长的 evidence 作为检索键（截断 ≤20 字，避免过短碎片产生大量误命中）
  const candidates: Array<{ keyword: string }> = [];
  for (const entry of evidenceMap.values()) {
    const kw = entry.evidence.find((e) => e.length >= minKeywordLen);
    if (kw) candidates.push({ keyword: kw.slice(0, 20) });
  }
  if (candidates.length === 0) return null;

  // 2. 最多检索前 N 个症候，每个取 1 个命中（按命中位置排序取第一条）
  const selected = candidates.slice(0, maxSyndromes);
  const lines: string[] = [];
  let used = 0;
  const header = `## 证据原文段落（系统注入，学员不可见）

以下段落是诊断证据片段在原文中的完整上下文，供你理解证据语境，避免脱离上下文的误判：

`;

  used += header.length;
  for (const { keyword } of selected) {
    try {
      const hits = await searchChapterContent(manuscriptId, keyword, 1);
      if (hits.length === 0) continue;
      const hit = hits[0];
      // 高亮检索键（snippet 已定位到关键词周围，indexOf 应可命中）
      const snippet = hit.snippet.includes(keyword)
        ? hit.snippet.replace(keyword, `**${keyword}**`)
        : hit.snippet;
      const line = `- 章节《${hit.chapter_title}》：「${snippet}」`;
      if (lines.length > 0 && used + line.length > budgetLimit) break;
      lines.push(line);
      used += line.length;
    } catch (e) {
      // 单条检索失败不阻断其余症候
      if (__DEV__) console.warn('[EvidenceContext] 检索失败', e);
    }
  }

  if (lines.length === 0) return null;
  return header + lines.join('\n');
}

/**
 * 自由关键词检索注入（CONTEXT-SEARCH-002 阶段 2A）。
 *
 * 用用户消息提取的检索键（buildSearchKeys）在章节 + 附属素材中定位段落。
 * 区别于 buildEvidenceParagraphContext：检索键来自用户消息而非 evidence，
 * 范围覆盖章节与素材文件，每键取 1 段。
 *
 * @param manuscriptId 作品 ID（章节 + 素材均挂在其下）
 * @param searchKeys 检索键列表（来自 buildSearchKeys）
 * @param budget 覆盖预算（测试用；默认 CONTEXT_BUDGET.EVIDENCE_BUDGET）
 * @param positionBias 症候位置敏感性（阶段 2C）：透传给章节检索，加权命中排序
 * @returns 注入文本；无有效键 / 全部未命中 → null
 */
export async function buildSearchHitContext(
  manuscriptId: string | null,
  searchKeys: string[],
  budget?: number,
  positionBias?: PositionBias,
): Promise<string | null> {
  if (!manuscriptId || searchKeys.length === 0) return null;

  const budgetLimit = budget ?? CONTEXT_BUDGET.EVIDENCE_BUDGET;
  const lines: string[] = [];
  let used = 0;
  const header = `## 用户问题相关原文段落（系统注入，学员不可见）

以下段落是根据用户当前问题检索到的原文上下文，供你理解相关情节与细节：

`;

  used += header.length;
  for (const keyword of searchKeys) {
    try {
      // 每键：章节 1 段 + 素材 1 段（章节检索支持 positionBias 加权排序）
      const chapterHits = await searchChapterContent(manuscriptId, keyword, 1, positionBias);
      const fileHits = await searchFileContent(manuscriptId, keyword, 1);
      for (const hit of chapterHits) {
        const snippet = hit.snippet.includes(keyword)
          ? hit.snippet.replace(keyword, `**${keyword}**`)
          : hit.snippet;
        const line = `- 章节《${hit.chapter_title}》：「${snippet}」`;
        if (lines.length > 0 && used + line.length > budgetLimit) break;
        lines.push(line);
        used += line.length;
      }
      for (const hit of fileHits) {
        const snippet = hit.snippet.includes(keyword)
          ? hit.snippet.replace(keyword, `**${keyword}**`)
          : hit.snippet;
        const line = `- 素材《${hit.file_name}》：「${snippet}」`;
        if (lines.length > 0 && used + line.length > budgetLimit) break;
        lines.push(line);
        used += line.length;
      }
    } catch (e) {
      // 单条检索失败不阻断其余关键词
      if (__DEV__) console.warn('[SearchHit] 检索失败', e);
    }
  }

  if (lines.length === 0) return null;
  return header + lines.join('\n');
}

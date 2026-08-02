import { getDb } from '../index';
import type { SQLiteDatabase } from 'expo-sqlite';
import { CONTEXT_BUDGET } from '@/config/shared-constants';

/**
 * LIKE 子串检索 DAO（CONTEXT-SEARCH-001 阶段 1）。
 *
 * 用途：用诊断证据片段（原文子串）反向定位原文段落，替代"盲注截断"。
 * 为什么用 LIKE 而非 FTS5：FTS5 原生 tokenizer 对中文失效（整句被切为单 token，
 * trigram 要求 ≥3 字符），LIKE 是 SQLite 原生子串匹配，中文 2 字词可用，
 * 且本章节规模（几十章 × 几万字）下为毫秒级。
 *
 * 注意：本 DAO 不依赖任何 service 层（snippet 提取自包含）。
 */

export interface ChapterSearchHit {
  chapter_id: string;
  chapter_title: string;
  /** 关键词 ± 上下文窗口的片段（含省略号标记） */
  snippet: string;
}

export interface FileSearchHit {
  file_id: string;
  file_name: string;
  snippet: string;
}

/** 症候位置敏感性（对齐 syndrome-diagnosis.ts SYNDROME_POSITION） */
export type PositionBias = 'beginning' | 'middle' | 'end' | 'global';

/**
 * 转义 LIKE 模式中的通配符（% _ \）。
 * 防止用户文本/证据片段中的通配符导致误命中。
 */
export function escapeLikePattern(keyword: string): string {
  return keyword.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * 从 content 中提取关键词 ± radius 的片段。
 * @param content 命中内容
 * @param keyword 检索键（原始，未转义）
 * @param radius 前后各保留字符数
 */
export function buildSnippet(content: string, keyword: string, radius: number): string {
  const idx = content.indexOf(keyword);
  if (idx === -1) {
    // LIKE 命中但 indexOf 未命中（仅理论上可能，如大小写/换行差异）：防御性取前段
    return content.slice(0, radius * 2);
  }
  const start = Math.max(0, idx - radius);
  const end = Math.min(content.length, idx + keyword.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  return prefix + content.slice(start, end) + suffix;
}

/**
 * 章节内容子串搜索：按命中位置排序，返回片段。
 *
 * @param manuscriptId 作品 ID
 * @param keyword 检索键（原始文本，内部转义通配符）
 * @param limit 最多返回命中数
 * @param positionBias 症候位置敏感性（CONTEXT-SEARCH-002 阶段 2C）。
 *   beginning/end/middle 时按"位置归一化 + 频率"加权排序；
 *   global / undefined 时保持原 instr 排序（零行为变化）。
 */
export async function searchChapterContent(
  manuscriptId: string,
  keyword: string,
  limit: number,
  positionBias?: PositionBias,
): Promise<ChapterSearchHit[]> {
  const db = await getDb();
  const radius = CONTEXT_BUDGET.EVIDENCE_SNIPPET_RADIUS;
  const escaped = escapeLikePattern(keyword);

  if (positionBias && positionBias !== 'global') {
    return searchChapterWeighted(db, manuscriptId, keyword, escaped, limit, positionBias, radius);
  }

  const rows = await db.getAllAsync<{ id: string; title: string; content: string }>(
    `SELECT id, title, content
     FROM chapters
     WHERE manuscript_id = ? AND content LIKE ? ESCAPE '\\'
     ORDER BY instr(content, ?)
     LIMIT ?`,
    [manuscriptId, `%${escaped}%`, keyword, limit],
  );
  return rows.map((r) => ({
    chapter_id: r.id,
    chapter_title: r.title,
    snippet: buildSnippet(r.content, keyword, radius),
  }));
}

type WeightedRow = { id: string; title: string; content: string; norm_pos: number };

/**
 * 症候位置敏感性加权检索（阶段 2C 内部实现）。
 *
 * 排序键（升序，越小越靠前）：
 * 1. 位置惩罚：归一化位置 norm_pos = sort_order / max_order（0 开头 ~ 1 结尾）
 *    到理想位置的距离 —— beginning → 0，end → 1，middle → 0.5
 * 2. 命中频率：章节内命中次数越多越靠前
 * 3. 原文位置 instr 兜底
 *
 * 仅调整排序顺序，不改变命中集（WHERE 条件不变）。
 */
async function searchChapterWeighted(
  db: Pick<SQLiteDatabase, 'getAllAsync'>,
  manuscriptId: string,
  keyword: string,
  escaped: string,
  limit: number,
  positionBias: Exclude<PositionBias, 'global'>,
  radius: number,
): Promise<ChapterSearchHit[]> {
  const posExpr = positionBias === 'beginning'
    ? 'norm_pos'
    : positionBias === 'end'
      ? 'ABS(norm_pos - 1)'
      : 'ABS(norm_pos - 0.5)';
  const rows = await db.getAllAsync<WeightedRow>(
    `SELECT id, title, content,
            sort_order * 1.0 / NULLIF((SELECT MAX(sort_order) FROM chapters WHERE manuscript_id = ?), 0) AS norm_pos
     FROM chapters
     WHERE manuscript_id = ? AND content LIKE ? ESCAPE '\\'
     ORDER BY ${posExpr},
              (LENGTH(content) - LENGTH(REPLACE(content, ?, ''))) DESC,
              instr(content, ?)
     LIMIT ?`,
    [
      manuscriptId,           // norm_pos 子查询
      manuscriptId,           // WHERE
      `%${escaped}%`,         // LIKE 模式
      keyword,                // REPLACE（原始，字面量替换无需转义）
      keyword,                // instr（原始）
      limit,                  // LIMIT
    ],
  );
  return rows.map((r) => ({
    chapter_id: r.id,
    chapter_title: r.title,
    snippet: buildSnippet(r.content, keyword, radius),
  }));
}

/**
 * 附属文件内容子串搜索（同构）。
 *
 * @param bookId 书籍 ID
 * @param keyword 检索键
 * @param limit 最多返回命中数
 */
export async function searchFileContent(
  bookId: string,
  keyword: string,
  limit: number,
): Promise<FileSearchHit[]> {
  const db = await getDb();
  const radius = CONTEXT_BUDGET.EVIDENCE_SNIPPET_RADIUS;
  const escaped = escapeLikePattern(keyword);
  const rows = await db.getAllAsync<{ id: string; file_name: string; content: string }>(
    `SELECT id, file_name, content
     FROM attached_files
     WHERE book_id = ? AND content LIKE ? ESCAPE '\\'
     ORDER BY instr(content, ?)
     LIMIT ?`,
    [bookId, `%${escaped}%`, keyword, limit],
  );
  return rows.map((r) => ({
    file_id: r.id,
    file_name: r.file_name,
    snippet: buildSnippet(r.content, keyword, radius),
  }));
}

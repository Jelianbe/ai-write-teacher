/**
 * @ 引用语法解析器
 *
 * 解析输入文本中的 @W001/C003 格式引用，返回引用信息。
 *
 * 格式规则：
 *   @W001           → 第 1 个作品（sort_order=0）
 *   @W001/C003      → 第 1 个作品的第 3 章（sort_order=2）
 *   @W001/F002      → 第 1 个作品的第 2 个素材文件（sort_order=1）
 *
 * W = Work（作品）
 * C = Chapter（章节）
 * F = File（素材文件）
 * 数字从 1 开始（用户友好），转换为 sort_order 时减 1
 */

import { getManuscriptByOrder, getChapterByOrder } from '@/db/dao/basic-dao';
import { getFileByOrder } from '@/db/dao/file-dao';
import type { RefType } from '@/types/db';

/** 正则匹配 @W001、@W001/C003、@W001/F002 格式 */
const MENTION_REGEX = /@(W\d+)(?:\/([CF]\d+))?/g;

/** 解析后的引用结果 */
export interface ParsedMention {
  /** 原始匹配文本，如 "@W001/C003" */
  raw: string;
  /** 引用类型 */
  refType: RefType;
  /** 引用对象的 ID */
  refId: string;
  /** 显示标题 */
  title: string;
}

/** 解析结果 */
export interface ParseResult {
  /** 解析出的所有引用 */
  mentions: ParsedMention[];
  /** 清理后的文本（移除 @ 引用） */
  cleanedText: string;
}

/**
 * 解析路径编号（W001 → 0，C003 → 2，F002 → 1）
 * @param code 路径代码，如 W001、C003、F002
 * @returns sort_order（从 0 开始）
 */
function parseOrder(code: string): number {
  const num = parseInt(code.slice(1), 10);
  return num - 1; // W001 → sort_order=0
}

/**
 * 解析单个 @ 引用
 * @param mentionText 匹配到的文本，如 "@W001/C003"
 */
async function resolveMention(mentionText: string): Promise<ParsedMention | null> {
  // 去掉 @ 前缀
  const path = mentionText.slice(1);
  const parts = path.split('/');

  // 解析作品编号
  const workCode = parts[0];
  if (!workCode.startsWith('W')) return null;
  const workOrder = parseOrder(workCode);

  // 查询作品
  const manuscript = await getManuscriptByOrder(workOrder);
  if (!manuscript) return null;

  // 只有作品引用
  if (parts.length === 1) {
    return {
      raw: mentionText,
      refType: 'manuscript',
      refId: manuscript.id,
      title: manuscript.title,
    };
  }

  // 解析子路径
  const subPath = parts[1];
  const subOrder = parseOrder(subPath);

  if (subPath.startsWith('C')) {
    // 章节引用
    const chapter = await getChapterByOrder(manuscript.id, subOrder);
    if (!chapter) return null;
    return {
      raw: mentionText,
      refType: 'chapter',
      refId: chapter.id,
      title: `${manuscript.title} · ${chapter.title}`,
    };
  } else if (subPath.startsWith('F')) {
    // 素材文件引用
    const file = await getFileByOrder(manuscript.id, subOrder);
    if (!file) return null;
    return {
      raw: mentionText,
      refType: 'file',
      refId: file.id,
      title: `【素材】${file.file_name}`,
    };
  }

  return null;
}

/**
 * 解析文本中的所有 @ 引用
 * @param text 输入文本
 * @returns 解析结果
 */
export async function parseMentions(text: string): Promise<ParseResult> {
  const mentions: ParsedMention[] = [];
  const matches: string[] = [];

  // 收集所有匹配
  let match;
  while ((match = MENTION_REGEX.exec(text)) !== null) {
    matches.push(match[0]);
  }

  // 解析每个匹配
  for (const m of matches) {
    const parsed = await resolveMention(m);
    if (parsed) {
      mentions.push(parsed);
    }
  }

  // 清理文本中的 @ 引用
  let cleanedText = text;
  for (const m of mentions) {
    cleanedText = cleanedText.replace(m.raw, '').trim();
  }

  return { mentions, cleanedText };
}

/**
 * 生成路径代码
 * @param type 类型：'manuscript' | 'chapter' | 'file'
 * @param order sort_order（从 0 开始）
 * @returns 路径代码，如 "W001"、"C003"、"F002"
 */
export function generatePathCode(type: 'W' | 'C' | 'F', order: number): string {
  return `${type}${String(order + 1).padStart(3, '0')}`;
}

/**
 * 构建完整路径
 * @param workOrder 作品序号（从 0 开始）
 * @param type 子类型（可选）：'chapter' | 'file'
 * @param subOrder 子序号（从 0 开始，可选）
 * @returns 路径，如 "@W001" 或 "@W001/C003"
 */
export function buildMentionPath(
  workOrder: number,
  type?: 'chapter' | 'file',
  subOrder?: number,
): string {
  const workCode = generatePathCode('W', workOrder);
  if (!type || subOrder === undefined) {
    return `@${workCode}`;
  }
  const subCode = generatePathCode(type === 'chapter' ? 'C' : 'F', subOrder);
  return `@${workCode}/${subCode}`;
}
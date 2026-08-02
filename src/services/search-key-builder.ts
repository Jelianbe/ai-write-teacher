import { CONTEXT_BUDGET } from '@/config/shared-constants';
import { SYNDROME_POSITION } from '@/assets/skills/syndrome-diagnosis';
import type { PositionBias } from '@/db/dao/search-dao';

/**
 * 检索键提取器（CONTEXT-SEARCH-002 阶段 2A）。
 *
 * 从用户消息提取可用于 LIKE 子串检索的键：
 * - 「」/"" 引号内的连续文本（精确子串，最可靠）
 * - ≥4 字的连续中文长片段（避免短词大量误命中）
 *
 * 不做中文分词（FTS5 调研结论：移动端无成熟中文分词器，
 * 引号内容 + 长片段覆盖写作教学大部分"定位段落"诉求）。
 *
 * 症候名（如"情绪标签化"）几乎不会出现在原文，显式排除。
 */

/** 输入上下文 */
export interface SearchKeyInput {
  /** 当前用户消息原文 */
  userMessage: string;
  /** 活跃症候列表（用于排除症候名，避免无效检索键） */
  activeProblems?: Array<{ syndrome_id: string; syndrome_name: string }>;
}

/** 引号类型：中文直角引号 + 英文双引号/单引号 */
const QUOTE_PATTERNS = [
  /「([^」]+)」/g,
  /『([^』]+)』/g,
  /"([^"]+)"/g,
  /“([^”]+)”/g,
];

/** 连续中文长片段（≥4 字，不含标点） */
const CJK_RUN_PATTERN = /[\u4e00-\u9fff]{4,}/g;

/**
 * 从用户消息提取检索键。
 * @returns 去重后的检索键列表（上限 CONTEXT_BUDGET.SEARCH_KEY_MAX）
 */
export function buildSearchKeys(input: SearchKeyInput): string[] {
  const { userMessage, activeProblems } = input;
  const keys = new Set<string>();

  // 1. 引号内容：精确子串，优先级最高
  for (const pattern of QUOTE_PATTERNS) {
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(userMessage)) !== null) {
      const content = m[1].trim();
      if (content.length >= CONTEXT_BUDGET.SEARCH_KEY_MIN_LEN) {
        keys.add(content);
      }
    }
  }

  // 2. 连续中文长片段（≥4 字）
  let m: RegExpExecArray | null;
  while ((m = CJK_RUN_PATTERN.exec(userMessage)) !== null) {
    const fragment = m[0].trim();
    if (fragment.length >= CONTEXT_BUDGET.SEARCH_KEY_MIN_LEN) {
      keys.add(fragment);
    }
  }

  // 3. 排除症候名（几乎不会出现在原文，检索必为空）
  const excluded = new Set((activeProblems ?? []).map((p) => p.syndrome_name));
  const filtered = [...keys].filter((k) => !excluded.has(k));

  return filtered.slice(0, CONTEXT_BUDGET.SEARCH_KEY_MAX);
}

/**
 * 解析当前活跃症候的位置敏感性（CONTEXT-SEARCH-002 阶段 2C）。
 *
 * 取活跃症候中第一个非 global 的 position_sensitivity 作为排序偏向：
 * - P013 开篇平庸症 → 'beginning'：命中排序优先开头章节
 * - P014 结尾乏力症 → 'end'：优先结尾章节
 * - 全部为 global / 无活跃症候 → undefined（不启用加权，保持原排序）
 */
export function resolvePositionBias(
  activeProblems?: SearchKeyInput['activeProblems'],
): PositionBias | undefined {
  for (const p of activeProblems ?? []) {
    const bias = SYNDROME_POSITION[p.syndrome_id];
    if (bias && bias !== 'global') return bias;
  }
  return undefined;
}

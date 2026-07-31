/**
 * 技能 ID 常量与校验工具
 *
 * 所有症候 ID / 技法 ID / 态度教学动作 ID 的单一来源。
 * 消除各文件各自硬编码 ID 范围的问题——下次改 ID 范围只改此文件。
 *
 * 用法：
 *   import { SYNDROME_IDS, isValidSyndromeId, SYNDROME_CODE_RE } from '@/config/skill-ids';
 */

// ─── 从 skill-layers 引入 + 重导出权威 ID 列表 ────────────────────
import {
  SYNDROME_IDS,
  TECHNIQUE_IDS,
  L1_SKILL_IDS,
  L2_SKILL_MAP,
  getL2SkillIds,
  USE_TRAINING_V2_PILOT,
} from '@/assets/skills/skill-layers';
export { SYNDROME_IDS, TECHNIQUE_IDS, L1_SKILL_IDS, L2_SKILL_MAP, getL2SkillIds, USE_TRAINING_V2_PILOT };

export type {
  SyndromeId,
  TechniqueId,
  L2Mode,
  SkillLoadContext,
  L3RetrievalContext,
} from '@/assets/skills/skill-layers';

// ─── 态度教学动作 ID ────────────────────────────────────────────

/** 态度档位对应的教学动作 ID（A001-A015） */
export const ATTITUDE_ACTION_IDS = [
  'A001', 'A002', 'A003', 'A004', 'A005',
  'A006', 'A007', 'A008', 'A009', 'A010',
  'A011', 'A012', 'A013', 'A014', 'A015',
] as const;

export type AttitudeActionId = (typeof ATTITUDE_ACTION_IDS)[number];

// ─── ID 范围校验 helper ──────────────────────────────────────────

/**
 * 判断给定字符串是否为有效的症候 ID。
 * 使用 skill-layers 中 SYNDROME_IDS 的完整列表做 O(1) Set 查找。
 */
const VALID_SYNDROME_SET: Set<string> = new Set(SYNDROME_IDS);
export function isValidSyndromeId(id: string): boolean {
  return VALID_SYNDROME_SET.has(id);
}

/**
 * 判断给定字符串是否为有效的技法 ID。
 */
const VALID_TECHNIQUE_SET: Set<string> = new Set(TECHNIQUE_IDS);
export function isValidTechniqueId(id: string): boolean {
  return VALID_TECHNIQUE_SET.has(id);
}

/**
 * 判断给定字符串是否为有效的教学动作 ID。
 */
const VALID_ACTION_SET: Set<string> = new Set(ATTITUDE_ACTION_IDS);
export function isValidActionId(id: string): boolean {
  return VALID_ACTION_SET.has(id);
}

// ─── 正则模式（用于 V-03 编号泄漏检测等场景）────────────────────

/**
 * 匹配所有 P0xx 格式的症候编号（P000-P099）。
 * 设计为宽匹配——V-03 检测需要捕获 LLM 可能幻觉出的任何 P 编号。
 * 如需精确校验具体 ID，用 isValidSyndromeId()。
 */
export const SYNDROME_CODE_RE = /P0\d{2}/;

/**
 * 匹配所有 A0xx 格式的教学动作编号（A000-A099）。
 * 设计为宽匹配——V-03 检测需要捕获 LLM 可能输出的任何 A 编号。
 */
export const ACTION_CODE_RE = /A0\d{2}/;

// ─── 格式化 helper ──────────────────────────────────────────────

/**
 * 生成症候列表的 prompt 友好格式。
 * 例: "P003 情绪标签化 / P004 信息倾泻症 / ..."
 */
export function formatSyndromePromptList(
  nameMap: Record<string, string>,
): string {
  const lines: string[] = [];
  const ids = [...SYNDROME_IDS];

  for (let i = 0; i < ids.length; i += 4) {
    const chunk = ids.slice(i, i + 4);
    lines.push(chunk.map(id => {
      const name = nameMap[id] || id;
      return `${id} ${name}`;
    }).join(' / '));
  }

  return lines.join('\n');
}

/**
 * 症候 ID → 名称映射（供 formatSyndromePromptList 使用）。
 * 维护在单处以保持一致性。
 */
export const SYNDROME_NAME_MAP: Record<string, string> = {
  P003: '情绪标签化',
  P004: '信息倾泻症',
  P005: '视角漂移',
  P006: '节奏停滞',
  P007: '句式节奏单一',
  P008: '语言堆砌',
  P009: '角色动机缺失',
  P010: 'OC平面化',
  P011: '对话疲劳症',
  P012: '张力不足症',
  P013: '开篇平庸症',
  P014: '结尾乏力症',
  P015: '高潮疲软症',
  P016: '情节巧合过多症',
  P017: '伏笔失效症',
  P018: '人设崩塌症',
  P019: '情感失真症',
  P020: '过渡生硬症',
  P021: '跳跃叙事/过度概括症',
};

/**
 * 卡片操作解析器
 *
 * 从 AI 回复中提取 [YS_CARD_OP] 标记块，解析为结构化操作指令。
 * 设计参考 diagnosis-parser.ts，纯函数 + 容错降级。
 *
 * 协议格式：
 *   [YS_CARD_OP]
 *   {"ops": [
 *     {"action": "update_field", "card_title": "林夕", "card_type": "character", "field_key": "age", "value": "19"}
 *   ]}
 *   [/YS_CARD_OP]
 *
 * 第一版仅支持 update_field 操作。
 */

import { parseJsonLenient } from './json-parser-utils';

/** 卡片操作块分隔符 */
export const CARD_OP_START = '[YS_CARD_OP]';
export const CARD_OP_END = '[/YS_CARD_OP]';

/** 支持的操作类型 */
export type CardOpAction = 'update_field';

/** 单条卡片操作指令 */
export interface CardOp {
  action: CardOpAction;
  card_title: string;
  card_type: string;
  field_key: string;
  value: string;
}

/** 解析结果 */
export interface CardOpParseResult {
  /** 去除标记块后的展示文本 */
  displayContent: string;
  /** 解析出的操作列表（可能为空） */
  ops: CardOp[];
}

/** 有效卡片类型 */
const VALID_CARD_TYPES = ['character', 'worldview', 'faction', 'location'];

/**
 * 从完整回复文本中提取卡片操作 JSON。
 * 纯函数，无副作用，不 throw。
 * - 无标记 → displayContent = 原文，ops = []
 * - 标记不完整/JSON 不合法/校验失败 → 降级 + DEV warn
 */
export function parseCardOp(rawText: string): CardOpParseResult {
  const startIndex = rawText.indexOf(CARD_OP_START);
  if (startIndex === -1) {
    return { displayContent: rawText, ops: [] };
  }

  const displayContent = rawText.slice(0, startIndex).trimEnd();

  const endIndex = rawText.indexOf(
    CARD_OP_END,
    startIndex + CARD_OP_START.length,
  );
  if (endIndex === -1) {
    if (__DEV__) console.warn('[parseCardOp] 缺少结束标记 [/YS_CARD_OP]');
    return { displayContent, ops: [] };
  }

  const jsonStr = rawText
    .slice(startIndex + CARD_OP_START.length, endIndex)
    .trim();

  let parsed: unknown;
  try {
    parsed = parseJsonLenient(jsonStr);
  } catch (e) {
    if (__DEV__) console.warn('[parseCardOp] JSON 解析失败', e);
    return { displayContent, ops: [] };
  }

  const ops = validateCardOps(parsed);
  if (ops.length === 0) {
    if (__DEV__) console.warn('[parseCardOp] 无有效操作');
    return { displayContent, ops: [] };
  }

  return { displayContent, ops };
}

/**
 * 字段白名单校验。校验失败返回空数组，不 throw。
 */
function validateCardOps(raw: unknown): CardOp[] {
  if (typeof raw !== 'object' || raw === null) return [];
  const obj = raw as Record<string, unknown>;

  if (!Array.isArray(obj.ops)) return [];

  const validOps: CardOp[] = [];
  for (const op of obj.ops) {
    if (typeof op !== 'object' || op === null) continue;
    const o = op as Record<string, unknown>;

    // action 必须是 update_field
    if (o.action !== 'update_field') continue;

    // card_title 必填
    if (typeof o.card_title !== 'string' || !o.card_title.trim()) continue;

    // card_type 必须有效
    if (
      typeof o.card_type !== 'string' ||
      !VALID_CARD_TYPES.includes(o.card_type)
    ) continue;

    // field_key 必填
    if (typeof o.field_key !== 'string' || !o.field_key.trim()) continue;

    // value 必填（空字符串允许，表示清空字段）
    if (typeof o.value !== 'string') continue;

    validOps.push({
      action: 'update_field',
      card_title: o.card_title.trim(),
      card_type: o.card_type,
      field_key: o.field_key.trim(),
      value: o.value,
    });
  }

  return validOps;
}

/**
 * 检查 fullContent 尾部是否匹配 [YS_CARD_OP] 的某个前缀。
 * 返回匹配的前缀长度（0 = 不匹配，>0 = 可能正在到达）。
 * 用于流式拦截，防止分隔符跨 chunk 到达时误转发。
 */
export function getPendingCardOpMarkerPrefix(fullContent: string): number {
  const marker = CARD_OP_START;
  for (let len = marker.length - 1; len > 0; len--) {
    const prefix = marker.slice(0, len);
    if (fullContent.endsWith(prefix)) {
      return len;
    }
  }
  return 0;
}

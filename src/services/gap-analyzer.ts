/**
 * P3-3 差距分析工具
 *
 * 将 gap-detector skill 中的输出格式校验、模式判定和优先级规则从 LLM prompt 迁移到代码。
 * LLM 保留语义理解 (实际的差距检测、意图推断、探查提问生成)。
 *
 * 提供:
 *   1. 模式检测 (explicit vs inferred)
 *   2. GAP_DETECT JSON 格式校验
 *   3. P vs G 优先级仲裁
 *   4. 输出数量限制校验
 */

import type { Syndrome } from '../types/db';

// ─── 类型 ────────────────────────────────────────────────────

export type GapMode = 'explicit' | 'inferred' | 'none'; // none = 不触发

export type GapId = 'G001' | 'G002' | 'G003' | 'G004';

export type GapSeverity = 'L1' | 'L2' | 'L3';

export type GapConfidence = 'high' | 'medium' | 'low';

export interface GapEntry {
  gap_id: GapId;
  name: string;
  severity: GapSeverity;
  /** 显式模式: 作者直接说出的意图 */
  intent?: string;
  /** 推断模式: AI 推断的意图 */
  inferred_intent?: string;
  reality: string;
  mismatch: string;
  confidence?: GapConfidence;
  question: string;
}

export interface GapDetectOutput {
  mode: 'explicit' | 'inferred';
  gaps: GapEntry[];
  summary: string;
}

export interface GapValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

// ─── 模式检测 ────────────────────────────────────────────────

/** 显式意图声明关键词信号 */
const EXPLICIT_INTENT_SIGNALS = [
  '我想写', '我想要', '我的想法是', '我想表达', '我想表现',
  '我设计的是', '我打算', '我的意图是', '我想让读者', '我希望读者',
  '这个角色应该是', '我的设定是', '我本来的想法', '我心里想的',
  '我希望', '我想塑造', '想达到的效果', '想要的是',
];

/**
 * 检测差距分析运行模式。
 * 根据用户消息判断是显式模式 (用户声明了意图) 还是推断模式。
 */
export function detectGapMode(userMessage: string): GapMode {
  const msg = userMessage.toLowerCase();

  for (const signal of EXPLICIT_INTENT_SIGNALS) {
    if (msg.includes(signal)) return 'explicit';
  }

  // 没有显式信号 → 推断模式
  // 但推断模式是否触发取决于文本长度和置信度
  return 'inferred';
}

// ─── JSON 校验 ───────────────────────────────────────────────

const VALID_GAP_IDS = new Set<string>(['G001', 'G002', 'G003', 'G004']);
const VALID_SEVERITIES = new Set<string>(['L1', 'L2', 'L3']);
const VALID_CONFIDENCES = new Set<string>(['high', 'medium', 'low']);
const MAX_GAPS = 2;
const MAX_SYNDROMES = 2;

/**
 * 校验 LLM 输出的 GAP_DETECT JSON 是否符合规范。
 * 返回校验结果，含错误和警告列表。
 */
export function validateGapOutput(output: GapDetectOutput): GapValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. mode 校验
  if (output.mode !== 'explicit' && output.mode !== 'inferred') {
    errors.push(`无效的 mode: "${output.mode}"，必须为 "explicit" 或 "inferred"`);
  }

  // 2. gaps 数量限制
  if (!output.gaps || !Array.isArray(output.gaps)) {
    errors.push('gaps 字段缺失或不是数组');
    return { valid: false, errors, warnings };
  }

  if (output.gaps.length > MAX_GAPS) {
    errors.push(`gaps 数组超过上限 ${MAX_GAPS}，当前 ${output.gaps.length} 个`);
  }

  if (output.gaps.length === 0) {
    warnings.push('gaps 数组为空');
  }

  // 3. 逐条校验
  for (let i = 0; i < output.gaps.length; i++) {
    const gap = output.gaps[i];
    const prefix = `gaps[${i}]`;

    // gap_id 校验
    if (!gap.gap_id || !VALID_GAP_IDS.has(gap.gap_id)) {
      errors.push(`${prefix}.gap_id "${gap.gap_id}" 无效，必须为 G001-G004`);
    }

    // name 校验
    const expectedNames: Record<string, string> = {
      G001: '程度偏离', G002: '特质偏离', G003: '意图落空', G004: '发力错位',
    };
    if (gap.gap_id && expectedNames[gap.gap_id] && gap.name !== expectedNames[gap.gap_id]) {
      warnings.push(`${prefix}.name "${gap.name}" 与 gap_id "${gap.gap_id}" 不匹配 (期望: ${expectedNames[gap.gap_id]})`);
    }

    // severity 校验
    if (!gap.severity || !VALID_SEVERITIES.has(gap.severity)) {
      errors.push(`${prefix}.severity "${gap.severity}" 无效，必须为 L1/L2/L3`);
    }

    // 模式相关字段校验
    if (output.mode === 'explicit' && !gap.intent) {
      errors.push(`${prefix}: 显式模式下缺少 intent 字段`);
    }
    if (output.mode === 'inferred' && !gap.inferred_intent) {
      errors.push(`${prefix}: 推断模式下缺少 inferred_intent 字段`);
    }

    // confidence 校验 (推断模式)
    if (output.mode === 'inferred') {
      if (gap.confidence && !VALID_CONFIDENCES.has(gap.confidence)) {
        errors.push(`${prefix}.confidence "${gap.confidence}" 无效，必须为 high/medium/low`);
      }
      if (gap.confidence === 'low') {
        warnings.push(`${prefix}: confidence=low 不应输出 GAP_DETECT，应改为开放式问题`);
      }
      // 推断模式不能使用绝对化表述
      if (gap.inferred_intent && (
        gap.inferred_intent.includes('你一定是') ||
        gap.inferred_intent.includes('你肯定是') ||
        gap.inferred_intent.includes('绝对')
      )) {
        errors.push(`${prefix}.inferred_intent 使用了绝对化表述，必须保留修正空间`);
      }
    }

    // question 校验
    if (!gap.question || gap.question.length === 0) {
      errors.push(`${prefix}.question 缺失`);
    } else if (gap.question.includes('是不是') || gap.question.includes('对不对')) {
      warnings.push(`${prefix}.question 疑似封闭式问题，应使用开放式提问`);
    }

    // reality / mismatch 必填
    if (!gap.reality) errors.push(`${prefix}.reality 缺失`);
    if (!gap.mismatch) errors.push(`${prefix}.mismatch 缺失`);
  }

  // 4. summary 校验
  if (!output.summary || output.summary.length === 0) {
    warnings.push('summary 为空');
  }

  return { valid: errors.length === 0, errors, warnings };
}

// ─── P vs G 优先级 ───────────────────────────────────────────

/**
 * 判断症候 (P) 和差距 (G) 的优先级 — 同一根因时用 P。
 *
 * GAP → P 映射关系:
 *   G001 程度偏离 → P009 角色空心化、P006 节奏停滞、P016 情节巧合过多症
 *   G002 特质偏离 → P009 角色空心化、P018 人设崩塌症
 *   G003 意图落空 → P012 张力不足症、P006 节奏停滞、P015 高潮疲软症
 *   G004 发力错位 → P006 节奏停滞、P008 语言堆砌、P017 伏笔失效症
 */
const GAP_TO_SYNDROMES: Record<string, string[]> = {
  G001: ['P009', 'P006', 'P016'],
  G002: ['P009', 'P018'],
  G003: ['P012', 'P006', 'P015'],
  G004: ['P006', 'P008', 'P017'],
};

export interface PriorityResult {
  /** 是否冲突 — 同时存在 P 和 G 且指向同一根因 */
  conflict: boolean;
  /** 如果冲突，应该保留 P 还是 G */
  keep: 'P' | 'G' | 'both';
  /** 冲突说明 */
  reason: string;
}

/**
 * 检查 GAP 输出与 SYNDROME 输出之间是否有冲突。
 * 同一根因 → P 优先 (症候诊断更成熟)。
 */
export function resolvePriority(
  gapIds: GapId[],
  syndromeIds: string[],
): PriorityResult {
  const conflictGaps: string[] = [];

  for (const gid of gapIds) {
    const linkedSyndromes = GAP_TO_SYNDROMES[gid] ?? [];
    const overlap = linkedSyndromes.filter(sid => syndromeIds.includes(sid));
    if (overlap.length > 0) {
      conflictGaps.push(`${gid}↔${overlap.join(',')}`);
    }
  }

  if (conflictGaps.length > 0) {
    return {
      conflict: true,
      keep: 'P',
      reason: `GAP 与 SYNDROME 指向同一根因 (${conflictGaps.join('; ')})。P 优先，G 不输出。`,
    };
  }

  // 无冲突 → 都可以输出 (但各自不超过 2 个)
  return {
    conflict: false,
    keep: 'both',
    reason: 'P 和 G 不同根因，可同时输出 (各自 ≤ 2)',
  };
}

// ─── 输出限制 ────────────────────────────────────────────────

export interface OutputLimitResult {
  /** 是否超限 */
  exceeded: boolean;
  /** 需要删减的 GAP 数量 */
  gapsToRemove: number;
  /** 需要删减的 SYNDROME 数量 */
  syndromesToRemove: number;
}

/**
 * 检查 GAP + SYNDROME 合并输出是否超过限制 (各 ≤ 2)。
 */
export function checkOutputLimits(
  gapCount: number,
  syndromeCount: number,
): OutputLimitResult {
  return {
    exceeded: gapCount > MAX_GAPS || syndromeCount > MAX_SYNDROMES,
    gapsToRemove: Math.max(0, gapCount - MAX_GAPS),
    syndromesToRemove: Math.max(0, syndromeCount - MAX_SYNDROMES),
  };
}

// ─── 生成校验上下文 (注入给 LLM) ─────────────────────────────

/**
 * 构建差距分析校验结果，格式化为可注入 LLM system prompt 的文本。
 */
export function buildGapContext(
  userMessage: string,
  currentSyndromes: Syndrome[],
): string {
  const mode = detectGapMode(userMessage);
  const syndromeIds = currentSyndromes.map(s => s.syndrome_id);

  if (mode === 'none') {
    return `[GAP分析] 模式: none — 无意图声明信号且文本过短，GAP检测不触发。`;
  }

  const parts: string[] = [
    `[GAP分析] 模式: ${mode}`,
    mode === 'explicit'
      ? '  显式模式: 用户声明了意图。使用 GAP_DETECT 显式模式格式输出。'
      : '  推断模式: AI 基于体裁/首因/笔墨/裂纹推断意图。使用 inferred_intent 字段，保持试探性语气。',
  ];

  if (syndromeIds.length > 0) {
    parts.push(`  当前症候: [${syndromeIds.join(', ')}]`);
    parts.push(`  优先级: P ≥ G — 同一根因时不输出 GAP。`);
    parts.push(`  映射提醒: ${JSON.stringify(GAP_TO_SYNDROMES)}`);
  }

  parts.push(`  输出限制: GAP 最多 ${MAX_GAPS} 个，SYNDROME 最多 ${MAX_SYNDROMES} 个。`);
  parts.push(`  推断模式: confidence=low 不输出 GAP_DETECT，仅自然语言发问。`);

  return parts.join('\n');
}

/**
 * 校验 GAP_DETECT JSON 并返回格式化为 LLM 上下文的校验结果。
 */
export function formatGapValidation(validation: GapValidationResult): string {
  const lines: string[] = [];
  if (validation.errors.length > 0) {
    lines.push(`[GAP校验] 错误: ${validation.errors.length} 处`);
    lines.push(...validation.errors.map(e => `  ❌ ${e}`));
  }
  if (validation.warnings.length > 0) {
    lines.push(`[GAP校验] 警告: ${validation.warnings.length} 处`);
    lines.push(...validation.warnings.map(w => `  ⚠️ ${w}`));
  }
  if (validation.valid && validation.errors.length === 0 && validation.warnings.length === 0) {
    lines.push(`[GAP校验] ✓ 通过`);
  }
  return lines.join('\n');
}

/**
 * 诊断一致性评测工具
 *
 * 实现 Cohen's Kappa 和 Quadratic Weighted Kappa (QWK)，
 * 用于量化 LLM 诊断与人工标注（黄金集）的一致性。
 *
 * 用法：
 *   1. 准备黄金集：`dev-docs/golden-set.json`
 *   2. 运行评测：`npx tsx scripts/eval-diagnosis.ts`
 */

import type { Severity } from '../types/db';

// ---------- 类型 ----------

export interface GoldenEntry {
  /** 样本 ID */
  id: string;
  /** 原文（学员写作片段） */
  text: string;
  /** 人工标注的主症候 ID */
  humanSyndromeId: string;
  /** 人工标注的严重度 */
  humanSeverity: Severity;
}

export interface LLMResult {
  id: string;
  llmSyndromeId: string;
  llmSeverity: Severity;
}

export interface EvalResult {
  /** 严重度 Kappa（无序分类） */
  severityKappa: number;
  /** 严重度 QWK（有序分类，权重考虑距离） */
  severityQWK: number;
  /** 症候 ID Kappa（无序分类） */
  syndromeKappa: number;
  /** 样本数 */
  sampleCount: number;
  /** 逐条对比 */
  details: Array<{
    id: string;
    human: { syndromeId: string; severity: Severity };
    llm: { syndromeId: string; severity: Severity };
    severityMatch: boolean;
    syndromeMatch: boolean;
  }>;
}

// ---------- 核心计算 ----------

const SEVERITY_ORDER: Record<Severity, number> = {
  L1: 0,
  L2: 1,
  L3: 2,
};

/**
 * 构建 confusion matrix
 */
function buildConfusionMatrix(
  human: number[],
  llm: number[],
  numCategories: number,
): number[][] {
  const matrix: number[][] = Array.from({ length: numCategories }, () =>
    new Array(numCategories).fill(0),
  );
  for (let i = 0; i < human.length; i++) {
    matrix[human[i]][llm[i]]++;
  }
  return matrix;
}

/**
 * Cohen's Kappa（无序分类）
 *
 * κ = (p_o - p_e) / (1 - p_e)
 *
 * 其中：
 * - p_o = 观察一致率 = sum(diagonal) / N
 * - p_e = 期望一致率 = sum(row_i * col_i) / N^2
 */
export function cohenKappa(human: number[], llm: number[], numCategories: number): number {
  const N = human.length;
  if (N === 0) return 0;

  const matrix = buildConfusionMatrix(human, llm, numCategories);

  // p_o：观察一致率
  let observed = 0;
  for (let i = 0; i < numCategories; i++) {
    observed += matrix[i][i];
  }
  const p_o = observed / N;

  // p_e：期望一致率
  let expected = 0;
  for (let i = 0; i < numCategories; i++) {
    let rowSum = 0;
    let colSum = 0;
    for (let j = 0; j < numCategories; j++) {
      rowSum += matrix[i][j];
      colSum += matrix[j][i];
    }
    expected += rowSum * colSum;
  }
  const p_e = expected / (N * N);

  if (p_e === 1) return 1; // 完全一致
  return (p_o - p_e) / (1 - p_e);
}

/**
 * Quadratic Weighted Kappa (QWK)
 *
 * 适用于有序分类（如 L1 < L2 < L3）。
 *
 * κ_w = 1 - (Σ w_ij * o_ij) / (Σ w_ij * e_ij)
 *
 * 其中权重 w_ij = (i - j)^2 / (numCategories - 1)^2
 */
export function quadraticWeightedKappa(
  human: number[],
  llm: number[],
  numCategories: number,
): number {
  const N = human.length;
  if (N === 0) return 0;

  const matrix = buildConfusionMatrix(human, llm, numCategories);

  // 权重矩阵
  const weights: number[][] = Array.from({ length: numCategories }, (_, i) =>
    Array.from({ length: numCategories }, (_, j) => {
      const denom = numCategories - 1;
      if (denom === 0) return 0;
      return ((i - j) ** 2) / (denom ** 2);
    }),
  );

  // 行/列边际
  const rowMarginal: number[] = new Array(numCategories).fill(0);
  const colMarginal: number[] = new Array(numCategories).fill(0);
  for (let i = 0; i < numCategories; i++) {
    for (let j = 0; j < numCategories; j++) {
      rowMarginal[i] += matrix[i][j];
      colMarginal[j] += matrix[i][j];
    }
  }

  // 期望矩阵 e_ij = rowMarginal[i] * colMarginal[j] / N
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < numCategories; i++) {
    for (let j = 0; j < numCategories; j++) {
      const e = (rowMarginal[i] * colMarginal[j]) / N;
      numerator += weights[i][j] * matrix[i][j];
      denominator += weights[i][j] * e;
    }
  }

  if (denominator === 0) return 1;
  return 1 - numerator / denominator;
}

// ---------- 评测入口 ----------

/**
 * 评测 LLM 诊断结果与黄金集的一致性
 */
export function evaluateDiagnosis(
  golden: GoldenEntry[],
  llmResults: LLMResult[],
): EvalResult {
  // 按 ID 匹配
  const llmMap = new Map(llmResults.map((r) => [r.id, r]));

  const details: EvalResult['details'] = [];
  const humanSeverity: number[] = [];
  const llmSeverity: number[] = [];
  const humanSyndrome: number[] = [];
  const llmSyndrome: number[] = [];

  // 为症候 ID 分配数字编码
  const syndromeCodeMap = new Map<string, number>();
  let nextSyndromeCode = 0;

  for (const entry of golden) {
    const llm = llmMap.get(entry.id);
    if (!llm) continue;

    const hSev = SEVERITY_ORDER[entry.humanSeverity];
    const lSev = SEVERITY_ORDER[llm.llmSeverity];
    humanSeverity.push(hSev);
    llmSeverity.push(lSev);

    if (!syndromeCodeMap.has(entry.humanSyndromeId)) {
      syndromeCodeMap.set(entry.humanSyndromeId, nextSyndromeCode++);
    }
    if (!syndromeCodeMap.has(llm.llmSyndromeId)) {
      syndromeCodeMap.set(llm.llmSyndromeId, nextSyndromeCode++);
    }
    humanSyndrome.push(syndromeCodeMap.get(entry.humanSyndromeId)!);
    llmSyndrome.push(syndromeCodeMap.get(llm.llmSyndromeId)!);

    details.push({
      id: entry.id,
      human: { syndromeId: entry.humanSyndromeId, severity: entry.humanSeverity },
      llm: { syndromeId: llm.llmSyndromeId, severity: llm.llmSeverity },
      severityMatch: entry.humanSeverity === llm.llmSeverity,
      syndromeMatch: entry.humanSyndromeId === llm.llmSyndromeId,
    });
  }

  const numSeverityCategories = 3; // L1, L2, L3
  const numSyndromeCategories = nextSyndromeCode;

  return {
    severityKappa: cohenKappa(humanSeverity, llmSeverity, numSeverityCategories),
    severityQWK: quadraticWeightedKappa(humanSeverity, llmSeverity, numSeverityCategories),
    syndromeKappa: cohenKappa(humanSyndrome, llmSyndrome, Math.max(numSyndromeCategories, 1)),
    sampleCount: details.length,
    details,
  };
}

// ---------- Kappa 解读 ----------

export function interpretKappa(kappa: number): string {
  if (kappa < 0) return '低于随机一致（不一致）';
  if (kappa < 0.2) return '极低一致';
  if (kappa < 0.4) return '低一致';
  if (kappa < 0.6) return '中等一致';
  if (kappa < 0.8) return '较高一致';
  return '高度一致';
}

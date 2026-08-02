/**
 * TRAINING-V3-AI-LIBERATION 阶段A：训练输出协议解析器
 *
 * 与诊断侧 [YS_DIAGNOSIS] 协议对齐：AI 在 FEEDBACK 子阶段输出末尾附带
 * [YS_TRAINING] 结构化 JSON（result + reason + evidence + next_step + state_suggestion），
 * 代码只做宽容解析，不再用关键词表裁决训练结果——解放 AI 自主判断。
 *
 * 解析链：
 * 1. [YS_TRAINING] 协议块 → parseJsonLenient → 字段白名单校验 → 成功返回完整对象
 * 2. 无协议块 / 解析失败 → 回退关键词匹配（兼容旧输出，见 chat-training-parser.ts）
 *
 * 真源引用：
 * - diagnosis-parser.ts（协议解析模式参照）
 * - json-parser-utils.ts（宽容 JSON 解析）
 * - chat-training-parser.ts（关键词兜底）
 */

import { parseJsonLenient } from './json-parser-utils';
import { parseTrainingResult } from './chat-training-parser';
import type { TeachingState } from '../types/profile';

/** 训练结果协议分隔符 */
export const TRAINING_START = '[YS_TRAINING]';
export const TRAINING_END = '[/YS_TRAINING]';

export type TrainingResult = 'passed' | 'partial' | 'failed';

const VALID_RESULTS: TrainingResult[] = ['passed', 'partial', 'failed'];
const VALID_STATES: TeachingState[] = ['identified', 'in_progress', 'consolidating', 'mastered'];

/** 协议解析出的完整训练评估 */
export interface TrainingEvaluation {
  result: TrainingResult;
  /** AI 判断理由（自然语言） */
  reason?: string;
  /** 原文证据片段 */
  evidence?: string[];
  /** 下一步教学方向 */
  nextStep?: string;
  /** AI 建议的教学状态（阶段 B 使用） */
  stateSuggestion?: TeachingState;
}

/**
 * 从完整回复文本中解析训练评估。
 * 纯函数，无副作用，不 throw。
 * - 有 [YS_TRAINING] 协议且校验通过 → 返回完整评估
 * - 无协议 / 协议解析失败 → 回退关键词匹配（只返回 result）
 * - 两者都失败 → null
 */
export function parseTrainingEvaluation(rawText: string): TrainingEvaluation | null {
  const startIndex = rawText.indexOf(TRAINING_START);
  if (startIndex !== -1) {
    const endIndex = rawText.indexOf(TRAINING_END, startIndex + TRAINING_START.length);
    if (endIndex !== -1) {
      const jsonStr = rawText.slice(startIndex + TRAINING_START.length, endIndex).trim();
      try {
        const parsed = parseJsonLenient(jsonStr);
        const evaluation = validateTrainingEvaluation(parsed);
        if (evaluation) return evaluation;
      } catch (e) {
        if (__DEV__) {
          console.warn('[parseTrainingEvaluation] 协议 JSON 解析失败，回退关键词匹配', e);
        }
      }
    } else if (__DEV__) {
      console.warn('[parseTrainingEvaluation] 缺少结束标记 [/YS_TRAINING]');
    }
  }

  // 兜底：关键词匹配（兼容旧链路）
  const result = parseTrainingResult(rawText);
  if (!result) return null;
  return { result };
}

/**
 * 字段白名单校验。校验失败返回 null，不 throw。
 * result 必填且必须 ∈ {passed, partial, failed}；其余字段可选。
 */
function validateTrainingEvaluation(raw: unknown): TrainingEvaluation | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.result !== 'string' || !VALID_RESULTS.includes(obj.result as TrainingResult)) {
    return null;
  }

  const evaluation: TrainingEvaluation = { result: obj.result as TrainingResult };

  if (typeof obj.reason === 'string' && obj.reason.trim()) {
    evaluation.reason = obj.reason.trim();
  }
  if (Array.isArray(obj.evidence)) {
    const evidences = obj.evidence.filter((e): e is string => typeof e === 'string');
    if (evidences.length > 0) evaluation.evidence = evidences;
  }
  if (typeof obj.next_step === 'string' && obj.next_step.trim()) {
    evaluation.nextStep = obj.next_step.trim();
  }
  if (
    typeof obj.state_suggestion === 'string' &&
    VALID_STATES.includes(obj.state_suggestion as TeachingState)
  ) {
    evaluation.stateSuggestion = obj.state_suggestion as TeachingState;
  }

  return evaluation;
}

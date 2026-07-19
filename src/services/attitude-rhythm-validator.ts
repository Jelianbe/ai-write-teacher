/**
 * 态度->教学节奏映射运行时校验器
 *
 * 读取 attitude-rhythm.json 配置，在运行时校验 AI 回复是否违反当前态度的教学节奏约束。
 * P0: 仅实现核心的 maxQuestionsPerRound 问题数量校验，防止 sensei 档位仍问 3 个问题等情况。
 *
 * 使用方式：
 * - validateResponseRhythm(aiReply, 'sensei') → { valid, violations }
 * - 在 chat-service 收到 AI 回复后调用，violations 可写入日志用于质量监控
 */

import type { AttitudeLevel } from '../types/db';
import { DIAGNOSIS_LIMITS } from '@/config/shared-constants';

export interface RhythmConfig {
  teachingPace: 'slow' | 'medium' | 'fast';
  guidanceIntensity: number;
  readingPrerequisite: 'must' | 'recommend' | 'skip';
  maxQuestionsPerRound: number;
  reflectionGateMaxRounds: number;
  discoveryGuideLevel: 'high' | 'medium' | 'low';
}

export interface RhythmViolation {
  rule: string;
  actual: string;
  expected: string;
  severity: 'warning' | 'error';
}

export interface RhythmValidationResult {
  valid: boolean;
  violations: RhythmViolation[];
}

const RHYTHM_CONFIGS: Record<AttitudeLevel, RhythmConfig> = {
  doubao: {
    teachingPace: 'slow',
    guidanceIntensity: 0.85,
    readingPrerequisite: 'must',
    maxQuestionsPerRound: 3,
    reflectionGateMaxRounds: 4,
    discoveryGuideLevel: 'high',
  },
  yuesheng: {
    teachingPace: 'medium',
    guidanceIntensity: 0.55,
    readingPrerequisite: 'recommend',
    maxQuestionsPerRound: 2,
    reflectionGateMaxRounds: 3,
    discoveryGuideLevel: 'medium',
  },
  sensei: {
    teachingPace: 'fast',
    guidanceIntensity: 0.25,
    readingPrerequisite: 'skip',
    maxQuestionsPerRound: 1,
    reflectionGateMaxRounds: 2,
    discoveryGuideLevel: 'low',
  },
};

/**
 * 获取指定态度档位的教学节奏配置
 */
export function getRhythmConfig(attitude: AttitudeLevel): RhythmConfig {
  return RHYTHM_CONFIGS[attitude];
}

/**
 * 统计 AI 回复中的问句数量（以？结尾的句子数）
 */
function countQuestions(text: string): number {
  // 匹配中文问号、英文问号结尾的句子
  const questionMatches = text.match(/[？?]/g);
  return questionMatches ? questionMatches.length : 0;
}

/**
 * 校验 AI 回复是否符合当前态度档位的教学节奏约束
 *
 * 当前支持的校验规则：
 * 1. maxQuestionsPerRound — 单轮回复中问句数量不超过配置上限
 *
 * @param aiReply AI 的回复文本
 * @param attitude 当前态度档位
 * @returns 校验结果，包含是否通过和违规项列表
 */
export function validateResponseRhythm(
  aiReply: string,
  attitude: AttitudeLevel,
): RhythmValidationResult {
  const config = getRhythmConfig(attitude);
  const violations: RhythmViolation[] = [];

  // 规则 1: maxQuestionsPerRound
  const questionCount = countQuestions(aiReply);
  if (questionCount > config.maxQuestionsPerRound) {
    violations.push({
      rule: 'maxQuestionsPerRound',
      actual: `回复包含 ${questionCount} 个问句`,
      expected: `当前态度档位 ${attitude} 最多允许 ${config.maxQuestionsPerRound} 个问句`,
      severity: config.maxQuestionsPerRound === 1 ? 'error' : 'warning',
    });
  }

  // 规则 2: discoveryGuideLevel=low 时不应使用苏格拉底式多轮追问
  if (config.discoveryGuideLevel === 'low' && questionCount >= DIAGNOSIS_LIMITS.DISCOVERY_QUESTION_THRESHOLD) {
    violations.push({
      rule: 'discoveryGuideLevel',
      actual: `回复包含 ${questionCount} 个追问，但 discoveryGuideLevel=low 应避免引导式追问`,
      expected: 'sensei 档位的教学方式应为直接告知或认知冲突，非苏格拉底追问',
      severity: 'warning',
    });
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

/**
 * 格式化违规项为可读日志文本
 */
export function formatViolationsLog(
  violations: RhythmViolation[],
  attitude: AttitudeLevel,
): string {
  if (violations.length === 0) return '';
  const lines = violations.map((v) =>
    `[${v.severity.toUpperCase()}] ${v.rule}: ${v.actual} (${v.expected})`,
  );
  return `[RhythmValidation] attitude=${attitude} 发现 ${violations.length} 条违规:\n${lines.join('\n')}`;
}

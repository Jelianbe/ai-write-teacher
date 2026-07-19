/**
 * P3-1 训练评估引擎
 *
 * 将 training-evaluation skill 中的确定性规则从 LLM prompt 迁移到代码。
 * LLM 保留自然语言生成能力，决策逻辑由本模块完成。
 *
 * 提供：
 *   1. 症候选择 (L1) — 基于优先级的确定性选择
 *   2. 难度选择 (L2) — 训练历史驱动的难度升降
 *   3. 严重度趋势 (A) — 数值比较
 *   4. 达标率计算 (B) — 纯算术
 *   5. 综合判断 — 三维度整合
 *   6. 恶化检测 — 信号检测
 *   7. 教学状态迁移 — FSM
 */

import type { Severity, DiagnosisRow } from '../types/db';
import type { TeachingState } from '../types/profile';
import { TRAINING_THRESHOLDS } from '@/config/shared-constants';

// ─── 类型 ────────────────────────────────────────────────────

export type TrainingDifficulty = 1 | 2 | 3; // Lv.1结构化 / Lv.2引导式 / Lv.3自由式

export type TrendJudgment = 'improving' | 'stable' | 'worsening' | 'insufficient_data';

export interface SeverityTrendInput {
  currentSeverity: Severity;
  previousSeverity: Severity;
  /** 该症候最近出现的次数 */
  occurrenceCount: number;
}

export interface PassRateInput {
  /** 最近 N 次训练中达标次数 */
  passCount: number;
  /** 最近 N 次训练总次数 */
  totalCount: number;
}

export interface FsrsStabilityInput {
  /** 当前 stability 值 */
  currentStability: number;
  /** 前一次 stability 值 (undefined 表示只有一次记录) */
  previousStability: number | undefined;
}

export interface ComprehensiveJudgmentInput {
  severityTrend: TrendJudgment;
  passRate: PassRateInput;
  fsrsStability: FsrsStabilityInput | null;
}

export type ComprehensiveJudgment =
  | 'significant_improvement'  // ↑↑ 明显改善
  | 'improving'                // ↑ 改善
  | 'stable'                   // → 稳定
  | 'possible_worsening'       // ↓? 可能恶化
  | 'worsening'                // ↓ 恶化
  | 'worsening_trend'          // ↓ 恶化趋势
  | 'insufficient_data';       // 数据不足

export interface DeteriorationCheckInput {
  syndromeId: string;
  currentSeverity: Severity;
  previousSeverity: Severity;
  /** 是否之前已降至 L1 */
  wasResolvedToL1: boolean;
  /** 连续未达标次数 */
  consecutiveFailures: number;
  /** 连续达标后连续失败次数 (反弹) */
  reboundPattern: boolean;
  /** 间隔天数(距上次诊断) */
  gapDays: number;
  /** 新并发症候数 */
  newConcurrentSyndromes: number;
}

export type DeteriorationSignal =
  | 'relapse'           // 复发
  | 'worsening'         // 恶化
  | 'new_concurrent'    // 新并发
  | 'rebound'           // 反弹
  | 'consolidation_fail' // 巩固失败
  | null;

// ─── L1: 症候选择 (优先级驱动) ──────────────────────────────

export interface SyndromeCandidate {
  syndromeId: string;
  severity: Severity;
  /** 该症候是否已被学员主动提出 */
  studentRaised: boolean;
  /** 该症候是否为本轮新诊断 */
  isNewDiagnosis: boolean;
  /** 训练次数 */
  trainingCount: number;
  /** 是否从未达标 */
  neverPassed: boolean;
  /** 距上次训练的小时数 */
  hoursSinceLastTraining: number;
  /** 是否已拒绝 */
  isRejected: boolean;
}

/**
 * 从候选症候列表中按优先级选择一个。
 * 返回 selected 症候 ID 及 selectionReason。
 */
export function selectSyndrome(candidates: SyndromeCandidate[]): {
  selected: string | null;
  reason: string;
} {
  // 过滤不可选
  const eligible = candidates.filter(c => {
    if (c.isRejected) return false;
    if (c.hoursSinceLastTraining < TRAINING_THRESHOLDS.COOLDOWN_HOURS) return false; // 24h内已训练
    return true;
  });

  if (eligible.length === 0) return { selected: null, reason: '无可选症候' };

  // 优先级 1: 学员主动提出
  const raised = eligible.find(c => c.studentRaised);
  if (raised) return { selected: raised.syndromeId, reason: '学员主动提出' };

  // 优先级 2: L3 且未训练过
  const l3Untrained = eligible.find(c => c.severity === 'L3' && c.trainingCount === 0);
  if (l3Untrained) return { selected: l3Untrained.syndromeId, reason: '严重问题且未训练' };

  // 优先级 3: 本轮新诊断
  const newDiag = eligible.find(c => c.isNewDiagnosis);
  if (newDiag) return { selected: newDiag.syndromeId, reason: '本轮新诊断' };

  // 优先级 4: 训练 ≥3 次但从未达标
  const stuck = eligible.find(c => c.trainingCount >= TRAINING_THRESHOLDS.STUCK_TRAINING_COUNT && c.neverPassed);
  if (stuck) return { selected: stuck.syndromeId, reason: '多次训练未达标' };

  // 优先级 5: 距上次训练最久
  const sorted = [...eligible].sort((a, b) => b.hoursSinceLastTraining - a.hoursSinceLastTraining);
  return { selected: sorted[0].syndromeId, reason: '上次训练距今最久' };
}

// ─── L2: 难度选择 ────────────────────────────────────────────

export interface DifficultyInput {
  /** 当前症候的训练次数 */
  trainingCount: number;
  /** 上一次训练结果 */
  lastResult: 'passed' | 'partial' | 'failed' | null;
  /** 连续达标次数 */
  consecutivePasses: number;
  /** 连续失败次数 */
  consecutiveFailures: number;
  /** 当前难度 (默认从 Lv.1 开始) */
  currentDifficulty?: TrainingDifficulty;
}

export interface DifficultyResult {
  difficulty: TrainingDifficulty;
  /** 是否需要切换教学方式 (Lv.1 连续失败) */
  shouldSwitchMethod: boolean;
  reason: string;
}

/**
 * 根据训练历史选择难度级别。
 */
export function selectDifficulty(input: DifficultyInput): DifficultyResult {
  const { trainingCount, lastResult, consecutivePasses, currentDifficulty } = input;
  const current = currentDifficulty ?? 1;

  // 首次训练 → Lv.1
  if (trainingCount === 0) {
    return { difficulty: 1, shouldSwitchMethod: false, reason: '首次训练，使用结构式' };
  }

  if (!lastResult) {
    return { difficulty: current, shouldSwitchMethod: false, reason: '无上次结果，维持当前难度' };
  }

  // 达标 → 尝试升级
  if (lastResult === 'passed') {
    if (consecutivePasses >= TRAINING_THRESHOLDS.FORCE_UPGRADE_CONSECUTIVE_PASSES && current < TRAINING_THRESHOLDS.MAX_DIFFICULTY_LEVEL) {
      // 强制升级
      const next = (current + 1) as TrainingDifficulty;
      return { difficulty: next, shouldSwitchMethod: false, reason: `连续${consecutivePasses}次达标，强制升级到Lv.${next}` };
    }
    if (consecutivePasses >= TRAINING_THRESHOLDS.TRY_UPGRADE_CONSECUTIVE_PASSES) {
      // 可以尝试升级
      const next = Math.min(current + 1, TRAINING_THRESHOLDS.MAX_DIFFICULTY_LEVEL) as TrainingDifficulty;
      return { difficulty: next, shouldSwitchMethod: false, reason: `连续达标，尝试升级到Lv.${next}` };
    }
    // 单次达标 → 维持
    return { difficulty: current, shouldSwitchMethod: false, reason: '达标，但次数不足，维持当前难度' };
  }

  // 未达标 → 降级
  if (lastResult === 'failed' || lastResult === 'partial') {
    if (current === 1) {
      // Lv.1 仍失败 → 换教学方式
      return { difficulty: 1, shouldSwitchMethod: true, reason: 'Lv.1已降至最低，建议切换教学方式' };
    }
    const prev = (current - 1) as TrainingDifficulty;
    return { difficulty: prev, shouldSwitchMethod: false, reason: `未达标，降级到Lv.${prev}` };
  }

  return { difficulty: current, shouldSwitchMethod: false, reason: '维持当前难度' };
}

// ─── 维度A: 严重度趋势 ──────────────────────────────────────

const severityOrder: Record<Severity, number> = { L1: 1, L2: 2, L3: 3 };

/**
 * 比较两次诊断的严重度判断趋势。
 */
export function classifySeverityTrend(input: SeverityTrendInput): TrendJudgment {
  const cur = severityOrder[input.currentSeverity];
  const prev = severityOrder[input.previousSeverity];

  if (cur < prev) return 'improving';        // L3→L2/L1, L2→L1
  if (cur > prev) return 'worsening';        // L1→L2/L3, L2→L3
  if (cur === prev && input.occurrenceCount > 1) return 'worsening'; // 反复出现
  return 'stable';
}

// ─── 维度B: 达标率 ──────────────────────────────────────────

/**
 * 计算达标率判断 (最近 5 次训练)
 */
export function classifyPassRate(input: PassRateInput): TrendJudgment {
  if (input.totalCount === 0) return 'insufficient_data';

  const rate = input.passCount / input.totalCount;
  if (rate >= TRAINING_THRESHOLDS.PASS_RATE_IMPROVING) return 'improving';   // ≥4/5
  if (rate >= TRAINING_THRESHOLDS.PASS_RATE_STABLE) return 'stable';      // 2-3/5
  return 'worsening';                     // ≤1/5
}

// ─── 维度C: FSRS 稳定性 ─────────────────────────────────────

export function classifyStability(input: FsrsStabilityInput): TrendJudgment {
  if (input.previousStability === undefined) return 'insufficient_data';

  if (input.currentStability > input.previousStability) return 'improving';
  if (input.currentStability < input.previousStability) return 'worsening';
  return 'stable';
}

// ─── 综合判断 ────────────────────────────────────────────────

/**
 * 三维度综合判断 (对应 training-evaluation 中的综合判断规则表)
 */
export function comprehensiveJudgment(input: ComprehensiveJudgmentInput): ComprehensiveJudgment {
  const { severityTrend, passRate, fsrsStability } = input;

  // 数据不足
  if (severityTrend === 'insufficient_data' && passRate.totalCount === 0) {
    return 'insufficient_data';
  }

  const passRateVal = passRate.totalCount > 0 ? passRate.passCount / passRate.totalCount : 0;
  const stabilityTrend = fsrsStability
    ? classifyStability(fsrsStability)
    : 'insufficient_data';

  // 严重度恶化 → 无条件恶化
  if (severityTrend === 'worsening') return 'worsening';

  // 严重度下降 + 高达标率 + 稳定度上升 → 明显改善
  if (severityTrend === 'improving' && passRateVal >= 0.6 && stabilityTrend === 'improving') {
    return 'significant_improvement';
  }

  // 严重度下降 + 达标率好 → 改善
  if (severityTrend === 'improving' && passRateVal >= 0.6) return 'improving';

  // 严重度不变 + 达标率好 + 稳定度上升 → 改善
  if (severityTrend === 'stable' && passRateVal >= 0.6 && stabilityTrend === 'improving') {
    return 'improving';
  }

  // 严重度不变 + 中等达标率 → 稳定
  if (severityTrend === 'stable' && passRateVal >= 0.4 && passRateVal < 0.6) {
    return 'stable';
  }

  // 严重度不变 + 低达标率 + 稳定度下降 → 可能恶化
  if (severityTrend === 'stable' && passRateVal <= 0.4 && stabilityTrend === 'worsening') {
    return 'possible_worsening';
  }

  // 严重度不变 + 很低达标率 + 稳定度下降 → 恶化趋势
  if (severityTrend === 'stable' && passRateVal < 0.2 && stabilityTrend === 'worsening') {
    return 'worsening_trend';
  }

  return 'stable';
}

// ─── 恶化检测 ────────────────────────────────────────────────

/**
 * 检测恶化信号并返回干预建议。
 */
export function detectDeterioration(input: DeteriorationCheckInput): {
  signal: DeteriorationSignal;
  intervention: string;
} {
  const { currentSeverity, previousSeverity, wasResolvedToL1, consecutiveFailures, reboundPattern, gapDays, newConcurrentSyndromes } = input;

  // 复发：已降至 L1 后再次 L2/L3
  if (wasResolvedToL1 && severityOrder[currentSeverity] >= 2) {
    return {
      signal: 'relapse',
      intervention: '回到 Lv.1 训练，换一种教学方式',
    };
  }

  // 恶化：连续 2 次 severity 上升
  if (severityOrder[currentSeverity] > severityOrder[previousSeverity] && consecutiveFailures >= 2) {
    return {
      signal: 'worsening',
      intervention: '停止训练该症候。改为自然语言讨论，寻找根本原因',
    };
  }

  // 新并发：新出现 ≥3 个症候
  if (newConcurrentSyndromes >= 3) {
    return {
      signal: 'new_concurrent',
      intervention: '回到诊断确认阶段，让学员挑一个最关心的先练',
    };
  }

  // 反弹：连续 3 次达标后突然连续 2 次未达标
  if (reboundPattern) {
    return {
      signal: 'rebound',
      intervention: '检查是否跳过了难度。如果是→降回之前的难度。如果不是→检查学员状态',
    };
  }

  // 巩固失败：间隔 > 7 天后 L2+
  if (gapDays > 7 && severityOrder[currentSeverity] >= 2) {
    return {
      signal: 'consolidation_fail',
      intervention: 'FSRS 稳定度不足。增加该症候的训练频率',
    };
  }

  return { signal: null, intervention: '' };
}

// ─── 教学状态迁移 ────────────────────────────────────────────

export function transitionTeachingState(
  currentState: TeachingState,
  input: {
    trainingStarted: boolean;        // 是否第一次训练开始
    consecutiveLowSeverity: number;  // 连续 severity ≤ L1 的次数
    consecutivePasses: number;       // 连续达标次数
    fsrsIntervalDays: number;        // FSRS 间隔天数
    consolidationObservations: number; // consolidation 观察轮数
    /** 突发 L2/L3 复发 */
    relapseDetected: boolean;
    /** 学员主动放弃 */
    studentAbandoned: boolean;
  },
): { newState: TeachingState; reason: string } {
  const s = currentState;

  // identified → in_progress
  if (s === 'identified' && input.trainingStarted) {
    return { newState: 'in_progress', reason: '第一次训练开始' };
  }

  // in_progress → consolidating
  if (s === 'in_progress') {
    if (input.consecutiveLowSeverity >= 3 || input.consecutivePasses >= 5) {
      return { newState: 'consolidating', reason: '连续稳定表现，进入巩固期' };
    }
  }

  // consolidating → mastered
  if (s === 'consolidating') {
    if (input.fsrsIntervalDays >= 14 && input.consolidationObservations >= 3) {
      return { newState: 'mastered', reason: 'FSRS间隔达标且稳定，确认掌握' };
    }
  }

  // 回退规则
  // mastered → in_progress (复发)
  if (s === 'mastered' && input.relapseDetected) {
    return { newState: 'in_progress', reason: '复发L2/L3，回退到训练' };
  }

  // consolidating → in_progress (FSRS到期诊断= L3)
  if (s === 'consolidating' && input.relapseDetected && input.consecutiveLowSeverity === 0) {
    return { newState: 'in_progress', reason: '巩固期诊断恶化为L3，回退' };
  }

  // in_progress → identified (学员放弃)
  if (s === 'in_progress' && input.studentAbandoned) {
    return { newState: 'identified', reason: '学员主动放弃训练该症候' };
  }

  return { newState: currentState, reason: '维持当前状态' };
}

// ─── 最小数据量检查 ─────────────────────────────────────────

export interface MinDataCheckInput {
  diagnosisCount: number;
  trainingCount: number;
  consolidationObservations: number;
}

export interface MinDataResult {
  /** 是否可以判断「改善」 */
  canClaimImprovement: boolean;
  /** 是否可以判断「稳定」 */
  canClaimStable: boolean;
  /** 是否可以判断「恶化」 */
  canClaimWorsening: boolean;
  /** 是否可以判断「掌握」 */
  canClaimMastered: boolean;
  /** 替代话术建议 */
  fallbackPhrases: string[];
}

export function checkMinimumData(input: MinDataCheckInput): MinDataResult {
  const { diagnosisCount, trainingCount, consolidationObservations } = input;

  const canClaimImprovement = diagnosisCount >= 2;
  const canClaimStable = trainingCount >= 3;
  const canClaimWorsening = diagnosisCount >= 2;
  const canClaimMastered = consolidationObservations >= 3;

  const fallbackPhrases: string[] = [];
  if (!canClaimImprovement) fallbackPhrases.push('不能说"你改善了"，可以说"你在练习中做对了方向"');
  if (!canClaimStable) fallbackPhrases.push('不能说"你稳定了"，可以说"继续训练"');
  if (!canClaimWorsening) fallbackPhrases.push('不能说"你恶化了"，一次诊断不算趋势');
  if (!canClaimMastered) fallbackPhrases.push('不能说"你掌握了"，需要至少3轮巩固观察');

  return { canClaimImprovement, canClaimStable, canClaimWorsening, canClaimMastered, fallbackPhrases };
}

// ─── 严重度辅助 ──────────────────────────────────────────────

/** Severity → 数值 */
export function severityToNum(s: Severity): number {
  return severityOrder[s];
}

/** 数值 → Severity (用于统计) */
export function numToSeverity(n: number): Severity {
  if (n <= 1.5) return 'L1';
  if (n <= 2.5) return 'L2';
  return 'L3';
}

/**
 * 从诊断历史中提取某症候的平均严重度。
 */
export function getSyndromeAvgSeverity(
  syndromeId: string,
  diagnoses: DiagnosisRow[],
): number {
  let total = 0;
  let count = 0;
  for (const d of diagnoses) {
    try {
      const syndromes = JSON.parse(d.syndromes || '[]');
      for (const s of syndromes) {
        if (s.syndrome_id === syndromeId) {
          total += severityOrder[s.severity as Severity] ?? 2;
          count++;
        }
      }
    } catch { /* skip */ }
  }
  return count > 0 ? total / count : 2;
}

// ─── 组合：生成评估结果摘要（供 chat-service 注入 system prompt）─

export interface EvaluationSummary {
  syndromeId: string;
  currentSeverity: Severity;
  previousSeverity: Severity | null;
  trend: TrendJudgment;
  comprehensiveJudgment: ComprehensiveJudgment;
  teachingState: TeachingState;
  trainingCount: number;
  passRate: number;
  deteriorationSignal: DeteriorationSignal;
  minData: MinDataResult;
  /** 供 LLM 使用的上下文注入文本 */
  contextInjection: string;
}

export function buildEvaluationSummary(
  syndromeId: string,
  inputs: {
    severityInput: SeverityTrendInput;
    passRateInput: PassRateInput;
    fsrsStability: FsrsStabilityInput | null;
    deteriorationInput: DeteriorationCheckInput;
    teachingState: TeachingState;
    stateTransitionInput: Parameters<typeof transitionTeachingState>[1];
    minDataInput: MinDataCheckInput;
  },
): EvaluationSummary {
  const severityTrend = classifySeverityTrend(inputs.severityInput);
  const comprehensiveResult = comprehensiveJudgment({
    severityTrend,
    passRate: inputs.passRateInput,
    fsrsStability: inputs.fsrsStability,
  });
  const deterioration = detectDeterioration(inputs.deteriorationInput);
  const stateTransition = transitionTeachingState(inputs.teachingState, inputs.stateTransitionInput);
  const minData = checkMinimumData(inputs.minDataInput);

  const passRate = inputs.passRateInput.totalCount > 0
    ? inputs.passRateInput.passCount / inputs.passRateInput.totalCount
    : 0;

  const contextInjection = `[训练评估（代码计算）]
症候: ${syndromeId}
严重度变化: ${inputs.severityInput.previousSeverity}→${inputs.severityInput.currentSeverity}
趋势: ${severityTrend}
综合判断: ${comprehensiveResult}
达标率: ${inputs.passRateInput.passCount}/${inputs.passRateInput.totalCount} (${Math.round(passRate * 100)}%)
教学状态: ${inputs.teachingState}→${stateTransition.newState}
恶化信号: ${deterioration.signal ?? '无'}
${deterioration.signal ? `干预建议: ${deterioration.intervention}` : ''}
${minData.fallbackPhrases.length > 0 ? `表述约束:\n${minData.fallbackPhrases.map(p => `  - ${p}`).join('\n')}` : ''}
[/训练评估]`;

  return {
    syndromeId,
    currentSeverity: inputs.severityInput.currentSeverity,
    previousSeverity: inputs.severityInput.previousSeverity,
    trend: severityTrend,
    comprehensiveJudgment: comprehensiveResult,
    teachingState: stateTransition.newState,
    trainingCount: inputs.passRateInput.totalCount,
    passRate,
    deteriorationSignal: deterioration.signal,
    minData,
    contextInjection,
  };
}

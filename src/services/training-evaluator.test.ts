/**
 * training-evaluator.ts 单元测试
 *
 * 测试目的：
 *   验证 P3-1 训练评估引擎中确定性规则函数的正确性，覆盖：
 *   - L1 症候选择 (selectSyndrome)：基于优先级的候选症候过滤与选择
 *   - L2 难度选择 (selectDifficulty)：训练历史驱动的难度升降 (1|2|3)
 *   - A 严重度趋势 (classifySeverityTrend)：两次诊断严重度比较
 *   - B 达标率计算 (classifyPassRate)：最近 N 次训练达标率
 *   - 维度C FSRS 稳定性 (classifyStability)
 *   - 综合判断 (comprehensiveJudgment)：三维度整合
 *   - 恶化检测 (detectDeterioration)：信号检测与干预建议
 *   - 教学状态迁移 (transitionTeachingState)：FSM
 *   - 最小数据量检查 (checkMinimumData)
 *   - 严重度辅助 (severityToNum / numToSeverity / getSyndromeAvgSeverity)
 *   - 评估摘要 (buildEvaluationSummary)：组合入口，含 contextInjection
 *
 *   所有被测函数均为纯函数，无需 mock 任何依赖。
 */

import {
  selectSyndrome,
  selectDifficulty,
  classifySeverityTrend,
  classifyPassRate,
  classifyStability,
  comprehensiveJudgment,
  detectDeterioration,
  transitionTeachingState,
  checkMinimumData,
  severityToNum,
  numToSeverity,
  getSyndromeAvgSeverity,
  buildEvaluationSummary,
  type SyndromeCandidate,
  type DeteriorationCheckInput,
} from './training-evaluator';
import type { DiagnosisRow } from '../types/db';

// ─── selectSyndrome (L1) ─────────────────────────────────────
describe('selectSyndrome', () => {
  const base: SyndromeCandidate = {
    syndromeId: 'S1',
    severity: 'L2',
    studentRaised: false,
    isNewDiagnosis: false,
    trainingCount: 0,
    neverPassed: false,
    hoursSinceLastTraining: 48,
    isRejected: false,
  };

  it('空候选列表返回 null', () => {
    const r = selectSyndrome([]);
    expect(r.selected).toBeNull();
    expect(r.reason).toBe('无可选症候');
  });

  it('全部被拒绝时返回 null', () => {
    const r = selectSyndrome([{ ...base, syndromeId: 'A', isRejected: true }]);
    expect(r.selected).toBeNull();
    expect(r.reason).toBe('无可选症候');
  });

  it('24h 内训练过的症候被过滤', () => {
    const r = selectSyndrome([{ ...base, syndromeId: 'A', hoursSinceLastTraining: 10 }]);
    expect(r.selected).toBeNull();
    expect(r.reason).toBe('无可选症候');
  });

  it('边界：hoursSinceLastTraining === 23 被过滤（< 24）', () => {
    const r = selectSyndrome([{ ...base, syndromeId: 'A', hoursSinceLastTraining: 23 }]);
    expect(r.selected).toBeNull();
  });

  it('边界：hoursSinceLastTraining === 24 不被过滤', () => {
    const r = selectSyndrome([{ ...base, syndromeId: 'A', hoursSinceLastTraining: 24 }]);
    expect(r.selected).toBe('A');
  });

  it('优先级1：学员主动提出的症候优先', () => {
    const r = selectSyndrome([
      { ...base, syndromeId: 'A', isNewDiagnosis: true },
      { ...base, syndromeId: 'B', studentRaised: true },
    ]);
    expect(r.selected).toBe('B');
    expect(r.reason).toBe('学员主动提出');
  });

  it('优先级顺序：学员主动提出 > L3 未训练', () => {
    const r = selectSyndrome([
      { ...base, syndromeId: 'A', severity: 'L3', trainingCount: 0 },
      { ...base, syndromeId: 'B', studentRaised: true },
    ]);
    expect(r.selected).toBe('B');
  });

  it('优先级2：L3 且未训练过的症候次之', () => {
    const r = selectSyndrome([
      { ...base, syndromeId: 'A', severity: 'L2', isNewDiagnosis: true },
      { ...base, syndromeId: 'B', severity: 'L3', trainingCount: 0 },
    ]);
    expect(r.selected).toBe('B');
    expect(r.reason).toBe('严重问题且未训练');
  });

  it('优先级3：本轮新诊断的症候', () => {
    const r = selectSyndrome([
      { ...base, syndromeId: 'A', trainingCount: 5, neverPassed: true },
      { ...base, syndromeId: 'B', isNewDiagnosis: true },
    ]);
    expect(r.selected).toBe('B');
    expect(r.reason).toBe('本轮新诊断');
  });

  it('优先级4：训练 >=3 次但从未达标', () => {
    const r = selectSyndrome([
      { ...base, syndromeId: 'A', trainingCount: 5, neverPassed: true },
      { ...base, syndromeId: 'B', trainingCount: 1, neverPassed: true },
    ]);
    expect(r.selected).toBe('A');
    expect(r.reason).toBe('多次训练未达标');
  });

  it('边界：trainingCount === 3 + neverPassed 触发优先级4', () => {
    const r = selectSyndrome([{ ...base, syndromeId: 'A', trainingCount: 3, neverPassed: true }]);
    expect(r.selected).toBe('A');
    expect(r.reason).toBe('多次训练未达标');
  });

  it('边界：trainingCount === 2 + neverPassed 不触发优先级4，落到优先级5', () => {
    const r = selectSyndrome([{ ...base, syndromeId: 'A', trainingCount: 2, neverPassed: true }]);
    expect(r.selected).toBe('A');
    expect(r.reason).toBe('上次训练距今最久');
  });

  it('优先级5：距上次训练最久的症候（默认分支）', () => {
    const r = selectSyndrome([
      { ...base, syndromeId: 'A', hoursSinceLastTraining: 30 },
      { ...base, syndromeId: 'B', hoursSinceLastTraining: 100 },
    ]);
    expect(r.selected).toBe('B');
    expect(r.reason).toBe('上次训练距今最久');
  });

  it('不修改输入数组', () => {
    const input: SyndromeCandidate[] = [
      { ...base, syndromeId: 'A', hoursSinceLastTraining: 30 },
      { ...base, syndromeId: 'B', hoursSinceLastTraining: 100 },
    ];
    selectSyndrome(input);
    expect(input[0].hoursSinceLastTraining).toBe(30);
    expect(input[1].hoursSinceLastTraining).toBe(100);
  });
});

// ─── selectDifficulty (L2) ────────────────────────────────────
describe('selectDifficulty', () => {
  it('trainingCount=0 → Lv.1 结构式', () => {
    const r = selectDifficulty({
      trainingCount: 0,
      lastResult: null,
      consecutivePasses: 0,
      consecutiveFailures: 0,
    });
    expect(r.difficulty).toBe(1);
    expect(r.shouldSwitchMethod).toBe(false);
    expect(r.reason).toContain('首次训练');
  });

  it('trainingCount>0 且 lastResult=null → 维持当前难度', () => {
    const r = selectDifficulty({
      trainingCount: 1,
      lastResult: null,
      consecutivePasses: 0,
      consecutiveFailures: 0,
      currentDifficulty: 2,
    });
    expect(r.difficulty).toBe(2);
    expect(r.shouldSwitchMethod).toBe(false);
    expect(r.reason).toContain('维持当前难度');
  });

  it('currentDifficulty 未传时默认为 1', () => {
    const r = selectDifficulty({
      trainingCount: 2,
      lastResult: 'passed',
      consecutivePasses: 1,
      consecutiveFailures: 0,
    });
    expect(r.difficulty).toBe(1);
  });

  it('passed + consecutivePasses=1 → 维持当前难度', () => {
    const r = selectDifficulty({
      trainingCount: 2,
      lastResult: 'passed',
      consecutivePasses: 1,
      consecutiveFailures: 0,
      currentDifficulty: 2,
    });
    expect(r.difficulty).toBe(2);
    expect(r.shouldSwitchMethod).toBe(false);
    expect(r.reason).toContain('维持');
  });

  it('passed + consecutivePasses=2 → 尝试升级', () => {
    const r = selectDifficulty({
      trainingCount: 3,
      lastResult: 'passed',
      consecutivePasses: 2,
      consecutiveFailures: 0,
      currentDifficulty: 1,
    });
    expect(r.difficulty).toBe(2);
    expect(r.shouldSwitchMethod).toBe(false);
    expect(r.reason).toContain('尝试升级');
  });

  it('passed + consecutivePasses=2 + currentDifficulty=3 → 上限 3（Math.min）', () => {
    const r = selectDifficulty({
      trainingCount: 3,
      lastResult: 'passed',
      consecutivePasses: 2,
      consecutiveFailures: 0,
      currentDifficulty: 3,
    });
    expect(r.difficulty).toBe(3);
  });

  it('passed + consecutivePasses=3 + currentDifficulty=1 → 强制升级到 Lv.2', () => {
    const r = selectDifficulty({
      trainingCount: 4,
      lastResult: 'passed',
      consecutivePasses: 3,
      consecutiveFailures: 0,
      currentDifficulty: 1,
    });
    expect(r.difficulty).toBe(2);
    expect(r.shouldSwitchMethod).toBe(false);
    expect(r.reason).toContain('强制升级');
  });

  it('passed + consecutivePasses=3 + currentDifficulty=2 → 强制升级到 Lv.3', () => {
    const r = selectDifficulty({
      trainingCount: 4,
      lastResult: 'passed',
      consecutivePasses: 3,
      consecutiveFailures: 0,
      currentDifficulty: 2,
    });
    expect(r.difficulty).toBe(3);
  });

  it('passed + consecutivePasses=3 + currentDifficulty=3 → 不再升级（current<3 不满足）', () => {
    // current<3 不满足，走第二个 if (>=2) 尝试升级分支，Math.min(3+1, 3)=3
    const r = selectDifficulty({
      trainingCount: 4,
      lastResult: 'passed',
      consecutivePasses: 3,
      consecutiveFailures: 0,
      currentDifficulty: 3,
    });
    expect(r.difficulty).toBe(3);
  });

  it('failed + currentDifficulty=1 → shouldSwitchMethod=true（换教学方式）', () => {
    const r = selectDifficulty({
      trainingCount: 2,
      lastResult: 'failed',
      consecutivePasses: 0,
      consecutiveFailures: 1,
      currentDifficulty: 1,
    });
    expect(r.difficulty).toBe(1);
    expect(r.shouldSwitchMethod).toBe(true);
    expect(r.reason).toContain('切换教学方式');
  });

  it('failed + currentDifficulty=2 → 降级到 Lv.1', () => {
    const r = selectDifficulty({
      trainingCount: 2,
      lastResult: 'failed',
      consecutivePasses: 0,
      consecutiveFailures: 1,
      currentDifficulty: 2,
    });
    expect(r.difficulty).toBe(1);
    expect(r.shouldSwitchMethod).toBe(false);
    expect(r.reason).toContain('降级');
  });

  it('failed + currentDifficulty=3 → 降级到 Lv.2', () => {
    const r = selectDifficulty({
      trainingCount: 2,
      lastResult: 'failed',
      consecutivePasses: 0,
      consecutiveFailures: 1,
      currentDifficulty: 3,
    });
    expect(r.difficulty).toBe(2);
  });

  it('partial 与 failed 行为一致（都触发降级）', () => {
    const r = selectDifficulty({
      trainingCount: 2,
      lastResult: 'partial',
      consecutivePasses: 0,
      consecutiveFailures: 1,
      currentDifficulty: 3,
    });
    expect(r.difficulty).toBe(2);
  });
});

// ─── classifySeverityTrend (A) ───────────────────────────────
describe('classifySeverityTrend', () => {
  it('L3→L2 → improving', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L2', previousSeverity: 'L3', occurrenceCount: 1 })).toBe('improving');
  });

  it('L3→L1 → improving', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L1', previousSeverity: 'L3', occurrenceCount: 1 })).toBe('improving');
  });

  it('L2→L1 → improving', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L1', previousSeverity: 'L2', occurrenceCount: 1 })).toBe('improving');
  });

  it('L1→L2 → worsening', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L2', previousSeverity: 'L1', occurrenceCount: 1 })).toBe('worsening');
  });

  it('L2→L3 → worsening', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L3', previousSeverity: 'L2', occurrenceCount: 1 })).toBe('worsening');
  });

  it('L1→L3 → worsening', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L3', previousSeverity: 'L1', occurrenceCount: 1 })).toBe('worsening');
  });

  it('同级 + occurrenceCount=1 → stable', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L2', previousSeverity: 'L2', occurrenceCount: 1 })).toBe('stable');
  });

  it('同级 + occurrenceCount>1 → worsening（反复出现）', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L2', previousSeverity: 'L2', occurrenceCount: 2 })).toBe('worsening');
    expect(classifySeverityTrend({ currentSeverity: 'L1', previousSeverity: 'L1', occurrenceCount: 5 })).toBe('worsening');
  });

  it('边界：occurrenceCount=0 当作 stable（不触发反复出现）', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L2', previousSeverity: 'L2', occurrenceCount: 0 })).toBe('stable');
  });

  it('边界：occurrenceCount=2 触发 worsening（>1 严格判定）', () => {
    expect(classifySeverityTrend({ currentSeverity: 'L3', previousSeverity: 'L3', occurrenceCount: 2 })).toBe('worsening');
  });

  it('不会返回 insufficient_data（该函数仅产生 improving/stable/worsening）', () => {
    const possible = new Set(['improving', 'stable', 'worsening']);
    expect(possible.has(classifySeverityTrend({ currentSeverity: 'L1', previousSeverity: 'L1', occurrenceCount: 0 }))).toBe(true);
  });
});

// ─── classifyPassRate (B) ─────────────────────────────────────
describe('classifyPassRate', () => {
  it('totalCount=0 → insufficient_data', () => {
    expect(classifyPassRate({ passCount: 0, totalCount: 0 })).toBe('insufficient_data');
  });

  it('rate >= 0.8 → improving', () => {
    expect(classifyPassRate({ passCount: 4, totalCount: 5 })).toBe('improving');
    expect(classifyPassRate({ passCount: 5, totalCount: 5 })).toBe('improving');
    expect(classifyPassRate({ passCount: 8, totalCount: 10 })).toBe('improving');
  });

  it('rate >= 0.4 且 < 0.8 → stable', () => {
    expect(classifyPassRate({ passCount: 2, totalCount: 5 })).toBe('stable');
    expect(classifyPassRate({ passCount: 3, totalCount: 5 })).toBe('stable');
  });

  it('rate < 0.4 → worsening', () => {
    expect(classifyPassRate({ passCount: 1, totalCount: 5 })).toBe('worsening');
    expect(classifyPassRate({ passCount: 0, totalCount: 5 })).toBe('worsening');
  });

  it('边界：4/5 = 0.8 → improving（>= 0.8）', () => {
    expect(classifyPassRate({ passCount: 4, totalCount: 5 })).toBe('improving');
  });

  it('边界：2/5 = 0.4 → stable（>= 0.4）', () => {
    expect(classifyPassRate({ passCount: 2, totalCount: 5 })).toBe('stable');
  });

  it('边界：1/5 = 0.2 → worsening（< 0.4）', () => {
    expect(classifyPassRate({ passCount: 1, totalCount: 5 })).toBe('worsening');
  });
});

// ─── classifyStability ───────────────────────────────────────
describe('classifyStability', () => {
  it('previousStability 未定义 → insufficient_data', () => {
    expect(classifyStability({ currentStability: 5, previousStability: undefined })).toBe('insufficient_data');
  });

  it('current > previous → improving', () => {
    expect(classifyStability({ currentStability: 5, previousStability: 3 })).toBe('improving');
  });

  it('current < previous → worsening', () => {
    expect(classifyStability({ currentStability: 2, previousStability: 5 })).toBe('worsening');
  });

  it('current === previous → stable', () => {
    expect(classifyStability({ currentStability: 5, previousStability: 5 })).toBe('stable');
  });
});

// ─── comprehensiveJudgment ────────────────────────────────────
describe('comprehensiveJudgment', () => {
  it('severityTrend=insufficient_data + totalCount=0 → insufficient_data', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'insufficient_data',
      passRate: { passCount: 0, totalCount: 0 },
      fsrsStability: null,
    });
    expect(r).toBe('insufficient_data');
  });

  it('severityTrend=worsening → 无条件 worsening（即使达标率与稳定度都好）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'worsening',
      passRate: { passCount: 5, totalCount: 5 },
      fsrsStability: { currentStability: 10, previousStability: 1 },
    });
    expect(r).toBe('worsening');
  });

  it('improving + rate>=0.6 + stability improving → significant_improvement', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'improving',
      passRate: { passCount: 3, totalCount: 5 },
      fsrsStability: { currentStability: 5, previousStability: 2 },
    });
    expect(r).toBe('significant_improvement');
  });

  it('improving + rate>=0.6 + 无 fsrsStability → improving（非 significant）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'improving',
      passRate: { passCount: 3, totalCount: 5 },
      fsrsStability: null,
    });
    expect(r).toBe('improving');
  });

  it('improving + rate<0.6 → stable（默认分支）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'improving',
      passRate: { passCount: 2, totalCount: 5 },
      fsrsStability: null,
    });
    expect(r).toBe('stable');
  });

  it('stable + rate>=0.6 + stability improving → improving', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 4, totalCount: 5 },
      fsrsStability: { currentStability: 5, previousStability: 2 },
    });
    expect(r).toBe('improving');
  });

  it('stable + 0.4<=rate<0.6 → stable', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 2, totalCount: 5 },
      fsrsStability: null,
    });
    expect(r).toBe('stable');
  });

  it('stable + rate<0.4 + stability worsening → possible_worsening', () => {
    // 注：rate=0.4 会先命中前一个 stable 分支（>=0.4 && <0.6），故此处用 0.2 严格小于 0.4
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 1, totalCount: 5 }, // 0.2
      fsrsStability: { currentStability: 1, previousStability: 5 },
    });
    expect(r).toBe('possible_worsening');
  });

  it('边界：rate=0.6 视为 >=0.6（改善阈值）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'improving',
      passRate: { passCount: 3, totalCount: 5 },
      fsrsStability: null,
    });
    expect(r).toBe('improving');
  });

  it('边界：rate=0.4 在 stable 分支视为 stable（0.4<=0.4 但 0.4 不<0.4）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 2, totalCount: 5 },
      fsrsStability: null,
    });
    expect(r).toBe('stable');
  });

  it('stable + rate=0 + stability worsening → possible_worsening（rate<=0.4 命中）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 0, totalCount: 5 },
      fsrsStability: { currentStability: 1, previousStability: 5 },
    });
    expect(r).toBe('possible_worsening');
  });

  it('stable + rate<0.2 + stability worsening 仍返回 possible_worsening（先匹配先返回）', () => {
    // 注：源码中 worsening_trend 分支被 possible_worsening 分支前置覆盖（rate<0.2 隐含 <=0.4）
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 0, totalCount: 10 }, // 0.0
      fsrsStability: { currentStability: 1, previousStability: 5 },
    });
    expect(r).toBe('possible_worsening');
  });

  it('stable + totalCount=0 + 无 fsrsStability → stable（默认分支）', () => {
    const r = comprehensiveJudgment({
      severityTrend: 'stable',
      passRate: { passCount: 0, totalCount: 0 },
      fsrsStability: null,
    });
    expect(r).toBe('stable');
  });
});

// ─── detectDeterioration ─────────────────────────────────────
describe('detectDeterioration', () => {
  const baseInput: DeteriorationCheckInput = {
    syndromeId: 'S1',
    currentSeverity: 'L1',
    previousSeverity: 'L1',
    wasResolvedToL1: false,
    consecutiveFailures: 0,
    reboundPattern: false,
    gapDays: 1,
    newConcurrentSyndromes: 0,
  };

  it('无任何恶化条件 → signal=null', () => {
    const r = detectDeterioration(baseInput);
    expect(r.signal).toBeNull();
    expect(r.intervention).toBe('');
  });

  it('复发：wasResolvedToL1 + 当前 L2 → relapse', () => {
    const r = detectDeterioration({ ...baseInput, wasResolvedToL1: true, currentSeverity: 'L2' });
    expect(r.signal).toBe('relapse');
    expect(r.intervention).toContain('Lv.1');
  });

  it('复发：wasResolvedToL1 + 当前 L3 → relapse', () => {
    const r = detectDeterioration({ ...baseInput, wasResolvedToL1: true, currentSeverity: 'L3' });
    expect(r.signal).toBe('relapse');
  });

  it('非复发：wasResolvedToL1 + 当前 L1 → 不触发 relapse', () => {
    const r = detectDeterioration({ ...baseInput, wasResolvedToL1: true, currentSeverity: 'L1' });
    expect(r.signal).not.toBe('relapse');
  });

  it('恶化：severity 上升 + consecutiveFailures>=2 → worsening', () => {
    const r = detectDeterioration({
      ...baseInput,
      currentSeverity: 'L3',
      previousSeverity: 'L2',
      consecutiveFailures: 2,
    });
    expect(r.signal).toBe('worsening');
    expect(r.intervention).toContain('停止训练');
  });

  it('边界：consecutiveFailures=2 触发 worsening', () => {
    const r = detectDeterioration({
      ...baseInput,
      currentSeverity: 'L2',
      previousSeverity: 'L1',
      consecutiveFailures: 2,
    });
    expect(r.signal).toBe('worsening');
  });

  it('非恶化：severity 上升但 consecutiveFailures=1 → 不触发 worsening', () => {
    const r = detectDeterioration({
      ...baseInput,
      currentSeverity: 'L3',
      previousSeverity: 'L2',
      consecutiveFailures: 1,
    });
    expect(r.signal).not.toBe('worsening');
  });

  it('新并发：newConcurrentSyndromes>=3 → new_concurrent', () => {
    const r = detectDeterioration({ ...baseInput, newConcurrentSyndromes: 3 });
    expect(r.signal).toBe('new_concurrent');
    expect(r.intervention).toContain('诊断确认');
  });

  it('边界：newConcurrentSyndromes=2 不触发 new_concurrent', () => {
    const r = detectDeterioration({ ...baseInput, newConcurrentSyndromes: 2 });
    expect(r.signal).not.toBe('new_concurrent');
  });

  it('反弹：reboundPattern=true → rebound', () => {
    const r = detectDeterioration({ ...baseInput, reboundPattern: true });
    expect(r.signal).toBe('rebound');
    expect(r.intervention).toContain('难度');
  });

  it('巩固失败：gapDays>7 + 当前 L2 → consolidation_fail', () => {
    const r = detectDeterioration({ ...baseInput, currentSeverity: 'L2', gapDays: 10 });
    expect(r.signal).toBe('consolidation_fail');
    expect(r.intervention).toContain('FSRS');
  });

  it('边界：gapDays=7 不触发（>7 才触发）', () => {
    const r = detectDeterioration({ ...baseInput, currentSeverity: 'L2', gapDays: 7 });
    expect(r.signal).not.toBe('consolidation_fail');
  });

  it('巩固失败：gapDays>7 + 当前 L1 不触发（需要 >= L2）', () => {
    const r = detectDeterioration({ ...baseInput, currentSeverity: 'L1', gapDays: 10 });
    expect(r.signal).not.toBe('consolidation_fail');
  });

  it('优先级：relapse 高于 worsening', () => {
    const r = detectDeterioration({
      ...baseInput,
      wasResolvedToL1: true,
      currentSeverity: 'L3',
      previousSeverity: 'L2',
      consecutiveFailures: 3,
    });
    expect(r.signal).toBe('relapse');
  });

  it('优先级：worsening 高于 new_concurrent', () => {
    const r = detectDeterioration({
      ...baseInput,
      currentSeverity: 'L3',
      previousSeverity: 'L2',
      consecutiveFailures: 2,
      newConcurrentSyndromes: 5,
    });
    expect(r.signal).toBe('worsening');
  });

  it('优先级：new_concurrent 高于 rebound', () => {
    const r = detectDeterioration({
      ...baseInput,
      newConcurrentSyndromes: 3,
      reboundPattern: true,
    });
    expect(r.signal).toBe('new_concurrent');
  });
});

// ─── transitionTeachingState (FSM) ────────────────────────────
describe('transitionTeachingState', () => {
  const baseInput = {
    trainingStarted: false,
    consecutiveLowSeverity: 0,
    consecutivePasses: 0,
    fsrsIntervalDays: 0,
    consolidationObservations: 0,
    relapseDetected: false,
    studentAbandoned: false,
  };

  it('identified + trainingStarted → in_progress', () => {
    const r = transitionTeachingState('identified', { ...baseInput, trainingStarted: true });
    expect(r.newState).toBe('in_progress');
    expect(r.reason).toContain('第一次训练');
  });

  it('identified + 无 trainingStarted → 维持 identified', () => {
    const r = transitionTeachingState('identified', baseInput);
    expect(r.newState).toBe('identified');
    expect(r.reason).toContain('维持');
  });

  it('in_progress + consecutiveLowSeverity>=3 → consolidating', () => {
    const r = transitionTeachingState('in_progress', { ...baseInput, consecutiveLowSeverity: 3 });
    expect(r.newState).toBe('consolidating');
    expect(r.reason).toContain('巩固期');
  });

  it('in_progress + consecutivePasses>=5 → consolidating', () => {
    const r = transitionTeachingState('in_progress', { ...baseInput, consecutivePasses: 5 });
    expect(r.newState).toBe('consolidating');
  });

  it('边界：consecutiveLowSeverity=2 不触发，维持 in_progress', () => {
    const r = transitionTeachingState('in_progress', { ...baseInput, consecutiveLowSeverity: 2 });
    expect(r.newState).toBe('in_progress');
  });

  it('边界：consecutivePasses=4 不触发，维持 in_progress', () => {
    const r = transitionTeachingState('in_progress', { ...baseInput, consecutivePasses: 4 });
    expect(r.newState).toBe('in_progress');
  });

  it('consolidating + fsrsIntervalDays>=14 且 observations>=3 → mastered', () => {
    const r = transitionTeachingState('consolidating', {
      ...baseInput,
      fsrsIntervalDays: 14,
      consolidationObservations: 3,
    });
    expect(r.newState).toBe('mastered');
    expect(r.reason).toContain('掌握');
  });

  it('consolidating + fsrsIntervalDays=13 → 维持', () => {
    const r = transitionTeachingState('consolidating', {
      ...baseInput,
      fsrsIntervalDays: 13,
      consolidationObservations: 3,
    });
    expect(r.newState).toBe('consolidating');
  });

  it('consolidating + observations=2 → 维持', () => {
    const r = transitionTeachingState('consolidating', {
      ...baseInput,
      fsrsIntervalDays: 14,
      consolidationObservations: 2,
    });
    expect(r.newState).toBe('consolidating');
  });

  it('mastered + relapseDetected → in_progress（复发回退）', () => {
    const r = transitionTeachingState('mastered', { ...baseInput, relapseDetected: true });
    expect(r.newState).toBe('in_progress');
    expect(r.reason).toContain('复发');
  });

  it('consolidating + relapseDetected + consecutiveLowSeverity=0 → in_progress', () => {
    const r = transitionTeachingState('consolidating', {
      ...baseInput,
      relapseDetected: true,
      consecutiveLowSeverity: 0,
    });
    expect(r.newState).toBe('in_progress');
    expect(r.reason).toContain('巩固期诊断恶化');
  });

  it('in_progress + studentAbandoned → identified', () => {
    const r = transitionTeachingState('in_progress', { ...baseInput, studentAbandoned: true });
    expect(r.newState).toBe('identified');
    expect(r.reason).toContain('放弃');
  });

  it('mastered 无 relapseDetected → 维持 mastered', () => {
    const r = transitionTeachingState('mastered', baseInput);
    expect(r.newState).toBe('mastered');
  });
});

// ─── checkMinimumData ────────────────────────────────────────
describe('checkMinimumData', () => {
  it('全部数据不足时返回 4 条 fallbackPhrases', () => {
    const r = checkMinimumData({
      diagnosisCount: 0,
      trainingCount: 0,
      consolidationObservations: 0,
    });
    expect(r.canClaimImprovement).toBe(false);
    expect(r.canClaimStable).toBe(false);
    expect(r.canClaimWorsening).toBe(false);
    expect(r.canClaimMastered).toBe(false);
    expect(r.fallbackPhrases).toHaveLength(4);
    expect(r.fallbackPhrases.some(p => p.includes('改善'))).toBe(true);
    expect(r.fallbackPhrases.some(p => p.includes('稳定'))).toBe(true);
    expect(r.fallbackPhrases.some(p => p.includes('恶化'))).toBe(true);
    expect(r.fallbackPhrases.some(p => p.includes('掌握'))).toBe(true);
  });

  it('diagnosisCount=2 → canClaimImprovement 与 canClaimWorsening 都为 true', () => {
    const r = checkMinimumData({
      diagnosisCount: 2,
      trainingCount: 0,
      consolidationObservations: 0,
    });
    expect(r.canClaimImprovement).toBe(true);
    expect(r.canClaimWorsening).toBe(true);
    expect(r.canClaimStable).toBe(false);
    expect(r.canClaimMastered).toBe(false);
    expect(r.fallbackPhrases).toHaveLength(2);
  });

  it('trainingCount=3 → canClaimStable=true', () => {
    const r = checkMinimumData({
      diagnosisCount: 0,
      trainingCount: 3,
      consolidationObservations: 0,
    });
    expect(r.canClaimStable).toBe(true);
  });

  it('consolidationObservations=3 → canClaimMastered=true', () => {
    const r = checkMinimumData({
      diagnosisCount: 0,
      trainingCount: 0,
      consolidationObservations: 3,
    });
    expect(r.canClaimMastered).toBe(true);
  });

  it('全部满足 → fallbackPhrases 为空', () => {
    const r = checkMinimumData({
      diagnosisCount: 5,
      trainingCount: 5,
      consolidationObservations: 3,
    });
    expect(r.canClaimImprovement).toBe(true);
    expect(r.canClaimStable).toBe(true);
    expect(r.canClaimWorsening).toBe(true);
    expect(r.canClaimMastered).toBe(true);
    expect(r.fallbackPhrases).toHaveLength(0);
  });

  it('边界：diagnosisCount=1 仍不能声称改善/恶化', () => {
    const r = checkMinimumData({
      diagnosisCount: 1,
      trainingCount: 5,
      consolidationObservations: 5,
    });
    expect(r.canClaimImprovement).toBe(false);
    expect(r.canClaimWorsening).toBe(false);
  });

  it('边界：trainingCount=2 仍不能声称稳定', () => {
    const r = checkMinimumData({
      diagnosisCount: 5,
      trainingCount: 2,
      consolidationObservations: 5,
    });
    expect(r.canClaimStable).toBe(false);
  });
});

// ─── severityToNum ──────────────────────────────────────────
describe('severityToNum', () => {
  it('L1→1, L2→2, L3→3', () => {
    expect(severityToNum('L1')).toBe(1);
    expect(severityToNum('L2')).toBe(2);
    expect(severityToNum('L3')).toBe(3);
  });
});

// ─── numToSeverity ───────────────────────────────────────────
describe('numToSeverity', () => {
  it('n<=1.5 → L1', () => {
    expect(numToSeverity(1)).toBe('L1');
    expect(numToSeverity(1.5)).toBe('L1');
  });

  it('1.5 < n <= 2.5 → L2', () => {
    expect(numToSeverity(2)).toBe('L2');
    expect(numToSeverity(2.5)).toBe('L2');
  });

  it('n > 2.5 → L3', () => {
    expect(numToSeverity(3)).toBe('L3');
    expect(numToSeverity(2.6)).toBe('L3');
  });
});

// ─── getSyndromeAvgSeverity ──────────────────────────────────
describe('getSyndromeAvgSeverity', () => {
  const mkRow = (syndromes: string): DiagnosisRow => ({
    id: 'd1',
    session_id: 's1',
    message_id: 'm1',
    syndromes,
    suggested_actions: '[]',
    root_cause_analysis: null,
    next_focus: null,
    confidence: 1,
    teaching_progress: null,
    target_ref_type: null,
    target_ref_id: null,
    timestamp: 0,
    created_at: 0,
    current_teaching_focus_id: null,
    focus_reason: null,
  });

  it('空诊断列表返回默认 2', () => {
    expect(getSyndromeAvgSeverity('S1', [])).toBe(2);
  });

  it('单条诊断命中 S1 (L3) → 3', () => {
    const row = mkRow(JSON.stringify([{ syndrome_id: 'S1', severity: 'L3' }]));
    expect(getSyndromeAvgSeverity('S1', [row])).toBe(3);
  });

  it('多条诊断计算平均值', () => {
    const rows = [
      mkRow(JSON.stringify([{ syndrome_id: 'S1', severity: 'L1' }])),
      mkRow(JSON.stringify([{ syndrome_id: 'S1', severity: 'L3' }])),
    ];
    expect(getSyndromeAvgSeverity('S1', rows)).toBe(2); // (1+3)/2
  });

  it('未命中症候返回默认 2', () => {
    const row = mkRow(JSON.stringify([{ syndrome_id: 'S2', severity: 'L3' }]));
    expect(getSyndromeAvgSeverity('S1', [row])).toBe(2);
  });

  it('JSON 解析失败时跳过该行（不抛错）', () => {
    const rows = [
      mkRow('not-a-json'),
      mkRow(JSON.stringify([{ syndrome_id: 'S1', severity: 'L2' }])),
    ];
    expect(getSyndromeAvgSeverity('S1', rows)).toBe(2);
  });

  it('syndromes 字段为空字符串返回默认 2', () => {
    const row = mkRow('');
    expect(getSyndromeAvgSeverity('S1', [row])).toBe(2);
  });

  it('同一条诊断中包含多个症候时只匹配目标症候', () => {
    const row = mkRow(JSON.stringify([
      { syndrome_id: 'S2', severity: 'L1' },
      { syndrome_id: 'S1', severity: 'L3' },
    ]));
    expect(getSyndromeAvgSeverity('S1', [row])).toBe(3);
  });
});

// ─── buildEvaluationSummary ──────────────────────────────────
describe('buildEvaluationSummary', () => {
  it('构建完整摘要：所有字段正确填充', () => {
    const summary = buildEvaluationSummary('S1', {
      severityInput: { currentSeverity: 'L2', previousSeverity: 'L3', occurrenceCount: 1 },
      passRateInput: { passCount: 4, totalCount: 5 },
      fsrsStability: { currentStability: 5, previousStability: 2 },
      deteriorationInput: {
        syndromeId: 'S1',
        currentSeverity: 'L2',
        previousSeverity: 'L3',
        wasResolvedToL1: false,
        consecutiveFailures: 0,
        reboundPattern: false,
        gapDays: 1,
        newConcurrentSyndromes: 0,
      },
      teachingState: 'in_progress',
      stateTransitionInput: {
        trainingStarted: false,
        consecutiveLowSeverity: 3,
        consecutivePasses: 0,
        fsrsIntervalDays: 0,
        consolidationObservations: 0,
        relapseDetected: false,
        studentAbandoned: false,
      },
      minDataInput: {
        diagnosisCount: 2,
        trainingCount: 5,
        consolidationObservations: 0,
      },
    });

    expect(summary.syndromeId).toBe('S1');
    expect(summary.currentSeverity).toBe('L2');
    expect(summary.previousSeverity).toBe('L3');
    expect(summary.trend).toBe('improving');
    expect(summary.comprehensiveJudgment).toBe('significant_improvement');
    expect(summary.teachingState).toBe('consolidating');
    expect(summary.trainingCount).toBe(5);
    expect(summary.passRate).toBeCloseTo(0.8, 5);
    expect(summary.deteriorationSignal).toBeNull();
    expect(summary.minData.canClaimImprovement).toBe(true);
    expect(summary.minData.canClaimStable).toBe(true);
    expect(summary.minData.canClaimWorsening).toBe(true);
    expect(summary.minData.canClaimMastered).toBe(false);
  });

  it('contextInjection 字段包含关键信息', () => {
    const summary = buildEvaluationSummary('S1', {
      severityInput: { currentSeverity: 'L1', previousSeverity: 'L2', occurrenceCount: 1 },
      passRateInput: { passCount: 1, totalCount: 5 },
      fsrsStability: { currentStability: 1, previousStability: 5 },
      deteriorationInput: {
        syndromeId: 'S1',
        currentSeverity: 'L1',
        previousSeverity: 'L1',
        wasResolvedToL1: false,
        consecutiveFailures: 0,
        reboundPattern: false,
        gapDays: 1,
        newConcurrentSyndromes: 0,
      },
      teachingState: 'in_progress',
      stateTransitionInput: {
        trainingStarted: false,
        consecutiveLowSeverity: 0,
        consecutivePasses: 0,
        fsrsIntervalDays: 0,
        consolidationObservations: 0,
        relapseDetected: false,
        studentAbandoned: false,
      },
      minDataInput: {
        diagnosisCount: 0,
        trainingCount: 0,
        consolidationObservations: 0,
      },
    });

    expect(summary.contextInjection).toContain('[训练评估');
    expect(summary.contextInjection).toContain('症候: S1');
    expect(summary.contextInjection).toContain('严重度变化: L2→L1');
    expect(summary.contextInjection).toContain('趋势: improving');
    expect(summary.contextInjection).toContain('达标率: 1/5');
    expect(summary.contextInjection).toContain('教学状态: in_progress');
    expect(summary.contextInjection).toContain('恶化信号: 无');
    expect(summary.contextInjection).toContain('表述约束');
    expect(summary.contextInjection).toContain('[/训练评估]');
  });

  it('contextInjection 包含恶化干预建议（当有恶化信号时）', () => {
    const summary = buildEvaluationSummary('S1', {
      severityInput: { currentSeverity: 'L1', previousSeverity: 'L1', occurrenceCount: 1 },
      passRateInput: { passCount: 5, totalCount: 5 },
      fsrsStability: null,
      deteriorationInput: {
        syndromeId: 'S1',
        currentSeverity: 'L2',
        previousSeverity: 'L1',
        wasResolvedToL1: true,
        consecutiveFailures: 0,
        reboundPattern: false,
        gapDays: 1,
        newConcurrentSyndromes: 0,
      },
      teachingState: 'mastered',
      stateTransitionInput: {
        trainingStarted: false,
        consecutiveLowSeverity: 0,
        consecutivePasses: 0,
        fsrsIntervalDays: 0,
        consolidationObservations: 0,
        relapseDetected: true,
        studentAbandoned: false,
      },
      minDataInput: {
        diagnosisCount: 2,
        trainingCount: 5,
        consolidationObservations: 3,
      },
    });

    expect(summary.deteriorationSignal).toBe('relapse');
    expect(summary.teachingState).toBe('in_progress'); // mastered + relapse → in_progress
    expect(summary.contextInjection).toContain('恶化信号: relapse');
    expect(summary.contextInjection).toContain('干预建议');
    expect(summary.contextInjection).toContain('回到 Lv.1 训练');
  });

  it('passRate=0 且 totalCount=0 时不崩，contextInjection 显示 0%', () => {
    const summary = buildEvaluationSummary('S1', {
      severityInput: { currentSeverity: 'L1', previousSeverity: 'L1', occurrenceCount: 1 },
      passRateInput: { passCount: 0, totalCount: 0 },
      fsrsStability: null,
      deteriorationInput: {
        syndromeId: 'S1',
        currentSeverity: 'L1',
        previousSeverity: 'L1',
        wasResolvedToL1: false,
        consecutiveFailures: 0,
        reboundPattern: false,
        gapDays: 1,
        newConcurrentSyndromes: 0,
      },
      teachingState: 'identified',
      stateTransitionInput: {
        trainingStarted: false,
        consecutiveLowSeverity: 0,
        consecutivePasses: 0,
        fsrsIntervalDays: 0,
        consolidationObservations: 0,
        relapseDetected: false,
        studentAbandoned: false,
      },
      minDataInput: {
        diagnosisCount: 0,
        trainingCount: 0,
        consolidationObservations: 0,
      },
    });

    expect(summary.passRate).toBe(0);
    // 注：severityTrend='stable'（L1→L1, occurrenceCount=1）+ totalCount=0
    //     未命中 comprehensiveJudgment 中的 insufficient_data 分支（需 severityTrend='insufficient_data'）
    //     落到默认 'stable'
    expect(summary.comprehensiveJudgment).toBe('stable');
    expect(summary.contextInjection).toContain('达标率: 0/0');
    expect(summary.contextInjection).toContain('0%');
  });

  it('训练计数与 passRateInput.totalCount 一致', () => {
    const summary = buildEvaluationSummary('S1', {
      severityInput: { currentSeverity: 'L1', previousSeverity: 'L1', occurrenceCount: 1 },
      passRateInput: { passCount: 3, totalCount: 7 },
      fsrsStability: null,
      deteriorationInput: {
        syndromeId: 'S1',
        currentSeverity: 'L1',
        previousSeverity: 'L1',
        wasResolvedToL1: false,
        consecutiveFailures: 0,
        reboundPattern: false,
        gapDays: 1,
        newConcurrentSyndromes: 0,
      },
      teachingState: 'in_progress',
      stateTransitionInput: {
        trainingStarted: false,
        consecutiveLowSeverity: 0,
        consecutivePasses: 0,
        fsrsIntervalDays: 0,
        consolidationObservations: 0,
        relapseDetected: false,
        studentAbandoned: false,
      },
      minDataInput: {
        diagnosisCount: 2,
        trainingCount: 7,
        consolidationObservations: 0,
      },
    });

    expect(summary.trainingCount).toBe(7);
    expect(summary.passRate).toBeCloseTo(3 / 7, 5);
  });
});

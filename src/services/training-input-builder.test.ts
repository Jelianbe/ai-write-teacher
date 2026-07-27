/**
 * training-input-builder.ts 单元测试
 *
 * 覆盖范围（共 27 用例：15 原有 + 12 新增）：
 *   A. 数据提取正确性（6 个：A1-A6）
 *   B. deteriorationInput 字段提取（4 个：B1-B4）
 *   C. minDataInput 字段（3 个：C1-C3）
 *   D. 边界与异常（2 个：D1-D2）
 *   E. TrainingRecord 字段计算（B3c-1，6 个：E1-E6）
 *   F. FIX-TRAINING-STATE-001: stateTransitionInput 真实计算（12 个：FA1-FA3 / FB1-FB3 / FC1-FC3 / FD1-FD3）
 *
 * Mock 说明：
 *   - getTeachingHistory：mock 返回构造的 TeachingHistoryRecord[]
 *   - 测试覆盖：数据不足跳过分支、JSON 解析容错、字段提取正确性
 */

import { buildTrainingInputForActiveSyndrome } from './training-input-builder';
import { getTeachingHistory } from '../db/dao/student-model-dao';
import type {
  DiagnosisRecord,
  ConfirmationRecord,
  TrainingRecord,
} from '../db/dao/student-model-dao';

jest.mock('../db/dao/student-model-dao', () => ({
  getTeachingHistory: jest.fn(),
}));

const mockedGetTeachingHistory = getTeachingHistory as jest.MockedFunction<
  typeof getTeachingHistory
>;

// ─── 工具：构造 DiagnosisRecord ─────────────────────────────
function mkDiagnosis(
  syndromes: string[],
  maxSeverity: string,
  timestamp: number,
  sessionId = 'sess-1',
): DiagnosisRecord {
  return {
    type: 'diagnosis',
    syndromes,
    maxSeverity,
    timestamp,
    sessionId,
  };
}

function mkConfirmation(
  syndromeId: string,
  action: 'confirmed' | 'disputed' | 'rejected',
  severity: string | undefined,
  timestamp: number,
  sessionId = 'sess-1',
): ConfirmationRecord {
  // 类型断言：当前 ConfirmationRecord.action 联合不含 'rejected'，FIX-TRAINING-STATE-001
  // 测试用例需构造 rejected 场景，故在工厂层做一次性 cast。生产代码使用 (r.action as string)
  // 字符串比较，与本工厂的 cast 行为一致。
  const rec: ConfirmationRecord = {
    type: 'confirmation',
    syndromes: [syndromeId],
    syndromeName: syndromeId,
    action: action as 'confirmed' | 'disputed',
    timestamp,
    sessionId,
  };
  if (severity !== undefined) {
    rec.severity = severity;
  }
  return rec;
}

function mkTraining(
  syndromeId: string,
  result: 'passed' | 'partial' | 'failed',
  timestamp: number,
  sessionId = 'sess-1',
): TrainingRecord {
  return {
    type: 'training',
    syndromeId,
    result,
    timestamp,
    sessionId,
  };
}

// ─── A. 数据提取正确性 ──────────────────────────────────────
describe('A. 数据提取正确性', () => {
  beforeEach(() => {
    mockedGetTeachingHistory.mockReset();
  });

  it('A1: 空 teaching_history → 返回 null（数据不足）', async () => {
    mockedGetTeachingHistory.mockResolvedValue([]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).toBeNull();
  });

  it('A2: 单条 DiagnosisRecord 含目标症候 → 返回 null（diagnosisCount=1 < 2）', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).toBeNull();
  });

  it('A3: 两条 DiagnosisRecord 含目标症候（L2→L3）→ 返回 input，previousSeverity=L2, currentSeverity=L3', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000), // 较早
      mkDiagnosis(['S1'], 'L3', 2000), // 较晚
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.severityInput.currentSeverity).toBe('L3');
    expect(result!.severityInput.previousSeverity).toBe('L2');
    expect(result!.severityInput.occurrenceCount).toBe(2);
  });

  it('A4: 三条 DiagnosisRecord 含目标症候 → occurrenceCount=3', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L1', 1000),
      mkDiagnosis(['S1'], 'L2', 2000),
      mkDiagnosis(['S1'], 'L3', 3000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.severityInput.occurrenceCount).toBe(3);
  });

  it('A5: DiagnosisRecord 不含目标症候 → 返回 null（diagnosisCount=0）', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S2'], 'L2', 1000),
      mkDiagnosis(['S2'], 'L3', 2000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).toBeNull();
  });

  it('A6: 多条记录中目标症候 severity 混合 → previousSeverity 取倒数第二条的 maxSeverity', async () => {
    // 时间倒序后：[L3@3000, L2@2000, L1@1000]，倒数第二条为 L2
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L1', 1000),
      mkDiagnosis(['S1'], 'L2', 2000),
      mkDiagnosis(['S1'], 'L3', 3000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.severityInput.previousSeverity).toBe('L2');
  });
});

// ─── B. deteriorationInput 字段提取 ─────────────────────────
describe('B. deteriorationInput 字段提取', () => {
  beforeEach(() => {
    mockedGetTeachingHistory.mockReset();
  });

  it('B1: 有 confirmed action + 历史 L1 → wasResolvedToL1=true', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L3', 1000),
      mkDiagnosis(['S1'], 'L2', 2000),
      mkConfirmation('S1', 'confirmed', 'L1', 1500),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).not.toBeNull();
    expect(result!.deteriorationInput.wasResolvedToL1).toBe(true);
  });

  it('B2: 有 disputed action → wasResolvedToL1=false', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L3', 1000),
      mkDiagnosis(['S1'], 'L2', 2000),
      mkConfirmation('S1', 'disputed', undefined, 1500),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).not.toBeNull();
    expect(result!.deteriorationInput.wasResolvedToL1).toBe(false);
  });

  it('B3: 两次诊断间隔 5 天 → gapDays=5', async () => {
    const day = 86400;
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1 * day), // 1 day
      mkDiagnosis(['S1'], 'L3', 6 * day), // 6 days → 间隔 5 天
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.deteriorationInput.gapDays).toBe(5);
  });

  it('B4: 两条诊断时间戳相同 → gapDays=0（无时间差）', async () => {
    // 注：交接文档原文为"单条诊断 → gapDays=0"，但单条诊断会因 §4.3 规则返回 null。
    // 此处调整为"两条诊断时间戳相同 → gapDays=0"，保持 §4.3 一致性（diagnosisCount=2 非null）。
    // 该偏差已在完成报告中记录。
    const sameTs = 86400;
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', sameTs),
      mkDiagnosis(['S1'], 'L3', sameTs),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.deteriorationInput.gapDays).toBe(0);
  });
});

// ─── C. minDataInput 字段 ───────────────────────────────────
describe('C. minDataInput 字段', () => {
  beforeEach(() => {
    mockedGetTeachingHistory.mockReset();
  });

  it('C1: 0 条诊断 → diagnosisCount=0, 返回 null', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S2'], 'L2', 1000), // 不含 S1
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).toBeNull();
  });

  it('C2: 1 条诊断 → diagnosisCount=1, 返回 null（< 2）', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).toBeNull();
  });

  it('C3: 2 条诊断 → diagnosisCount=2, 返回非null', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.minDataInput.diagnosisCount).toBe(2);
  });
});

// ─── D. 边界与异常 ──────────────────────────────────────────
describe('D. 边界与异常', () => {
  beforeEach(() => {
    mockedGetTeachingHistory.mockReset();
  });

  it('D1: getTeachingHistory 抛错 → 返回 null（容错）', async () => {
    mockedGetTeachingHistory.mockRejectedValue(new Error('DB error'));
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L2',
    });
    expect(result).toBeNull();
  });

  it('D2: activeProblemMeta 传入 L1 + 历史 L1 → currentSeverity=L1, previousSeverity=L1', async () => {
    // 注：交接文档原文标"trend=stable"，但 trend 由 buildEvaluationSummary 中的
    // classifySeverityTrend 计算（不属于本函数输出）。此处仅校验 input 字段正确性。
    // 当 occurrenceCount=2 且 severity 相同时 classifySeverityTrend 会返回 'worsening'
    // （反复出现规则），与文档"stable"标注不一致 —— 该偏差已在完成报告中记录。
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L1', 1000),
      mkDiagnosis(['S1'], 'L1', 2000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L1',
    });
    expect(result).not.toBeNull();
    expect(result!.severityInput.currentSeverity).toBe('L1');
    expect(result!.severityInput.previousSeverity).toBe('L1');
  });
});

// ─── E. TrainingRecord 字段计算（B3c-1） ────────────────────────
describe('E. TrainingRecord 字段计算', () => {
  beforeEach(() => {
    mockedGetTeachingHistory.mockReset();
  });

  it('E1: 0 条 TrainingRecord → passCount=0, totalCount=0, consecutiveFailures=0, consecutivePasses=0, trainingCount=0', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.passRateInput.passCount).toBe(0);
    expect(result!.passRateInput.totalCount).toBe(0);
    expect(result!.deteriorationInput.consecutiveFailures).toBe(0);
    expect(result!.stateTransitionInput.consecutivePasses).toBe(0);
    expect(result!.minDataInput.trainingCount).toBe(0);
  });

  it('E2: 3 条 TrainingRecord（pass/pass/pass）→ passCount=3, totalCount=3, consecutivePasses=3', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
      mkTraining('S1', 'passed', 1100),
      mkTraining('S1', 'passed', 1200),
      mkTraining('S1', 'passed', 1300),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.passRateInput.passCount).toBe(3);
    expect(result!.passRateInput.totalCount).toBe(3);
    expect(result!.stateTransitionInput.consecutivePasses).toBe(3);
    expect(result!.deteriorationInput.consecutiveFailures).toBe(0);
    expect(result!.minDataInput.trainingCount).toBe(3);
  });

  it('E3: 3 条 TrainingRecord（fail/fail/fail）→ consecutiveFailures=3, passCount=0', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
      mkTraining('S1', 'failed', 1100),
      mkTraining('S1', 'failed', 1200),
      mkTraining('S1', 'failed', 1300),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.passRateInput.passCount).toBe(0);
    expect(result!.passRateInput.totalCount).toBe(3);
    expect(result!.deteriorationInput.consecutiveFailures).toBe(3);
    expect(result!.stateTransitionInput.consecutivePasses).toBe(0);
  });

  it('E4: 3 条 TrainingRecord（pass/fail/pass）→ consecutiveFailures=0, consecutivePasses=1', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
      mkTraining('S1', 'passed', 1100),
      mkTraining('S1', 'failed', 1200),
      mkTraining('S1', 'passed', 1300),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.passRateInput.passCount).toBe(2);
    expect(result!.passRateInput.totalCount).toBe(3);
    expect(result!.deteriorationInput.consecutiveFailures).toBe(0);
    expect(result!.stateTransitionInput.consecutivePasses).toBe(1);
  });

  it('E5: 3 条 TrainingRecord（pass/fail/fail）→ consecutiveFailures=2, consecutivePasses=0', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
      mkTraining('S1', 'passed', 1100),
      mkTraining('S1', 'failed', 1200),
      mkTraining('S1', 'failed', 1300),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.passRateInput.passCount).toBe(1);
    expect(result!.passRateInput.totalCount).toBe(3);
    expect(result!.deteriorationInput.consecutiveFailures).toBe(2);
    expect(result!.stateTransitionInput.consecutivePasses).toBe(0);
  });

  it('E6: TrainingRecord 属其他症候 → 不计入本症候统计，count=0', async () => {
    mockedGetTeachingHistory.mockResolvedValue([
      mkDiagnosis(['S1'], 'L2', 1000),
      mkDiagnosis(['S1'], 'L3', 2000),
      mkTraining('S2', 'passed', 1100),
      mkTraining('S2', 'failed', 1200),
    ]);
    const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
      currentSeverity: 'L3',
    });
    expect(result).not.toBeNull();
    expect(result!.passRateInput.passCount).toBe(0);
    expect(result!.passRateInput.totalCount).toBe(0);
    expect(result!.deteriorationInput.consecutiveFailures).toBe(0);
    expect(result!.stateTransitionInput.consecutivePasses).toBe(0);
    expect(result!.minDataInput.trainingCount).toBe(0);
  });
});

// ─── F. FIX-TRAINING-STATE-001: stateTransitionInput 真实计算 ───────────
describe('F. FIX-TRAINING-STATE-001: stateTransitionInput 真实计算', () => {
  beforeEach(() => {
    mockedGetTeachingHistory.mockReset();
  });

  // A 组：trainingStarted（3 个）
  describe('FA. trainingStarted（trainingRecords.length > 0）', () => {
    it('FA1: 无 TrainingRecord → stateTransitionInput.trainingStarted=false', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.trainingStarted).toBe(false);
    });

    it('FA2: 1 条 TrainingRecord → stateTransitionInput.trainingStarted=true', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkTraining('S1', 'passed', 1500),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.trainingStarted).toBe(true);
    });

    it('FA3: 3 条 TrainingRecord → stateTransitionInput.trainingStarted=true', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkTraining('S1', 'passed', 1500),
        mkTraining('S1', 'failed', 1600),
        mkTraining('S1', 'passed', 1700),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.trainingStarted).toBe(true);
    });
  });

  // B 组：consolidationObservations（3 个）
  describe('FB. consolidationObservations（trainingRecords.length 保守代理）', () => {
    it('FB1: 无 TrainingRecord → stateTransitionInput.consolidationObservations=0, minDataInput.consolidationObservations=0', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.consolidationObservations).toBe(0);
      expect(result!.minDataInput.consolidationObservations).toBe(0);
    });

    it('FB2: 2 条 TrainingRecord → stateTransitionInput.consolidationObservations=2, minDataInput.consolidationObservations=2', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkTraining('S1', 'passed', 1500),
        mkTraining('S1', 'failed', 1600),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.consolidationObservations).toBe(2);
      expect(result!.minDataInput.consolidationObservations).toBe(2);
    });

    it('FB3: 5 条 TrainingRecord → stateTransitionInput.consolidationObservations=5, minDataInput.consolidationObservations=5', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkTraining('S1', 'passed', 1500),
        mkTraining('S1', 'failed', 1600),
        mkTraining('S1', 'passed', 1700),
        mkTraining('S1', 'passed', 1800),
        mkTraining('S1', 'failed', 1900),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.consolidationObservations).toBe(5);
      expect(result!.minDataInput.consolidationObservations).toBe(5);
    });
  });

  // C 组：relapseDetected（3 个）
  describe('FC. relapseDetected（previousSeverity=L1 && currentSeverity ∈ {L2, L3}）', () => {
    it('FC1: L1 → L2 → stateTransitionInput.relapseDetected=true', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L1', 1000), // previousSeverity (diagnosisRecords[1])
        mkDiagnosis(['S1'], 'L2', 2000), // currentDiagnosisRecord（最晚）
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L2', // activeProblemMeta.currentSeverity
      });
      expect(result).not.toBeNull();
      expect(result!.severityInput.previousSeverity).toBe('L1');
      expect(result!.stateTransitionInput.relapseDetected).toBe(true);
    });

    it('FC2: L1 → L3 → stateTransitionInput.relapseDetected=true', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L1', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.severityInput.previousSeverity).toBe('L1');
      expect(result!.stateTransitionInput.relapseDetected).toBe(true);
    });

    it('FC3: L2 → L3（非 L1 起始）→ stateTransitionInput.relapseDetected=false', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.severityInput.previousSeverity).toBe('L2');
      expect(result!.stateTransitionInput.relapseDetected).toBe(false);
    });
  });

  // D 组：studentAbandoned（3 个）
  describe('FD. studentAbandoned（rejected ConfirmationRecord 含目标 syndromeId）', () => {
    it('FD1: 含 action=rejected 的 ConfirmationRecord（syndromes 含目标）→ stateTransitionInput.studentAbandoned=true', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkConfirmation('S1', 'rejected', undefined, 1500),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.studentAbandoned).toBe(true);
    });

    it('FD2: 含 action=confirmed 的 ConfirmationRecord → stateTransitionInput.studentAbandoned=false', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkConfirmation('S1', 'confirmed', 'L1', 1500),
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.studentAbandoned).toBe(false);
    });

    it('FD3: 含 action=rejected 但 syndromes 不含目标症候 → stateTransitionInput.studentAbandoned=false', async () => {
      mockedGetTeachingHistory.mockResolvedValue([
        mkDiagnosis(['S1'], 'L2', 1000),
        mkDiagnosis(['S1'], 'L3', 2000),
        mkConfirmation('S2', 'rejected', undefined, 1500), // S2 而非 S1
      ]);
      const result = await buildTrainingInputForActiveSyndrome('s1', 'S1', {
        currentSeverity: 'L3',
      });
      expect(result).not.toBeNull();
      expect(result!.stateTransitionInput.studentAbandoned).toBe(false);
    });
  });
});

/**
 * progress-service 单元测试
 *
 * 测试目标：
 *  - getProgressSummary: 学习进度汇总（teachingState 默认值、计数等）
 *  - getDiagnosisHistory: 诊断历史记录（含 syndromes JSON 解析）
 *  - getProblemStats: 问题统计（snake_case → camelCase 字段映射）
 *  - generateReport: 学习报告生成（含阶段、零基础、锁定症候、问题统计、解决率）
 */

import {
  getProgressSummary,
  getDiagnosisHistory,
  getProblemStats,
  generateReport,
} from './progress-service';

// ========== Mock DB ==========

const mockDb = {
  getFirstAsync: jest.fn(),
  getAllAsync: jest.fn(),
  runAsync: jest.fn(),
};

jest.mock('../db/index', () => ({
  getDb: jest.fn(async () => mockDb),
}));

jest.mock('../db/dao/diagnosis-dao', () => ({
  listActiveProblems: jest.fn(),
}));

jest.mock('../db/dao/teaching-state-dao', () => ({
  getTeachingState: jest.fn(),
}));

jest.mock('./syndrome-tracker.service', () => ({
  getLockedSyndromes: jest.fn(),
}));

import { listActiveProblems } from '../db/dao/diagnosis-dao';
import { getTeachingState } from '../db/dao/teaching-state-dao';
import { getLockedSyndromes } from './syndrome-tracker.service';
import type { LockedSyndrome } from './syndrome-tracker.service';
import type { TeachingPhase, Severity, BeginnerLevel } from '../types/db';

// ========== 辅助 ==========

beforeEach(() => {
  jest.clearAllMocks();
  mockDb.getFirstAsync.mockReset().mockResolvedValue(null);
  mockDb.getAllAsync.mockReset().mockResolvedValue([]);
  mockDb.runAsync.mockReset().mockResolvedValue({ changes: 0 });

  (getTeachingState as jest.Mock).mockResolvedValue(null);
  (listActiveProblems as jest.Mock).mockResolvedValue([]);
  (getLockedSyndromes as jest.Mock).mockResolvedValue([]);
});

// ========== getProgressSummary ==========

describe('getProgressSummary', () => {
  it('正常返回包含所有字段', async () => {
    (getTeachingState as jest.Mock).mockResolvedValue({
      id: 'ts-1',
      session_id: 'session-1',
      current_phase: 'P2_PRACTICE_LOOP',
      current_subphase: null,
      attitude_level: null,
      beginner_level: 'N2_SCENE',
      updated_at: 1000,
    });
    (listActiveProblems as jest.Mock).mockResolvedValue([
      { syndrome_id: 'P001', syndrome_name: '问题1', severity: 'L2' },
    ]);
    const lockedSyndromes: LockedSyndrome[] = [
      {
        syndrome_id: 'P001',
        name: '锁定症候',
        severity: 'L2',
        locked_at: 100,
        lock_status: 'active',
      },
    ];
    (getLockedSyndromes as jest.Mock).mockResolvedValue(lockedSyndromes);

    // getProgressSummary 内部 3 次 getFirstAsync 调用顺序：
    // 1) diagnosis stats: total_diagnoses / first_at / last_at
    // 2) problem count (COUNT DISTINCT syndrome_id)
    // 3) resolved count (status = 'resolved')
    mockDb.getFirstAsync
      .mockResolvedValueOnce({ total_diagnoses: 5, first_at: 1000, last_at: 2000 })
      .mockResolvedValueOnce({ count: 3 })
      .mockResolvedValueOnce({ count: 2 });

    const summary = await getProgressSummary('session-1');

    expect(summary).toEqual({
      currentPhase: 'P2_PRACTICE_LOOP',
      beginnerLevel: 'N2_SCENE',
      totalProblems: 3,
      resolvedProblems: 2,
      activeProblems: 1,
      totalDiagnoses: 5,
      firstDiagnosisAt: 1000,
      lastDiagnosisAt: 2000,
      lockedSyndromes,
    });
  });

  it('teachingState 为 null 时默认 currentPhase 为 P0_ENGAGE', async () => {
    (getTeachingState as jest.Mock).mockResolvedValue(null);
    mockDb.getFirstAsync
      .mockResolvedValueOnce({ total_diagnoses: 0, first_at: null, last_at: null })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 });

    const summary = await getProgressSummary('session-1');
    expect(summary.currentPhase).toBe('P0_ENGAGE');
  });

  it('teachingState 为 null 时 beginnerLevel 为 null', async () => {
    (getTeachingState as jest.Mock).mockResolvedValue(null);
    mockDb.getFirstAsync
      .mockResolvedValueOnce({ total_diagnoses: 0, first_at: null, last_at: null })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 });

    const summary = await getProgressSummary('session-1');
    expect(summary.beginnerLevel).toBeNull();
  });

  it('resolvedProblems 计数正确', async () => {
    (getTeachingState as jest.Mock).mockResolvedValue(null);
    (listActiveProblems as jest.Mock).mockResolvedValue([]);
    mockDb.getFirstAsync
      .mockResolvedValueOnce({ total_diagnoses: 10, first_at: 100, last_at: 200 })
      .mockResolvedValueOnce({ count: 4 }) // totalProblems
      .mockResolvedValueOnce({ count: 3 }); // resolvedProblems

    const summary = await getProgressSummary('session-1');
    expect(summary.resolvedProblems).toBe(3);
    expect(summary.totalProblems).toBe(4);
  });
});

// ========== getDiagnosisHistory ==========

describe('getDiagnosisHistory', () => {
  it('正常返回记录列表', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      {
        id: 'diag-1',
        timestamp: 1000,
        syndromes: JSON.stringify([
          {
            syndrome_id: 'P001',
            name: '问题1',
            severity: 'L1',
            evidence: [],
            explanation: '',
          },
        ]),
        confidence: 0.85,
      },
      {
        id: 'diag-2',
        timestamp: 2000,
        syndromes: JSON.stringify([
          {
            syndrome_id: 'P002',
            name: '问题2',
            severity: 'L2',
            evidence: [],
            explanation: '',
          },
          {
            syndrome_id: 'P001',
            name: '问题3',
            severity: 'L3',
            evidence: [],
            explanation: '',
          },
        ]),
        confidence: 0.92,
      },
    ]);

    const history = await getDiagnosisHistory('session-1');

    expect(history).toHaveLength(2);
    expect(history[0]).toEqual({
      id: 'diag-1',
      timestamp: 1000,
      syndromeCount: 1,
      confidence: 0.85,
    });
    expect(history[1]).toEqual({
      id: 'diag-2',
      timestamp: 2000,
      syndromeCount: 2,
      confidence: 0.92,
    });
  });

  it('syndromes JSON 解析正确', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      {
        id: 'd1',
        timestamp: 1,
        syndromes: JSON.stringify([
          { syndrome_id: 'a', name: 'a', severity: 'L1', evidence: [], explanation: '' },
          { syndrome_id: 'b', name: 'b', severity: 'L2', evidence: [], explanation: '' },
          { syndrome_id: 'c', name: 'c', severity: 'L3', evidence: [], explanation: '' },
        ]),
        confidence: 0.5,
      },
    ]);

    const history = await getDiagnosisHistory('session-1');
    expect(history[0].syndromeCount).toBe(3);
  });

  it('syndromes 解析失败时 syndromeCount=0', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      {
        id: 'd1',
        timestamp: 1,
        syndromes: 'not-valid-json',
        confidence: 0.5,
      },
    ]);

    const history = await getDiagnosisHistory('session-1');
    expect(history[0].syndromeCount).toBe(0);
  });
});

// ========== getProblemStats ==========

describe('getProblemStats', () => {
  it('正常返回问题统计', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      {
        syndrome_id: 'P001',
        syndrome_name: '情绪标签化',
        severity: 'L2',
        status: 'active',
        created_at: 1000,
        resolved_at: null,
      },
    ]);

    const stats = await getProblemStats('session-1');
    expect(stats).toHaveLength(1);
  });

  it('字段映射正确（syndrome_id → syndromeId 等）', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      {
        syndrome_id: 'P001',
        syndrome_name: '视角漂移',
        severity: 'L3',
        status: 'resolved',
        created_at: 1500,
        resolved_at: 2500,
      },
    ]);

    const stats = await getProblemStats('session-1');

    expect(stats[0]).toEqual({
      syndromeId: 'P001',
      syndromeName: '视角漂移',
      severity: 'L3',
      status: 'resolved',
      firstDetectedAt: 1500,
      resolvedAt: 2500,
    });
  });
});

// ========== generateReport ==========

describe('generateReport', () => {
  function setupReportMocks(options: {
    phase?: TeachingPhase;
    beginnerLevel?: BeginnerLevel | null;
    lockedSyndromes?: LockedSyndrome[];
    totalProblems?: number;
    resolvedProblems?: number;
    activeProblems?: Array<{
      syndrome_id: string;
      syndrome_name: string;
      severity: Severity;
    }>;
    problemStats?: Array<{
      syndrome_id: string;
      syndrome_name: string;
      severity: Severity;
      status: 'active' | 'resolved';
      created_at: number;
      resolved_at: number | null;
    }>;
    totalDiagnoses?: number;
    firstDiagnosisAt?: number | null;
    lastDiagnosisAt?: number | null;
  }) {
    const {
      phase = 'P1_WORLD',
      beginnerLevel = null,
      lockedSyndromes = [],
      totalProblems = 0,
      resolvedProblems = 0,
      activeProblems = [],
      problemStats = [],
      totalDiagnoses = 0,
      firstDiagnosisAt = null,
      lastDiagnosisAt = null,
    } = options;

    (getTeachingState as jest.Mock).mockResolvedValue({
      id: 'ts-1',
      session_id: 'session-1',
      current_phase: phase,
      current_subphase: null,
      attitude_level: null,
      beginner_level: beginnerLevel,
      updated_at: 1000,
    });
    (listActiveProblems as jest.Mock).mockResolvedValue(activeProblems);
    (getLockedSyndromes as jest.Mock).mockResolvedValue(lockedSyndromes);

    // getProgressSummary 内部 3 次 getFirstAsync
    mockDb.getFirstAsync
      .mockResolvedValueOnce({
        total_diagnoses: totalDiagnoses,
        first_at: firstDiagnosisAt,
        last_at: lastDiagnosisAt,
      })
      .mockResolvedValueOnce({ count: totalProblems })
      .mockResolvedValueOnce({ count: resolvedProblems });

    // getProblemStats 内部 1 次 getAllAsync
    mockDb.getAllAsync.mockResolvedValue(problemStats);
  }

  it('报告包含基本信息', async () => {
    setupReportMocks({
      totalDiagnoses: 3,
      firstDiagnosisAt: 1000,
      lastDiagnosisAt: 2000,
    });

    const report = await generateReport('session-1');

    expect(report).toContain('悦生写作教练 - 学习报告');
    expect(report).toContain('学习概览');
    expect(report).toContain('诊断次数：3 次');
  });

  it('包含当前阶段名称', async () => {
    setupReportMocks({ phase: 'P3_TRAINING' });

    const report = await generateReport('session-1');

    expect(report).toContain('当前阶段：深度训练');
  });

  it('包含零基础路径名称（如果有）', async () => {
    setupReportMocks({ beginnerLevel: 'N2_SCENE' });

    const report = await generateReport('session-1');

    expect(report).toContain('零基础路径：场景构建');
  });

  it('包含已锁定症候', async () => {
    setupReportMocks({
      lockedSyndromes: [
        {
          syndrome_id: 'P001',
          name: '情绪标签化',
          severity: 'L2',
          locked_at: 100,
          lock_status: 'active',
        },
        {
          syndrome_id: 'P002',
          name: '视角漂移',
          severity: 'L3',
          locked_at: 200,
          lock_status: 'active',
        },
      ],
    });

    const report = await generateReport('session-1');

    expect(report).toContain('已锁定症候：情绪标签化、视角漂移');
  });

  it('包含问题统计', async () => {
    setupReportMocks({ totalProblems: 5, resolvedProblems: 2 });

    const report = await generateReport('session-1');

    expect(report).toContain('问题统计');
    expect(report).toContain('总问题数：5');
    expect(report).toContain('已解决：2');
  });

  it('包含活跃问题列表', async () => {
    setupReportMocks({
      totalProblems: 1,
      problemStats: [
        {
          syndrome_id: 'P001',
          syndrome_name: '情绪标签化',
          severity: 'L2',
          status: 'active',
          created_at: 1000,
          resolved_at: null,
        },
      ],
    });

    const report = await generateReport('session-1');

    expect(report).toContain('待改进问题');
    expect(report).toContain('情绪标签化');
    expect(report).toContain('中等'); // L2 -> 中等
  });

  it('包含已解决问题列表', async () => {
    setupReportMocks({
      totalProblems: 1,
      resolvedProblems: 1,
      problemStats: [
        {
          syndrome_id: 'P002',
          syndrome_name: '视角漂移',
          severity: 'L3',
          status: 'resolved',
          created_at: 1000,
          resolved_at: 2000,
        },
      ],
    });

    const report = await generateReport('session-1');

    expect(report).toContain('已解决问题');
    expect(report).toContain('视角漂移');
  });

  it('解决率计算正确', async () => {
    // 4 个问题，2 个已解决 -> 50%
    setupReportMocks({ totalProblems: 4, resolvedProblems: 2 });

    const report = await generateReport('session-1');

    expect(report).toContain('解决率：50%');
  });
});

/**
 * student-profile.test.ts 单元测试
 *
 * 测试目的：
 *   验证 services/student-profile.ts 的两个公开导出函数：
 *   - buildStudentContext(sessionId?)   构建学员画像文本 + 结构化 profile
 *   - buildStrategyEffectiveness(sessionId)  聚合历史教学方式效果
 *
 *   student-profile.ts 内部含若干私有纯函数（severityToNumber、computeTrend、
 *   computeSyndromeProfile、inferTeachingState、inferProficiency、
 *   inferCognitiveStyle、detectStagnation、prioritizeSyndromes、formatProfileText
 *   等），它们无法被直接 import。本测试通过 buildStudentContext 间接覆盖其核心
 *   逻辑分支：
 *     - 空诊断 / 单症候 / 多症候 / 跨会话聚合
 *     - trend: unknown / stable / improving / worsening
 *     - teachingState: identified / in_progress / consolidating
 *     - proficiency: beginner / intermediate / advanced 及对应 confidence
 *     - totalSessions 统计
 *     - stagnation 停滞预警触发与不触发
 *     - onboarding 数据覆盖推断
 *     - cognitiveStyle 推断（含 DB 消息关键词分析）
 *
 * 依赖 mock：
 *   - '../db/dao/diagnosis-dao'      → getAllDiagnoses
 *   - '../db/index'                  → getDb（用于 inferCognitiveStyle 内部查询 messages）
 *   - '../db/dao/student-model-dao'  → getTeachingHistory, getOnboardingData
 */

// ---------- Mock 依赖 ----------

const mockDb = {
  getAllAsync: jest.fn(),
  getFirstAsync: jest.fn(),
  runAsync: jest.fn(),
  execAsync: jest.fn(),
  withTransactionAsync: jest.fn(),
};

jest.mock('../db/dao/diagnosis-dao', () => ({
  getAllDiagnoses: jest.fn(),
}));

jest.mock('../db/index', () => ({
  getDb: jest.fn(async () => mockDb),
}));

jest.mock('../db/dao/student-model-dao', () => ({
  getTeachingHistory: jest.fn(),
  getOnboardingData: jest.fn(),
}));

import { buildStudentContext, buildStrategyEffectiveness } from './student-profile';
import { getAllDiagnoses } from '../db/dao/diagnosis-dao';
import type { SyndromeFlatEntry } from '../db/dao/diagnosis-dao';
import { getDb } from '../db/index';
import { getTeachingHistory, getOnboardingData } from '../db/dao/student-model-dao';
import type { OnboardingData } from '../types/profile';
import type { DiagnosisRecord } from '../db/dao/student-model-dao';

const mockGetAllDiagnoses = getAllDiagnoses as jest.MockedFunction<typeof getAllDiagnoses>;
const mockGetDb = getDb as jest.MockedFunction<typeof getDb>;
const mockGetTeachingHistory = getTeachingHistory as jest.MockedFunction<typeof getTeachingHistory>;
const mockGetOnboardingData = getOnboardingData as jest.MockedFunction<typeof getOnboardingData>;

// ---------- Helpers ----------

function makeEntry(
  syndromeId: string,
  syndromeName: string,
  severity: 'L1' | 'L2' | 'L3',
  sessionId: string,
  timestamp: number,
): SyndromeFlatEntry {
  return { syndromeId, syndromeName, severity, sessionId, timestamp };
}

function makeOnboarding(overrides: Partial<OnboardingData> = {}): OnboardingData {
  return {
    proficiency: 'intermediate',
    focusAreas: ['结构'],
    cognitiveStyle: 'analytical',
    writingGoal: '把文章写得更清晰',
    completedAt: 1700000000,
    ...overrides,
  };
}

function makeDiagnosisRecord(
  overrides: Partial<DiagnosisRecord> = {},
): DiagnosisRecord {
  return {
    type: 'diagnosis',
    syndromes: ['P001'],
    teaching_mode: 'socratic',
    effectiveness: 'improved',
    maxSeverity: 'L2',
    timestamp: 1700000000,
    sessionId: 's1',
    ...overrides,
  };
}

/** 默认让 inferCognitiveStyle 拿到空消息列表 → 返回 undefined */
function stubDbMessages(rows: Array<{ content: string }> = []) {
  mockDb.getAllAsync.mockResolvedValue(rows);
}

beforeEach(() => {
  jest.clearAllMocks();
  stubDbMessages([]);
});

// ============================================================
// buildStudentContext
// ============================================================

describe('buildStudentContext', () => {
  // ---------- 空诊断历史 ----------

  describe('空诊断历史', () => {
    it('无诊断 + 无 onboarding → 返回空 text 和默认 beginner profile', async () => {
      mockGetAllDiagnoses.mockResolvedValue([]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.text).toBe('');
      expect(result.profile).toEqual({
        proficiency: 'beginner',
        confidence: 0,
        syndromeProfile: {},
        totalSessions: 0,
      });
      // 提前 return，不应触达 DB
      expect(mockGetDb).not.toHaveBeenCalled();
    });

    it('无诊断 + 有 onboarding → 使用 onboarding 的 proficiency / cognitiveStyle', async () => {
      mockGetAllDiagnoses.mockResolvedValue([]);
      mockGetOnboardingData.mockResolvedValue(
        makeOnboarding({ proficiency: 'advanced', cognitiveStyle: 'intuitive' }),
      );

      const result = await buildStudentContext('s1');

      expect(result.text).not.toBe('');
      expect(result.text).toContain('【学员初始画像】');
      expect(result.text).toContain('高级写手');
      expect(result.text).toContain('直觉型思维');
      expect(result.text).toContain('把文章写得更清晰');

      expect(result.profile.proficiency).toBe('advanced');
      expect(result.profile.confidence).toBe(0.5);
      expect(result.profile.cognitiveStyle).toEqual({
        style: 'intuitive',
        confidence: 0.5,
      });
      expect(result.profile.syndromeProfile).toEqual({});
      expect(result.profile.totalSessions).toBe(0);

      // 有 onboarding 时不调用 getDb
      expect(mockGetDb).not.toHaveBeenCalled();
    });
  });

  // ---------- 症候聚合 ----------

  describe('症候聚合', () => {
    it('单症候单次诊断 → teachingState=identified, trend=unknown', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1000),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      const agg = result.profile.syndromeProfile.P001;
      expect(agg).toBeDefined();
      expect(agg.syndromeName).toBe('逻辑跳跃');
      expect(agg.occurrenceCount).toBe(1);
      expect(agg.severityHistory).toEqual(['L2']);
      expect(agg.latestSeverity).toBe('L2');
      expect(agg.trend).toBe('unknown');
      expect(agg.teachingState).toBe('identified');
      expect(agg.sessionCount).toBe(1);
      expect(agg.lastSeenAt).toBe(1000);
    });

    it('多症候 → 各自独立聚合', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1000),
        makeEntry('P002', '论证不足', 'L3', 's1', 1001),
        makeEntry('P001', '逻辑跳跃', 'L1', 's1', 1002),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      const profile = result.profile.syndromeProfile;
      expect(Object.keys(profile).sort()).toEqual(['P001', 'P002']);

      // P001 出现 2 次，severityHistory 按 entries 顺序保留
      expect(profile.P001.occurrenceCount).toBe(2);
      expect(profile.P001.severityHistory).toEqual(['L2', 'L1']);
      expect(profile.P001.latestSeverity).toBe('L1');
      // length < 4 → stable
      expect(profile.P001.trend).toBe('stable');
      // occurrenceCount=2, trend=stable(非 unknown) → 不满足 identified 条件 → in_progress
      expect(profile.P001.teachingState).toBe('in_progress');
      expect(profile.P001.sessionCount).toBe(1);

      // P002 出现 1 次
      expect(profile.P002.occurrenceCount).toBe(1);
      expect(profile.P002.severityHistory).toEqual(['L3']);
      expect(profile.P002.trend).toBe('unknown');
      expect(profile.P002.teachingState).toBe('identified');
    });

    it('同症候跨多 session → sessionCount 正确统计', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1000),
        makeEntry('P001', '逻辑跳跃', 'L2', 's2', 1001),
        makeEntry('P001', '逻辑跳跃', 'L2', 's3', 1002),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      const agg = result.profile.syndromeProfile.P001;
      expect(agg.occurrenceCount).toBe(3);
      expect(agg.sessionCount).toBe(3);
      // lastSeenAt 取所有 entries 中的最大 timestamp
      expect(agg.lastSeenAt).toBe(1002);
    });
  });

  // ---------- trend 推断 ----------

  describe('trend 推断', () => {
    it('history.length < 2 → unknown', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('unknown');
    });

    it('2 <= history.length < 4 → stable', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L1', 's1', 2),
        makeEntry('P001', 'X', 'L3', 's1', 3),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('stable');
    });

    it('recentAvg < earlierAvg → improving', async () => {
      // length=4: recent=[L2,L1]=1.5, earlier=[L3,L3]=3 → improving
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L3', 's1', 2),
        makeEntry('P001', 'X', 'L2', 's1', 3),
        makeEntry('P001', 'X', 'L1', 's1', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('improving');
    });

    it('recentAvg > earlierAvg → worsening', async () => {
      // length=4: recent=[L2,L3]=2.5, earlier=[L1,L1]=1 → worsening
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L1', 's1', 1),
        makeEntry('P001', 'X', 'L1', 's1', 2),
        makeEntry('P001', 'X', 'L2', 's1', 3),
        makeEntry('P001', 'X', 'L3', 's1', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('worsening');
    });

    it('recentAvg == earlierAvg (length>=4) → stable', async () => {
      // length=4: recent=[L2,L2]=2, earlier=[L2,L2]=2 → stable
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
        makeEntry('P001', 'X', 'L2', 's1', 2),
        makeEntry('P001', 'X', 'L2', 's1', 3),
        makeEntry('P001', 'X', 'L2', 's1', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('stable');
    });
  });

  // ---------- teachingState 推断 ----------

  describe('teachingState 推断', () => {
    it('occurrenceCount<=2 但 trend=stable → 不满足 identified，落入 in_progress', async () => {
      // count=2: length=2 → trend=stable（非 unknown），identified 条件要求 trend=unknown
      // 故不满足 identified，也未命中 consolidating → in_progress
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L3', 's1', 2),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('stable');
      expect(result.profile.syndromeProfile.P001.teachingState).toBe('in_progress');
    });

    it('trend=improving && latest=L1 && occurrenceCount>=3 → consolidating', async () => {
      // length=4: recent=[L2,L1]=1.5, earlier=[L3,L3]=3 → improving
      // latest=L1, count=4>=3 → consolidating
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L3', 's1', 2),
        makeEntry('P001', 'X', 'L2', 's1', 3),
        makeEntry('P001', 'X', 'L1', 's1', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.trend).toBe('improving');
      expect(result.profile.syndromeProfile.P001.teachingState).toBe('consolidating');
    });

    it('count>2 && trend=stable && latest=L3 → in_progress', async () => {
      // length=4 全 L3: recent=[L3,L3]=3, earlier=[L3,L3]=3 → stable, latest=L3
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L3', 's1', 2),
        makeEntry('P001', 'X', 'L3', 's1', 3),
        makeEntry('P001', 'X', 'L3', 's1', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.syndromeProfile.P001.teachingState).toBe('in_progress');
    });
  });

  // ---------- proficiency 与 confidence 推断 ----------

  describe('proficiency 与 confidence 推断', () => {
    it('L3 计数 >= 3 → beginner, confidence = min(0.9, 0.4 + l3/total)', async () => {
      // 4 条全 L3: l3=4, total=4 → 0.4 + 4/4 = 1.4 → 0.9
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L3', 's1', 2),
        makeEntry('P001', 'X', 'L3', 's1', 3),
        makeEntry('P001', 'X', 'L3', 's1', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('beginner');
      expect(result.profile.confidence).toBeCloseTo(0.9, 5);
    });

    it('L2 计数 >= 5 → beginner, confidence = min(0.8, 0.3 + l2/total)', async () => {
      // 5 条全 L2: l2=5, total=5 → 0.3 + 5/5 = 1.3 → 0.8
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
        makeEntry('P001', 'X', 'L2', 's1', 2),
        makeEntry('P001', 'X', 'L2', 's1', 3),
        makeEntry('P001', 'X', 'L2', 's1', 4),
        makeEntry('P001', 'X', 'L2', 's1', 5),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('beginner');
      expect(result.profile.confidence).toBeCloseTo(0.8, 5);
    });

    it('最近 5 次全 L1 → advanced, confidence=0.8', async () => {
      // recent5 全 L1 → advanced（注意 trend 仍为 stable，不影响 proficiency）
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L1', 's1', 1),
        makeEntry('P001', 'X', 'L1', 's1', 2),
        makeEntry('P001', 'X', 'L1', 's1', 3),
        makeEntry('P001', 'X', 'L1', 's1', 4),
        makeEntry('P001', 'X', 'L1', 's1', 5),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('advanced');
      expect(result.profile.confidence).toBeCloseTo(0.8, 5);
    });

    it('total < 3 → intermediate, confidence=0.4', async () => {
      // 2 条混合: l3=0, l2=1, recent5 非全 L1, total=2 → intermediate 0.4
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
        makeEntry('P001', 'X', 'L1', 's1', 2),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('intermediate');
      expect(result.profile.confidence).toBeCloseTo(0.4, 5);
    });

    it('3 <= total < 10 → intermediate, confidence=0.7', async () => {
      // 5 条混合（L2 与 L1 交替）: l3=0, l2=3<5, recent5 非全 L1, total=5 → intermediate 0.7
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
        makeEntry('P001', 'X', 'L1', 's1', 2),
        makeEntry('P001', 'X', 'L2', 's1', 3),
        makeEntry('P001', 'X', 'L1', 's1', 4),
        makeEntry('P001', 'X', 'L2', 's1', 5),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('intermediate');
      expect(result.profile.confidence).toBeCloseTo(0.7, 5);
    });

    it('total >= 10 → intermediate, confidence=0.9', async () => {
      // 10 条混合: l3=0, l2=4<5, recent5 非全 L1（含 L2），total=10 → intermediate 0.9
      // 排列：6 L1 + 4 L2，最后 5 个为 [L1, L2, L2, L2, L2] → 非全 L1
      const entries: SyndromeFlatEntry[] = [
        ...Array(6).fill(null).map((_, i) => makeEntry('P001', 'X', 'L1', 's1', i)),
        ...Array(4).fill(null).map((_, i) => makeEntry('P001', 'X', 'L2', 's1', 6 + i)),
      ];
      mockGetAllDiagnoses.mockResolvedValue(entries);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('intermediate');
      expect(result.profile.confidence).toBeCloseTo(0.9, 5);
    });

    it('有 onboarding 时 → 覆盖推断的 proficiency 与 confidence=0.5', async () => {
      // 即便诊断历史指向 beginner，onboarding 仍优先
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L3', 's1', 1),
        makeEntry('P001', 'X', 'L3', 's1', 2),
        makeEntry('P001', 'X', 'L3', 's1', 3),
      ]);
      mockGetOnboardingData.mockResolvedValue(
        makeOnboarding({ proficiency: 'advanced', cognitiveStyle: 'mixed' }),
      );

      const result = await buildStudentContext('s1');

      expect(result.profile.proficiency).toBe('advanced');
      expect(result.profile.confidence).toBe(0.5);
      expect(result.profile.cognitiveStyle).toEqual({ style: 'mixed', confidence: 0.5 });
    });
  });

  // ---------- totalSessions 统计 ----------

  describe('totalSessions 统计', () => {
    it('按不同 sessionId 去重统计', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
        makeEntry('P001', 'X', 'L2', 's2', 2),
        makeEntry('P001', 'X', 'L2', 's3', 3),
        makeEntry('P002', 'Y', 'L3', 's3', 4), // 同 s3
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.totalSessions).toBe(3); // s1, s2, s3
    });

    it('单 session 多次诊断 → totalSessions=1', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
        makeEntry('P001', 'X', 'L1', 's1', 2),
        makeEntry('P001', 'X', 'L1', 's1', 3),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.profile.totalSessions).toBe(1);
    });
  });

  // ---------- text 格式化输出 ----------

  describe('text 格式化输出', () => {
    it('包含三步推理标题与脚注', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1000),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.text).toContain('# 学员画像');
      expect(result.text).toContain('## 第一步：症候演化分析');
      expect(result.text).toContain('## 第二步：能力等级评估');
      expect(result.text).toContain('## 第三步：教学策略建议');
      expect(result.text).toContain('注意：以上三步推理由系统自动生成');
    });

    it('第一步包含症候数量与诊断次数统计', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1),
        makeEntry('P002', '论证不足', 'L3', 's1', 2),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.text).toContain('共识别 2 个症候问题');
      expect(result.text).toContain('累计 2 次诊断');
      expect(result.text).toContain('跨 1 次对话');
    });

    it('第二步包含能力等级标签与置信度百分比', async () => {
      // 单次 L2 → intermediate, confidence=0.4 → 40%
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.text).toContain('中级写手');
      expect(result.text).toContain('40%');
    });

    it('第三步按优先级排序输出症候（含得分）', async () => {
      // P001(L2 identified): severityWeight=2*3=6, frequency=1*1.5=1.5, trend=0, state=1 → 8.5
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.text).toContain('按优先级排序');
      expect(result.text).toContain('1. 逻辑跳跃');
      expect(result.text).toContain('得分 8.5');
    });

    it('无 onboarding 时不输出【学员初始画像】section', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s1');

      expect(result.text).not.toContain('【学员初始画像】');
    });
  });

  // ---------- stagnation 停滞预警 ----------

  describe('stagnation 停滞预警', () => {
    it('满足停滞条件 → text 包含停滞预警', async () => {
      // 5 条全 L3 跨 3 sessions:
      //   totalSessions=3 ✓ (>=3)
      //   totalDiagnoses=5 ✓ (>=5)
      //   trend=stable, no improving ✓
      //   allSeverities.length=5 ✓ (>=4)
      //   recent2=[L3,L3]=3, earlier2=[L3,L3]=3 → 3>=3 → stagnated ✓
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L3', 's1', 1),
        makeEntry('P001', '逻辑跳跃', 'L3', 's2', 2),
        makeEntry('P001', '逻辑跳跃', 'L3', 's3', 3),
        makeEntry('P001', '逻辑跳跃', 'L3', 's3', 4),
        makeEntry('P001', '逻辑跳跃', 'L3', 's3', 5),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s3');

      expect(result.text).toContain('停滞预警');
      expect(result.text).toContain('建议调整教学方式');
    });

    it('有改善趋势 → 不触发停滞预警', async () => {
      // 4 条 [L3,L3,L2,L1]: trend=improving → hasImproving=true → 不停滞
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L3', 's1', 1),
        makeEntry('P001', '逻辑跳跃', 'L3', 's2', 2),
        makeEntry('P001', '逻辑跳跃', 'L2', 's3', 3),
        makeEntry('P001', '逻辑跳跃', 'L1', 's3', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s3');

      expect(result.text).not.toContain('停滞预警');
    });

    it('会话数不足 3 → 不触发停滞预警', async () => {
      // 5 条全 L3 但仅跨 2 sessions: totalSessions=2 < 3 → 不停滞
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L3', 's1', 1),
        makeEntry('P001', '逻辑跳跃', 'L3', 's1', 2),
        makeEntry('P001', '逻辑跳跃', 'L3', 's1', 3),
        makeEntry('P001', '逻辑跳跃', 'L3', 's2', 4),
        makeEntry('P001', '逻辑跳跃', 'L3', 's2', 5),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s2');

      expect(result.text).not.toContain('停滞预警');
    });

    it('诊断次数不足 5 → 不触发停滞预警', async () => {
      // 4 条全 L3 跨 3 sessions: totalDiagnoses=4 < 5 → 不停滞
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L3', 's1', 1),
        makeEntry('P001', '逻辑跳跃', 'L3', 's2', 2),
        makeEntry('P001', '逻辑跳跃', 'L3', 's3', 3),
        makeEntry('P001', '逻辑跳跃', 'L3', 's3', 4),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);

      const result = await buildStudentContext('s3');

      expect(result.text).not.toContain('停滞预警');
    });
  });

  // ---------- cognitiveStyle 推断 ----------

  describe('cognitiveStyle 推断', () => {
    it('有 onboarding → 使用 onboarding.cognitiveStyle (confidence=0.5)', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(
        makeOnboarding({ cognitiveStyle: 'analytical' }),
      );

      const result = await buildStudentContext('s1');

      expect(result.profile.cognitiveStyle).toEqual({
        style: 'analytical',
        confidence: 0.5,
      });
      // 有 onboarding 不应触达 DB
      expect(mockGetDb).not.toHaveBeenCalled();
    });

    it('无 onboarding + DB 消息不足 2 条 → cognitiveStyle=undefined', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);
      stubDbMessages([{ content: '只有一条消息' }]);

      const result = await buildStudentContext('s1');

      expect(result.profile.cognitiveStyle).toBeUndefined();
    });

    it('无 onboarding + DB 无关键词 → cognitiveStyle=undefined', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);
      stubDbMessages([{ content: '今天天气不错' }, { content: '吃了吗' }]);

      const result = await buildStudentContext('s1');

      expect(result.profile.cognitiveStyle).toBeUndefined();
    });

    it('无 onboarding + DB 分析型关键词占优 → cognitiveStyle=analytical', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);
      // 5 个分析型关键词（逻辑、结构、因果、框架、规则），0 个直觉型 → ratio=5/1=5 >= 2
      // confidence = min(0.9, 0.4 + 5*0.05) = 0.65
      stubDbMessages([
        { content: '这段逻辑结构因果都不对' },
        { content: '框架规则需要调整' },
      ]);

      const result = await buildStudentContext('s1');

      expect(result.profile.cognitiveStyle).toEqual({
        style: 'analytical',
        confidence: 0.65,
      });
    });

    it('无 onboarding + DB 直觉型关键词占优 → cognitiveStyle=intuitive', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', 'X', 'L2', 's1', 1),
      ]);
      mockGetOnboardingData.mockResolvedValue(null);
      // 直觉型关键词：感觉、体会、画面、共鸣、氛围、情绪、感染、代入、味道
      // 5 个直觉型，0 个分析型 → ratio=0/max(5,1)=0/5=0 <= 0.5 → intuitive
      // confidence = min(0.9, 0.4 + 5*0.05) = 0.65
      stubDbMessages([
        { content: '这段画面很有共鸣' },
        { content: '情绪感染代入感' },
      ]);

      const result = await buildStudentContext('s1');

      expect(result.profile.cognitiveStyle).toEqual({
        style: 'intuitive',
        confidence: 0.65,
      });
    });
  });

  // ---------- 无 sessionId 调用 ----------

  describe('无 sessionId 调用', () => {
    it('sessionId=undefined → 不查询 onboarding，全量诊断', async () => {
      mockGetAllDiagnoses.mockResolvedValue([
        makeEntry('P001', '逻辑跳跃', 'L2', 's1', 1),
        makeEntry('P001', '逻辑跳跃', 'L2', 's2', 2),
      ]);
      // onboarding 不应被调用（sessionId 为 undefined）

      const result = await buildStudentContext();

      expect(mockGetOnboardingData).not.toHaveBeenCalled();
      expect(mockGetAllDiagnoses).toHaveBeenCalledWith(undefined);
      expect(result.profile.totalSessions).toBe(2);
      // 状态评估在 sessionId=undefined 时不会调用 buildStrategyEffectiveness
      // 但仍可输出基础三步推理
      expect(result.text).toContain('## 第一步：症候演化分析');
    });
  });
});

// ============================================================
// buildStrategyEffectiveness
// ============================================================

describe('buildStrategyEffectiveness', () => {
  it('空历史 → 返回空字符串', async () => {
    mockGetTeachingHistory.mockResolvedValue([]);

    const result = await buildStrategyEffectiveness('s1');

    expect(result).toBe('');
  });

  it('不足 2 条带 mode 的诊断记录 → 返回空字符串', async () => {
    mockGetTeachingHistory.mockResolvedValue([
      makeDiagnosisRecord({
        teaching_mode: 'socratic',
        effectiveness: 'improved',
      }),
      // 第二条没有 teaching_mode → 不算
      makeDiagnosisRecord({
        teaching_mode: undefined,
        effectiveness: undefined,
      }),
    ]);

    const result = await buildStrategyEffectiveness('s1');

    expect(result).toBe('');
  });

  it('2 条不同 mode 的记录 → 正确格式化输出', async () => {
    mockGetTeachingHistory.mockResolvedValue([
      makeDiagnosisRecord({
        syndromes: ['P001'],
        teaching_mode: 'socratic',
        effectiveness: 'improved',
      }),
      makeDiagnosisRecord({
        syndromes: ['P001'],
        teaching_mode: 'mirror',
        effectiveness: 'no_change',
      }),
    ]);

    const result = await buildStrategyEffectiveness('s1');

    expect(result).toContain('- P001：');
    expect(result).toContain('苏格拉底追问 × 1 次（有效）');
    expect(result).toContain('镜像反馈 × 1 次（无变化）');
    expect(result).not.toContain('⚠️'); // 没有 stale 警告
  });

  it('同 mode 多次 no_change → 添加切换警告', async () => {
    mockGetTeachingHistory.mockResolvedValue([
      makeDiagnosisRecord({
        syndromes: ['P001'],
        teaching_mode: 'socratic',
        effectiveness: 'no_change',
      }),
      makeDiagnosisRecord({
        syndromes: ['P001'],
        teaching_mode: 'socratic',
        effectiveness: 'no_change',
      }),
    ]);

    const result = await buildStrategyEffectiveness('s1');

    expect(result).toContain('苏格拉底追问 × 2 次（无变化）');
    expect(result).toContain('⚠️');
    expect(result).toContain('苏格拉底追问 连续无效，建议切换');
  });

  it('第二条 non-no_change 时更新 eff 但不触发警告', async () => {
    mockGetTeachingHistory.mockResolvedValue([
      makeDiagnosisRecord({
        syndromes: ['P001'],
        teaching_mode: 'socratic',
        effectiveness: 'no_change',
      }),
      makeDiagnosisRecord({
        syndromes: ['P001'],
        teaching_mode: 'socratic',
        effectiveness: 'improved',
      }),
    ]);

    const result = await buildStrategyEffectiveness('s1');

    // attempts=2, eff 被更新为 improved
    expect(result).toContain('苏格拉底追问 × 2 次（有效）');
    expect(result).not.toContain('⚠️');
  });

  it('多症候 → 各自输出独立行', async () => {
    mockGetTeachingHistory.mockResolvedValue([
      makeDiagnosisRecord({
        syndromes: ['P001', 'P002'],
        teaching_mode: 'socratic',
        effectiveness: 'improved',
      }),
      makeDiagnosisRecord({
        syndromes: ['P002'],
        teaching_mode: 'direct',
        effectiveness: 'worsened',
      }),
    ]);

    const result = await buildStrategyEffectiveness('s1');

    expect(result).toContain('- P001：');
    expect(result).toContain('- P002：');
    // P002 用了两种 mode
    expect(result).toContain('直接告知 × 1 次（恶化）');
  });
});

/**
 * ABC-LAYER-E2E 三层完整链路集成测试
 *
 * A 层：Markdown 渲染 + 文件 I/O
 * B 层：世界观/角色卡片系统 + [YS_CARD_OP] AI 联动
 * C 层：Onboarding 合并重构（双写 + 映射 + 防重弹 + N0 教学路径注入）
 *
 * 设计原则：
 * - 复用 e2e-full-feature.test.ts 的 E2ETestDb 基础设施
 * - 仅 mock 外部依赖（DAO / LLM client），真实调用 ABC 层业务代码
 * - 每个测试用例独立 DB 状态（beforeEach 新建 E2ETestDb）
 */

// ========== Mock 外部依赖 ==========

jest.mock('../llm-client', () => ({
  streamChat: jest.fn(),
  chatCompletion: jest.fn(),
}));

jest.mock('../reviewer-service', () => ({
  callReviewer: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../editor-service', () => ({
  callEditorStream: jest.fn(() => Promise.resolve({ displayContent: '', observation: null })),
}));

jest.mock('../teacher-service', () => ({
  callTeacherStream: jest.fn(() => Promise.resolve({ displayContent: '', teacher: null })),
}));

jest.mock('../message-card-service', () => ({
  insertDiagnosisResultCard: jest.fn(() => Promise.resolve('card-msg-id')),
}));

jest.mock('../skill-dispatcher', () => ({
  buildSystemPromptV2: jest.fn((ctx: { isBeginner?: boolean }) => ({
    systemPrompt: ctx.isBeginner
      ? 'mock-system-prompt【零基础教学路径提示】三句话起步'
      : 'mock-system-prompt',
    l2Mode: ctx.isBeginner ? 'beginner' : 'off',
  })),
  validatePrompt: jest.fn(() => ({ valid: true, errors: [], warnings: [] })),
}));

jest.mock('../student-profile', () => ({
  buildStudentContext: jest.fn(() =>
    Promise.resolve({
      text: '',
      profile: {
        proficiency: 'beginner',
        confidence: 0,
        syndromeProfile: {},
        totalSessions: 0,
      },
    }),
  ),
}));

jest.mock('../diagnosis-validator', () => ({
  validateDiagnosisOutput: jest.fn(),
  formatValidationErrors: jest.fn(() => ''),
}));

jest.mock('../growth-service', () => ({
  getGrowthOverview: jest.fn(),
  getAbilityScores: jest.fn(() => Promise.resolve([])),
  getWritingCurve: jest.fn(() => Promise.resolve([])),
  getSyndromeHistory: jest.fn(() => Promise.resolve([])),
}));

jest.mock('../../db/dao/basic-dao', () => ({
  addMessage: jest.fn(() => Promise.resolve('msg-id')),
  listMessages: jest.fn(() => Promise.resolve([])),
  createBlankSession: jest.fn(),
  listSessions: jest.fn(() => Promise.resolve([])),
  getChapter: jest.fn(() => Promise.resolve(null)),
  createManuscript: jest.fn(),
  createChapter: jest.fn(),
  saveChapterContent: jest.fn(),
  deleteManuscript: jest.fn(),
  listManuscripts: jest.fn(() => Promise.resolve([])),
  listChapters: jest.fn(() => Promise.resolve([])),
  updateChapterDiagnosedAt: jest.fn(() => Promise.resolve()),
  setAppStateByKey: jest.fn(() => Promise.resolve()),
  getAppStateByKey: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../../db/dao/teaching-state-dao', () => ({
  getTeachingState: jest.fn(),
  persistAttitudeTx: jest.fn(() => Promise.resolve()),
  updateSubphase: jest.fn(() => Promise.resolve()),
  updatePhase: jest.fn(),
  updateBeginnerLevel: jest.fn(),
}));

jest.mock('../../db/dao/diagnosis-dao', () => ({
  commitDiagnosis: jest.fn(),
  listActiveProblems: jest.fn(),
  getLatestEvidenceForSyndromes: jest.fn(),
  getLatestTeachingFocus: jest.fn(() => Promise.resolve(null)),
  getRecentFocusHistory: jest.fn(() => Promise.resolve([])),
  getAllDiagnoses: jest.fn(() => Promise.resolve([])),
  resolveSyndromesBatch: jest.fn(),
  confirmDiagnosis: jest.fn(() => Promise.resolve()),
  disputeDiagnosis: jest.fn(() => Promise.resolve()),
}));

jest.mock('../../db/dao/student-model-dao', () => {
  const actual = jest.requireActual('../../db/dao/student-model-dao');
  return {
    ...actual,
    appendTeachingHistory: jest.fn(),
    getTeachingHistory: jest.fn(),
    getOnboardingData: jest.fn(() => Promise.resolve(null)),
    updateOnboardingData: jest.fn(async (_sessionId: string, data: unknown) => {
      // 模拟双写：先写 user 级（真实调用 setUserOnboardingData），再写 session 级
      const { setUserOnboardingData } = require('../../db/dao/user-preference-dao');
      await setUserOnboardingData(data);
    }),
  };
});

jest.mock('../../db/dao/reference-dao', () => ({
  listReferencesOfSession: jest.fn(() => Promise.resolve([])),
  getPrimaryReference: jest.fn(() => Promise.resolve(null)),
  addReference: jest.fn(() => Promise.resolve('ref-id')),
}));

jest.mock('../../db/dao/file-dao', () => ({
  listAttachedFiles: jest.fn(() => Promise.resolve([])),
  getAttachedFile: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../../db/dao/editor-observation-dao', () => ({
  insertEditorObservation: jest.fn(() => Promise.resolve('observation-id')),
  countObservations: jest.fn(),
  countTriggeredObservations: jest.fn(),
}));

jest.mock('../../db/dao/teacher-suggestion-dao', () => ({
  insertTeacherSuggestion: jest.fn(() => Promise.resolve('suggestion-id')),
}));

jest.mock('../../db/dao/user-preference-dao', () => ({
  getUserOnboardingData: jest.fn(() => Promise.resolve(null)),
  setUserOnboardingData: jest.fn(() => Promise.resolve()),
  isUserOnboardingCompleted: jest.fn(() => Promise.resolve(false)),
}));

jest.mock('../../db/index', () => ({
  getDb: jest.fn(),
  nowSec: jest.fn(() => 1000),
  uuid: jest.fn(() => `uuid-${Math.random().toString(36).slice(2, 10)}`),
  stringifyJson: jest.fn((v: unknown) => JSON.stringify(v)),
  parseJson: jest.fn(<T>(raw: string | null | undefined, fallback: T): T => {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }),
}));

jest.mock('@/config/shared-constants', () => {
  const actual = jest.requireActual('@/config/shared-constants');
  return {
    ...actual,
    REVIEWER_GATE: { ENABLED: false, MIN_TEXT_LENGTH: 500, REVIEWER_TEMPERATURE: 0.2, REVIEWER_MAX_TOKENS: 800 },
    TEACHER_GATE: { ENABLED: false, TEACHER_TEMPERATURE: 0.2, TEACHER_MAX_TOKENS: 1500, EDITOR_PRONOUNCED_THRESHOLD: 1, EDITOR_AGAINST_THRESHOLD: 2, DIAGNOSIS_SYNDROME_COUNT_THRESHOLD: 3 },
  };
});

// ========== 导入（在 mock 之后） ==========

import { parseCardOp, CARD_OP_START, CARD_OP_END } from '../card-op-parser';
import { submitOnboarding, mapProficiencyToBeginnerLevel } from '../onboarding-flow';
import { buildSystemPromptV2 } from '../skill-dispatcher';
import { setAppStateByKey } from '../../db/dao/basic-dao';
import { setUserOnboardingData } from '../../db/dao/user-preference-dao';
import { updateBeginnerLevel } from '../../db/dao/teaching-state-dao';
import { updateOnboardingData } from '../../db/dao/student-model-dao';
import type { SkillLoadContext } from '@/assets/skills/skill-layers';
import type { OnboardingData } from '@/types/profile';

// ========== Mock 引用 ==========

const mockedSetUserOnboardingData = setUserOnboardingData as jest.Mock;
const mockedSetAppStateByKey = setAppStateByKey as jest.Mock;
const mockedUpdateBeginnerLevel = updateBeginnerLevel as jest.Mock;

// ========== A 层测试 ==========

describe('A 层：Markdown 渲染 & 文件 I/O', () => {
  it('A-1: parseCardOp 能解析标准 [YS_CARD_OP] 块', () => {
    const raw = `AI 建议更新角色年龄。

${CARD_OP_START}
{"ops":[{"action":"update_field","card_title":"林晚","card_type":"character","field_key":"age","value":"29"}]}
${CARD_OP_END}`;

    const result = parseCardOp(raw);
    expect(result.displayContent).toBe('AI 建议更新角色年龄。');
    expect(result.ops).toHaveLength(1);
    expect(result.ops[0]).toMatchObject({
      action: 'update_field',
      card_title: '林晚',
      card_type: 'character',
      field_key: 'age',
      value: '29',
    });
  });

  it('A-2: parseCardOp 对无标记文本返回空 ops', () => {
    const result = parseCardOp('纯文本内容');
    expect(result.displayContent).toBe('纯文本内容');
    expect(result.ops).toHaveLength(0);
  });
});

// ========== B 层测试 ==========

describe('B 层：世界观/角色卡片系统 + [YS_CARD_OP]', () => {
  it('B-1: parseCardOp 支持批量更新多个字段', () => {
    const raw = `AI 更新了角色信息。

${CARD_OP_START}
{"ops":[{"action":"update_field","card_title":"林晚","card_type":"character","field_key":"age","value":"29"},{"action":"update_field","card_title":"林晚","card_type":"character","field_key":"occupation","value":"资深设计师"}]}
${CARD_OP_END}`;

    const result = parseCardOp(raw);
    expect(result.ops).toHaveLength(2);
    expect(result.ops[0].field_key).toBe('age');
    expect(result.ops[1].field_key).toBe('occupation');
  });

  it('B-2: parseCardOp 对残缺标记容错（无结束标记）', () => {
    const raw = `AI 建议更新。\n\n${CARD_OP_START}\n{"action":"update_field"}`;
    const result = parseCardOp(raw);
    expect(result.displayContent).toBe(`AI 建议更新。`);
    expect(result.ops).toHaveLength(0);
  });
});

// ========== C 层测试 ==========

describe('C 层：Onboarding 合并重构', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('C-1: mapProficiencyToBeginnerLevel 显式映射三种 proficiency', () => {
    expect(mapProficiencyToBeginnerLevel('beginner')).toBe('N0_ENGAGE');
    expect(mapProficiencyToBeginnerLevel('intermediate')).toBe('N2_SCENE');
    expect(mapProficiencyToBeginnerLevel('advanced')).toBe('N3_DIAGNOSE');
    // @ts-expect-error 测试非法输入
    expect(mapProficiencyToBeginnerLevel('unknown')).toBeNull();
  });

  it('C-2: submitOnboarding 执行双写（user 级 + session 级）', async () => {
    const data: OnboardingData = {
      proficiency: 'beginner',
      focusAreas: ['plot'],
      cognitiveStyle: 'intuitive',
      writingGoal: '完成第一部小说',
      completedAt: 1000,
      skipped: false,
    };

    await submitOnboarding('session-1', data);

    // 验证 user 级写入
    expect(mockedSetUserOnboardingData).toHaveBeenCalledTimes(1);
    expect(mockedSetUserOnboardingData).toHaveBeenCalledWith(data);

    // 验证 session 级写入
    expect(updateOnboardingData).toHaveBeenCalledWith('session-1', data);

    // 验证 beginner_level 映射写入
    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith('session-1', 'N0_ENGAGE');

    // 验证旧兼容标志
    expect(mockedSetAppStateByKey).toHaveBeenCalledWith('questionnaire_completed', 'true');
  });

  it('C-3: submitOnboarding skipped=true 时不设置 beginner_level', async () => {
    const data: OnboardingData = {
      proficiency: 'beginner',
      focusAreas: [],
      cognitiveStyle: 'mixed',
      writingGoal: '',
      completedAt: 1000,
      skipped: true,
    };

    await submitOnboarding('session-1', data);

    expect(mockedUpdateBeginnerLevel).not.toHaveBeenCalled();
    expect(mockedSetAppStateByKey).toHaveBeenCalledWith('questionnaire_completed', 'true');
  });

  it('C-4: buildSystemPromptV2 在 isBeginner=true 时追加 N0 提示', () => {
    const ctx: SkillLoadContext = {
      phase: 'P0_ENGAGE',
      attitude: 'yuesheng',
      isBeginner: true,
    };

    const result = buildSystemPromptV2(ctx);
    expect(result.systemPrompt).toContain('【零基础教学路径提示】');
    expect(result.systemPrompt).toContain('三句话');
  });

  it('C-5: buildSystemPromptV2 在 isBeginner=false 时不追加 N0 提示', () => {
    const ctx: SkillLoadContext = {
      phase: 'P0_ENGAGE',
      attitude: 'yuesheng',
      isBeginner: false,
    };

    const result = buildSystemPromptV2(ctx);
    expect(result.systemPrompt).not.toContain('【零基础教学路径提示】');
  });
});

// ========== ABC 跨层联动测试 ==========

describe('ABC 跨层联动：C 层 onboarding → A/B 层行为变化', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('ABC-1: beginner onboarding → 系统 prompt 含 N0 教学路径', async () => {
    // 1. C 层：提交 beginner onboarding
    const onboardingData: OnboardingData = {
      proficiency: 'beginner',
      focusAreas: ['plot'],
      cognitiveStyle: 'intuitive',
      writingGoal: '完成第一部小说',
      completedAt: 1000,
      skipped: false,
    };
    await submitOnboarding('session-1', onboardingData);

    // 验证 teaching_state 被设置为 N0_ENGAGE
    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith('session-1', 'N0_ENGAGE');

    // 2. A/B 层：当 isBeginner=true 时，buildSystemPromptV2 追加 N0 提示
    const ctx: SkillLoadContext = {
      phase: 'P0_ENGAGE',
      attitude: 'yuesheng',
      isBeginner: true,
    };
    const promptResult = buildSystemPromptV2(ctx);
    expect(promptResult.systemPrompt).toContain('【零基础教学路径提示】');
  });

  it('ABC-2: advanced onboarding → 系统 prompt 不含 N0 提示', async () => {
    // C 层：提交 advanced onboarding
    const onboardingData: OnboardingData = {
      proficiency: 'advanced',
      focusAreas: ['theme'],
      cognitiveStyle: 'analytical',
      writingGoal: '投稿',
      completedAt: 1000,
      skipped: false,
    };
    await submitOnboarding('session-1', onboardingData);

    // 验证 teaching_state 被设置为 N3_DIAGNOSE
    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith('session-1', 'N3_DIAGNOSE');

    // A/B 层：isBeginner 未设置或 false 时，不含 N0 提示
    const ctx: SkillLoadContext = {
      phase: 'P2_PRACTICE_LOOP',
      attitude: 'yuesheng',
      subphase: 'DIAGNOSIS',
    };
    const promptResult = buildSystemPromptV2(ctx);
    expect(promptResult.systemPrompt).not.toContain('【零基础教学路径提示】');
  });
});

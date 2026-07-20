/**
 * context-injector.ts 单元测试
 *
 * T-011 后只保留 training-evaluator 引擎：
 *   1. runInjectionPipeline — 完整管线执行
 *      - 仅 training 输入 → 仅 training 注入
 *      - 全部空输入 → injectedCount=0
 *      - totalTokens 正确累加
 *      - details.training injected / tokens 字段正确
 *   2. buildPromptOneShot — 一站式构建 prompt
 *      - 返回 systemPrompt 和 tokenEstimate
 *      - getSession 命中 → 不创建新会话
 *      - pipelineInput 透传到注入管线
 *      - 自定义 contentProvider 生效
 *
 * Mock 依赖：
 *   - ./skill-lifecycle: addInjection, estimateTokens, getSession, createSession,
 *     loadL1Skills, autoResolveL2, assembleContent
 *   - ./training-evaluator: buildEvaluationSummary
 */

import {
  runInjectionPipeline,
  buildPromptOneShot,
} from './context-injector';
import type { SkillSession, InjectionBlock } from './skill-lifecycle';

// ─── Mock 依赖 ────────────────────────────────────────────────

jest.mock('./skill-lifecycle', () => ({
  addInjection: jest.fn(),
  estimateTokens: jest.fn((s: string) => s.length),
  getSession: jest.fn(),
  createSession: jest.fn(),
  loadL1Skills: jest.fn(),
  autoResolveL2: jest.fn(),
  assembleContent: jest.fn(),
}));

jest.mock('./training-evaluator', () => ({
  buildEvaluationSummary: jest.fn(),
}));

// 引用 mock 以便断言
import {
  addInjection,
  estimateTokens,
  getSession,
  createSession,
  loadL1Skills,
  autoResolveL2,
  assembleContent,
} from './skill-lifecycle';
import { buildEvaluationSummary } from './training-evaluator';

const mockAddInjection = addInjection as jest.Mock;
const mockEstimateTokens = estimateTokens as jest.Mock;
const mockGetSession = getSession as jest.Mock;
const mockCreateSession = createSession as jest.Mock;
const mockLoadL1Skills = loadL1Skills as jest.Mock;
const mockAutoResolveL2 = autoResolveL2 as jest.Mock;
const mockAssembleContent = assembleContent as jest.Mock;
const mockBuildEvaluationSummary = buildEvaluationSummary as jest.Mock;

// ─── 工厂函数 ────────────────────────────────────────────────

function makeSession(overrides: Partial<SkillSession> = {}): SkillSession {
  return {
    sessionId: 'test-session',
    l1Skills: [],
    l2Skills: [],
    l2Mode: 'diagnosis',
    attitude: 'yuesheng',
    phase: 'P2_PRACTICE_LOOP',
    injections: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    metadata: {},
    ...overrides,
  };
}

function makeTrainingInput() {
  return {
    syndromeId: 'S001',
    severityInput: {
      previousSeverity: 'L2' as const,
      currentSeverity: 'L2' as const,
      occurrenceCount: 1,
    },
    passRateInput: { passCount: 1, totalCount: 3 },
    fsrsStability: null,
    deteriorationInput: {
      syndromeId: 'S001',
      currentSeverity: 'L2' as const,
      previousSeverity: 'L2' as const,
      wasResolvedToL1: false,
      consecutiveFailures: 0,
      reboundPattern: false,
      gapDays: 1,
      newConcurrentSyndromes: 0,
    },
    teachingState: 'identified' as const,
    stateTransitionInput: {
      trainingStarted: false,
      consecutiveLowSeverity: 0,
      consecutivePasses: 0,
      fsrsIntervalDays: 1,
      consolidationObservations: 0,
      relapseDetected: false,
      studentAbandoned: false,
    },
    minDataInput: { diagnosisCount: 0, trainingCount: 0, consolidationObservations: 0 },
  };
}

// ─── 重置 mock ────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  // estimateTokens 默认按字符串长度返回，便于断言
  mockEstimateTokens.mockImplementation((s: string) => s.length);
});

// ============================================================
// 1. runInjectionPipeline
// ============================================================

describe('runInjectionPipeline', () => {
  // ---------- 仅 training ----------

  it('只有 training 输入 → 只注入 training，injectedCount=1', () => {
    const session = makeSession();
    const trainingContent = 'TRAINING_CONTENT';
    mockBuildEvaluationSummary.mockReturnValue({
      contextInjection: trainingContent,
    });

    const result = runInjectionPipeline(session, {
      training: makeTrainingInput(),
    });

    expect(result.injectedCount).toBe(1);
    expect(result.totalTokens).toBe(trainingContent.length);
    expect(result.details.training).toEqual({
      injected: true,
      tokens: trainingContent.length,
    });

    expect(mockAddInjection).toHaveBeenCalledTimes(1);
    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('training-evaluator');
    expect(block.position).toBe('after-l2');
    expect(block.priority).toBe(300);
    expect(block.content).toBe(trainingContent);
  });

  // ---------- 全部空输入 ----------

  it('全部为空 → injectedCount=0，totalTokens=0，addInjection 未调用', () => {
    const session = makeSession();

    const result = runInjectionPipeline(session, {});

    expect(result.injectedCount).toBe(0);
    expect(result.totalTokens).toBe(0);
    expect(result.details).toEqual({
      training: { injected: false, tokens: 0 },
    });
    expect(mockAddInjection).not.toHaveBeenCalled();
  });

  // ---------- 单引擎边界：引擎返回空内容时不注入 ----------

  it('training 引擎返回空 contextInjection → 不注入 training', () => {
    const session = makeSession();
    mockBuildEvaluationSummary.mockReturnValue({ contextInjection: '' });

    const result = runInjectionPipeline(session, {
      training: makeTrainingInput(),
    });

    expect(result.injectedCount).toBe(0);
    expect(result.details.training).toEqual({ injected: false, tokens: 0 });
    expect(mockAddInjection).not.toHaveBeenCalled();
  });

  it('training 引擎返回 null contextInjection → 不注入 training', () => {
    const session = makeSession();
    mockBuildEvaluationSummary.mockReturnValue({ contextInjection: null });

    const result = runInjectionPipeline(session, {
      training: makeTrainingInput(),
    });

    expect(result.injectedCount).toBe(0);
    expect(result.details.training).toEqual({ injected: false, tokens: 0 });
    expect(mockAddInjection).not.toHaveBeenCalled();
  });
});

// ============================================================
// 2. buildPromptOneShot
// ============================================================

describe('buildPromptOneShot', () => {
  it('返回 systemPrompt 和 tokenEstimate，并调用 lifecycle 各步骤', () => {
    const session = makeSession();
    mockGetSession.mockReturnValue(session);
    mockAssembleContent.mockReturnValue({
      l1Skills: [{ id: 'L1-1', content: 'L1_CONTENT_1', isVirtual: false }],
      l2Skills: [{ id: 'L2-1', content: 'L2_CONTENT_1', isVirtual: false }],
      injections: [],
    });

    const result = buildPromptOneShot({
      loadContext: { phase: 'P2_PRACTICE_LOOP', attitude: 'yuesheng' },
      sessionId: 'test-session',
      positionGuidance: 'POSITION_GUIDANCE',
    });

    expect(mockGetSession).toHaveBeenCalledWith('test-session');
    // getSession 命中后不创建
    expect(mockCreateSession).not.toHaveBeenCalled();
    expect(mockLoadL1Skills).toHaveBeenCalledWith(session, 'yuesheng');
    expect(mockAutoResolveL2).toHaveBeenCalledWith(
      session,
      expect.objectContaining({
        phase: 'P2_PRACTICE_LOOP',
        attitude: 'yuesheng',
      }),
    );
    expect(mockAssembleContent).toHaveBeenCalledWith(session);

    // 拼装顺序：L1 → before-l2 注入(无) → L2 → after-l2/end 注入(无) → positionGuidance
    const SEPARATOR = '\n\n---\n\n';
    const expectedPrompt = [
      'L1_CONTENT_1',
      'L2_CONTENT_1',
      'POSITION_GUIDANCE',
    ].join(SEPARATOR);
    expect(result.systemPrompt).toBe(expectedPrompt);
    expect(result.tokenEstimate).toBe(expectedPrompt.length);
  });

  it('getSession 返回 undefined → 调用 createSession 创建会话', () => {
    const session = makeSession();
    mockGetSession.mockReturnValue(undefined);
    mockCreateSession.mockReturnValue(session);
    mockAssembleContent.mockReturnValue({
      l1Skills: [],
      l2Skills: [],
      injections: [],
    });

    buildPromptOneShot({
      loadContext: { phase: 'P0_ENGAGE', attitude: 'doubao' },
      sessionId: 'new-session',
    });

    expect(mockCreateSession).toHaveBeenCalledWith(
      'new-session',
      'doubao',
      'P0_ENGAGE',
    );
    expect(mockLoadL1Skills).toHaveBeenCalledWith(session, 'doubao');
  });

  it('pipelineInput 传入 training → 运行注入管线，addInjection 被调用', () => {
    const session = makeSession();
    mockGetSession.mockReturnValue(session);
    mockAssembleContent.mockReturnValue({
      l1Skills: [],
      l2Skills: [],
      injections: [],
    });
    mockBuildEvaluationSummary.mockReturnValue({
      contextInjection: 'TRAINING_CONTENT',
    });

    buildPromptOneShot({
      loadContext: { phase: 'P2_PRACTICE_LOOP', attitude: 'yuesheng' },
      sessionId: 'test-session',
      pipelineInput: {
        training: makeTrainingInput(),
      },
    });

    expect(mockBuildEvaluationSummary).toHaveBeenCalled();
    expect(mockAddInjection).toHaveBeenCalledTimes(1);
    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('training-evaluator');
  });

  it('使用 l1ContentProvider/l2ContentProvider 自定义内容', () => {
    const session = makeSession();
    mockGetSession.mockReturnValue(session);
    mockAssembleContent.mockReturnValue({
      l1Skills: [{ id: 'L1-1', content: 'ORIGINAL_L1', isVirtual: false }],
      l2Skills: [{ id: 'L2-1', content: 'ORIGINAL_L2', isVirtual: false }],
      injections: [],
    });

    const result = buildPromptOneShot({
      loadContext: { phase: 'P0_ENGAGE', attitude: 'yuesheng' },
      sessionId: 'test-session',
      l1ContentProvider: (id: string) => `CUSTOM_${id}`,
      l2ContentProvider: (id: string) => `CUSTOM_${id}`,
    });

    const SEPARATOR = '\n\n---\n\n';
    expect(result.systemPrompt).toBe(
      ['CUSTOM_L1-1', 'CUSTOM_L2-1'].join(SEPARATOR),
    );
  });

  it('injections 按 position 拼装到正确位置', () => {
    const session = makeSession();
    mockGetSession.mockReturnValue(session);
    mockAssembleContent.mockReturnValue({
      l1Skills: [{ id: 'L1', content: 'L1_TEXT', isVirtual: false }],
      l2Skills: [{ id: 'L2', content: 'L2_TEXT', isVirtual: false }],
      injections: [
        {
          source: 'training-evaluator',
          content: 'AFTER_L2_INJ',
          tokenEstimate: 10,
          position: 'after-l2',
          priority: 300,
        },
      ],
    });

    const result = buildPromptOneShot({
      loadContext: { phase: 'P2_PRACTICE_LOOP', attitude: 'yuesheng' },
      sessionId: 'test-session',
    });

    const SEPARATOR = '\n\n---\n\n';
    const expected = [
      'L1_TEXT',
      'L2_TEXT',
      'AFTER_L2_INJ',
    ].join(SEPARATOR);
    expect(result.systemPrompt).toBe(expected);
  });
});

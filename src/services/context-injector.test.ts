/**
 * context-injector.ts 单元测试
 *
 * 测试目的：
 *   验证上下文注入管线的编排逻辑，覆盖：
 *     1. runInjectionPipeline — 完整管线执行
 *        - 三引擎全部输入 → 三引擎全部注入
 *        - 仅 gap 输入 → 仅 gap 注入
 *        - 仅 confirmation 输入 → 仅 confirmation 注入
 *        - 仅 training 输入 → 仅 training 注入
 *        - 全部空输入 → injectedCount=0
 *        - totalTokens 正确累加
 *        - details 各引擎 injected / tokens 字段正确
 *     2. injectConfirmationOnly — 轻量确认引擎
 *        - entries 非空 → 注入并返回 token 数
 *        - entries 为空 → 返回 0
 *     3. injectGapOnly — 轻量 GAP 分析
 *        - 正常输入 → 注入并返回 token 数
 *        - buildGapContext 返回空 → 返回 0
 *     4. buildPromptOneShot — 一站式构建 prompt
 *        - 返回 systemPrompt 和 tokenEstimate
 *        - getSession 命中 → 不创建新会话
 *        - pipelineInput 透传到注入管线
 *        - 自定义 contentProvider 生效
 *
 * Mock 依赖：
 *   - ./skill-lifecycle: addInjection, estimateTokens, getSession, createSession,
 *     loadL1Skills, autoResolveL2, assembleContent
 *   - ./training-evaluator: buildEvaluationSummary
 *   - ./confirmation-state: getConfirmationPhrase
 *   - ./gap-analyzer: buildGapContext
 */

import {
  runInjectionPipeline,
  injectConfirmationOnly,
  injectGapOnly,
  buildPromptOneShot,
} from './context-injector';
import type { SkillSession, InjectionBlock } from './skill-lifecycle';
import type { ConfirmationEntry } from './confirmation-state';
import type { Syndrome } from '../types/db';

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

jest.mock('./confirmation-state', () => ({
  getConfirmationPhrase: jest.fn(),
}));

jest.mock('./gap-analyzer', () => ({
  buildGapContext: jest.fn(),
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
import { getConfirmationPhrase } from './confirmation-state';
import { buildGapContext } from './gap-analyzer';

const mockAddInjection = addInjection as jest.Mock;
const mockEstimateTokens = estimateTokens as jest.Mock;
const mockGetSession = getSession as jest.Mock;
const mockCreateSession = createSession as jest.Mock;
const mockLoadL1Skills = loadL1Skills as jest.Mock;
const mockAutoResolveL2 = autoResolveL2 as jest.Mock;
const mockAssembleContent = assembleContent as jest.Mock;
const mockBuildEvaluationSummary = buildEvaluationSummary as jest.Mock;
const mockGetConfirmationPhrase = getConfirmationPhrase as jest.Mock;
const mockBuildGapContext = buildGapContext as jest.Mock;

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

function makeConfirmationEntry(
  overrides: Partial<ConfirmationEntry> = {},
): ConfirmationEntry {
  return {
    syndromeId: 'S001',
    syndromeName: '逻辑跳跃',
    severity: 'L2',
    status: 'confirmed',
    rejectCount: 0,
    isReconfirmed: false,
    ...overrides,
  };
}

function makeSyndrome(overrides: Partial<Syndrome> = {}): Syndrome {
  return {
    syndrome_id: 'S001',
    name: '逻辑跳跃',
    severity: 'L2',
    evidence: ['evidence1'],
    explanation: 'explanation',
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
  // ---------- 三引擎全部输入 ----------

  it('三个引擎都输入 → 三个都注入，injectedCount=3', () => {
    const session = makeSession();
    const gapContent = 'GAP_CONTENT';
    const confirmationPhrase = 'PHRASE';
    const trainingContent = 'TRAINING_CONTENT';

    mockBuildGapContext.mockReturnValue(gapContent);
    mockGetConfirmationPhrase.mockReturnValue(confirmationPhrase);
    mockBuildEvaluationSummary.mockReturnValue({
      contextInjection: trainingContent,
    });

    const result = runInjectionPipeline(session, {
      training: makeTrainingInput(),
      confirmation: {
        entries: [makeConfirmationEntry()],
        level: 'N2',
      },
      gap: {
        userMessage: 'msg',
        currentSyndromes: [makeSyndrome()],
      },
    });

    expect(result.injectedCount).toBe(3);

    // 计算各引擎期望 token 数
    const gapTokens = gapContent.length;
    const trainingTokens = trainingContent.length;
    const confirmationContent = `[确认引擎] 当前状态: S001: confirmed\n${confirmationPhrase}`;
    const confirmationTokens = confirmationContent.length;

    expect(result.totalTokens).toBe(gapTokens + confirmationTokens + trainingTokens);

    expect(result.details.gap.injected).toBe(true);
    expect(result.details.gap.tokens).toBe(gapTokens);
    expect(result.details.confirmation.injected).toBe(true);
    expect(result.details.confirmation.tokens).toBe(confirmationTokens);
    expect(result.details.training.injected).toBe(true);
    expect(result.details.training.tokens).toBe(trainingTokens);

    expect(mockAddInjection).toHaveBeenCalledTimes(3);
  });

  // ---------- 仅 gap ----------

  it('只有 gap 输入 → 只注入 gap，injectedCount=1', () => {
    const session = makeSession();
    const gapContent = 'GAP_CONTENT';
    mockBuildGapContext.mockReturnValue(gapContent);

    const result = runInjectionPipeline(session, {
      gap: {
        userMessage: 'msg',
        currentSyndromes: [makeSyndrome()],
      },
    });

    expect(result.injectedCount).toBe(1);
    expect(result.totalTokens).toBe(gapContent.length);
    expect(result.details.gap).toEqual({
      injected: true,
      tokens: gapContent.length,
    });
    expect(result.details.confirmation).toEqual({ injected: false, tokens: 0 });
    expect(result.details.training).toEqual({ injected: false, tokens: 0 });

    expect(mockAddInjection).toHaveBeenCalledTimes(1);
    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('gap-analyzer');
    expect(block.position).toBe('before-l2');
    expect(block.priority).toBe(100);
    expect(block.content).toBe(gapContent);
    expect(block.tokenEstimate).toBe(gapContent.length);
  });

  // ---------- 仅 confirmation ----------

  it('只有 confirmation 输入 → 只注入 confirmation，injectedCount=1', () => {
    const session = makeSession();
    mockGetConfirmationPhrase.mockReturnValue('PHRASE');

    const result = runInjectionPipeline(session, {
      confirmation: {
        entries: [makeConfirmationEntry()],
        level: 'N2',
      },
    });

    const expectedContent = `[确认引擎] 当前状态: S001: confirmed\nPHRASE`;
    expect(result.injectedCount).toBe(1);
    expect(result.totalTokens).toBe(expectedContent.length);
    expect(result.details.confirmation).toEqual({
      injected: true,
      tokens: expectedContent.length,
    });
    expect(result.details.gap).toEqual({ injected: false, tokens: 0 });
    expect(result.details.training).toEqual({ injected: false, tokens: 0 });

    expect(mockAddInjection).toHaveBeenCalledTimes(1);
    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('confirmation-state');
    expect(block.position).toBe('before-l2');
    expect(block.priority).toBe(200);
    expect(block.content).toBe(expectedContent);
  });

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
    expect(result.details.gap).toEqual({ injected: false, tokens: 0 });
    expect(result.details.confirmation).toEqual({ injected: false, tokens: 0 });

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
      confirmation: { injected: false, tokens: 0 },
      gap: { injected: false, tokens: 0 },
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

  it('confirmation entries 为空数组 → 不注入 confirmation', () => {
    const session = makeSession();

    const result = runInjectionPipeline(session, {
      confirmation: { entries: [], level: 'N2' },
    });

    expect(result.injectedCount).toBe(0);
    expect(result.details.confirmation).toEqual({ injected: false, tokens: 0 });
    expect(mockAddInjection).not.toHaveBeenCalled();
  });

  it('gap 引擎返回空字符串 → 不注入 gap', () => {
    const session = makeSession();
    mockBuildGapContext.mockReturnValue('');

    const result = runInjectionPipeline(session, {
      gap: {
        userMessage: 'msg',
        currentSyndromes: [makeSyndrome()],
      },
    });

    expect(result.injectedCount).toBe(0);
    expect(result.details.gap).toEqual({ injected: false, tokens: 0 });
    expect(mockAddInjection).not.toHaveBeenCalled();
  });

  // ---------- totalTokens 正确累加 ----------

  it('totalTokens 正确累加三引擎 token 数', () => {
    const session = makeSession();

    // 用可控的 mockImplementation 让 estimateTokens 返回固定值
    mockEstimateTokens.mockImplementation((s: string) => {
      if (s.includes('GAP_')) return 100;
      if (s.includes('PHRASE')) return 200;
      if (s.includes('TRAINING_')) return 300;
      return s.length;
    });

    mockBuildGapContext.mockReturnValue('GAP_CONTENT');
    mockGetConfirmationPhrase.mockReturnValue('PHRASE');
    mockBuildEvaluationSummary.mockReturnValue({
      contextInjection: 'TRAINING_CONTENT',
    });

    const result = runInjectionPipeline(session, {
      training: makeTrainingInput(),
      confirmation: {
        entries: [makeConfirmationEntry()],
        level: 'N2',
      },
      gap: {
        userMessage: 'msg',
        currentSyndromes: [makeSyndrome()],
      },
    });

    // gap_content 含 'GAP_' → 100
    // confirmation_content 含 'PHRASE' → 200
    // training_content 含 'TRAINING_' → 300
    expect(result.totalTokens).toBe(100 + 200 + 300);
    expect(result.details.gap.tokens).toBe(100);
    expect(result.details.confirmation.tokens).toBe(200);
    expect(result.details.training.tokens).toBe(300);
  });

  // ---------- addInjection 调用顺序：gap → confirmation → training ----------

  it('addInvocation 按代码顺序：gap → confirmation → training 调用', () => {
    const session = makeSession();
    mockBuildGapContext.mockReturnValue('GAP_CONTENT');
    mockGetConfirmationPhrase.mockReturnValue('PHRASE');
    mockBuildEvaluationSummary.mockReturnValue({
      contextInjection: 'TRAINING_CONTENT',
    });

    runInjectionPipeline(session, {
      training: makeTrainingInput(),
      confirmation: {
        entries: [makeConfirmationEntry()],
        level: 'N2',
      },
      gap: {
        userMessage: 'msg',
        currentSyndromes: [makeSyndrome()],
      },
    });

    expect(mockAddInjection).toHaveBeenCalledTimes(3);
    const sources = mockAddInjection.mock.calls.map(c => (c[1] as InjectionBlock).source);
    // 代码中先 gap 再 confirmation 再 training
    expect(sources).toEqual([
      'gap-analyzer',
      'confirmation-state',
      'training-evaluator',
    ]);
  });
});

// ============================================================
// 2. injectConfirmationOnly
// ============================================================

describe('injectConfirmationOnly', () => {
  it('entries 非空 → 注入并返回 token 数', () => {
    const session = makeSession();
    mockGetConfirmationPhrase.mockReturnValue('PHRASE');

    const tokens = injectConfirmationOnly(
      session,
      [makeConfirmationEntry()],
      'N2',
    );

    const expectedContent = `[确认引擎] 当前状态: S001: confirmed\nPHRASE`;
    expect(tokens).toBe(expectedContent.length);

    expect(mockAddInjection).toHaveBeenCalledTimes(1);
    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('confirmation-state');
    expect(block.content).toBe(expectedContent);
    expect(block.position).toBe('before-l2');
    expect(block.priority).toBe(200);
    expect(block.tokenEstimate).toBe(expectedContent.length);

    // 第一个参数是 session
    expect(mockAddInjection.mock.calls[0][0]).toBe(session);
  });

  it('entries 为空 → 返回 0，不注入', () => {
    const session = makeSession();

    const tokens = injectConfirmationOnly(session, [], 'N2');

    expect(tokens).toBe(0);
    expect(mockAddInjection).not.toHaveBeenCalled();
  });
});

// ============================================================
// 3. injectGapOnly
// ============================================================

describe('injectGapOnly', () => {
  it('正常输入 → 注入并返回 token 数', () => {
    const session = makeSession();
    const gapContent = 'GAP_CONTEXT_TEXT';
    mockBuildGapContext.mockReturnValue(gapContent);

    const tokens = injectGapOnly(session, 'user-msg', [makeSyndrome()]);

    expect(tokens).toBe(gapContent.length);

    expect(mockBuildGapContext).toHaveBeenCalledWith('user-msg', [makeSyndrome()]);
    expect(mockAddInjection).toHaveBeenCalledTimes(1);

    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('gap-analyzer');
    expect(block.content).toBe(gapContent);
    expect(block.position).toBe('before-l2');
    expect(block.priority).toBe(100);
    expect(block.tokenEstimate).toBe(gapContent.length);

    expect(mockAddInjection.mock.calls[0][0]).toBe(session);
  });

  it('buildGapContext 返回空字符串 → 返回 0，不注入', () => {
    const session = makeSession();
    mockBuildGapContext.mockReturnValue('');

    const tokens = injectGapOnly(session, 'user-msg', [makeSyndrome()]);

    expect(tokens).toBe(0);
    expect(mockAddInjection).not.toHaveBeenCalled();
  });
});

// ============================================================
// 4. buildPromptOneShot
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

  it('pipelineInput 传入 → 运行注入管线，addInjection 被调用', () => {
    const session = makeSession();
    mockGetSession.mockReturnValue(session);
    mockAssembleContent.mockReturnValue({
      l1Skills: [],
      l2Skills: [],
      injections: [],
    });
    mockBuildGapContext.mockReturnValue('GAP_CONTENT');

    buildPromptOneShot({
      loadContext: { phase: 'P2_PRACTICE_LOOP', attitude: 'yuesheng' },
      sessionId: 'test-session',
      pipelineInput: {
        gap: {
          userMessage: 'msg',
          currentSyndromes: [makeSyndrome()],
        },
      },
    });

    expect(mockBuildGapContext).toHaveBeenCalledWith('msg', [makeSyndrome()]);
    expect(mockAddInjection).toHaveBeenCalledTimes(1);
    const block = mockAddInjection.mock.calls[0][1] as InjectionBlock;
    expect(block.source).toBe('gap-analyzer');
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
          source: 'gap-analyzer',
          content: 'BEFORE_L2_INJ',
          tokenEstimate: 10,
          position: 'before-l2',
          priority: 100,
        },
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
      'BEFORE_L2_INJ',
      'L2_TEXT',
      'AFTER_L2_INJ',
    ].join(SEPARATOR);
    expect(result.systemPrompt).toBe(expected);
  });
});

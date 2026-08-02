/**
 * DESIGN-002-E2E 端到端集成测试
 *
 * 验证 5 条 DB 写入链路（L1, L3, L4, L5, L6）：
 * - L1: AI 输出 suggested_beginner_level → updateBeginnerLevel 落库
 * - L3: phase-mapper-resolver 互斥校验（冲突信号时拒绝 phase）
 * - L4: training-evaluator 输出注入对话上下文
 * - L5: TrainingRecord 持久化（FEEDBACK + "达标"）
 * - L6: N3→N2 自动降级（连续 3 次失败）+ 边界（2 次不降级）
 *
 * Mock 策略：方案 A（专用 E2ETestDb 类，状态保持清晰）
 * - 在每个 beforeEach 中构造新的 E2ETestDb 实例
 * - 通过 bindToMocks() 把 E2ETestDb 的状态绑定到所有 DAO mock
 * - updateBeginnerLevel / updatePhase 等写入操作实时更新内存状态
 * - getTeachingState / getTeachingHistory 等读取操作返回当前内存状态
 * - 跨调用状态保持（与真实 SQLite 行为一致），支持 E2E-1 的"写入后读取"验证
 *
 * 真源：dev-docs/handover/tasks/DESIGN-002-E2E-integration-tests.md §3.4
 */

// ========== Mock 外部依赖（jest.mock 会被 hoist 到文件顶部） ==========

jest.mock('../reviewer-service', () => ({
  callReviewer: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../editor-service', () => ({
  callEditorStream: jest.fn(() =>
    Promise.resolve({ displayContent: '', observation: null }),
  ),
}));

jest.mock('../teacher-service', () => ({
  callTeacherStream: jest.fn(() =>
    Promise.resolve({ displayContent: '', teacher: null }),
  ),
}));

jest.mock('../message-card-service', () => ({
  insertDiagnosisResultCard: jest.fn(() => Promise.resolve()),
}));

jest.mock('../llm-client', () => ({
  streamChat: jest.fn(),
  chatCompletion: jest.fn(),
}));

jest.mock('../skill-dispatcher', () => ({
  buildSystemPromptV2: jest.fn(() => ({
    systemPrompt: 'mock-system-prompt',
    l2Mode: 'off',
  })),
  validatePrompt: jest.fn(() => ({ valid: true, errors: [], warnings: [] })),
}));

jest.mock('../../db/dao/basic-dao', () => ({
  addMessage: jest.fn(() => Promise.resolve('msg-id')),
  listMessages: jest.fn(() => Promise.resolve([])),
  createBlankSession: jest.fn(() => Promise.resolve('session-id')),
  listSessions: jest.fn(() => Promise.resolve([])),
  getChapter: jest.fn(() => Promise.resolve(null)),
}));

// teaching-state-dao: getTeachingState / updatePhase / updateBeginnerLevel 由 E2ETestDb 在 beforeEach 中绑定
jest.mock('../../db/dao/teaching-state-dao', () => ({
  getTeachingState: jest.fn(),
  persistAttitudeTx: jest.fn(() => Promise.resolve()),
  updateSubphase: jest.fn(() => Promise.resolve()),
  updatePhase: jest.fn(),
  updateBeginnerLevel: jest.fn(),
}));

jest.mock('../../db/dao/diagnosis-dao', () => ({
  listActiveProblems: jest.fn(),
  getLatestEvidenceForSyndromes: jest.fn(() => Promise.resolve(new Map())),
  getLatestTeachingFocus: jest.fn(() => Promise.resolve(null)),
  getRecentFocusHistory: jest.fn(() => Promise.resolve([])),
}));

jest.mock('../../db/dao/student-model-dao', () => ({
  appendTeachingHistory: jest.fn(),
  getTeachingHistory: jest.fn(),
}));

jest.mock('../../db/index', () => ({
  ...jest.requireActual('../../db/index'),
  nowSec: jest.fn(() => 1000),
}));

jest.mock('../../db/dao/reference-dao', () => ({
  listReferencesOfSession: jest.fn(() => Promise.resolve([])),
  getPrimaryReference: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../../db/dao/file-dao', () => ({
  listAttachedFiles: jest.fn(() => Promise.resolve([])),
  getAttachedFile: jest.fn(() => Promise.resolve(null)),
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

jest.mock('../diagnosis-service', () => ({
  commitDiagnosisWithHistory: jest.fn(() => Promise.resolve()),
}));

jest.mock('../../db/dao/editor-observation-dao', () => ({
  insertEditorObservation: jest.fn(() => Promise.resolve('observation-id')),
}));

jest.mock('../../db/dao/teacher-suggestion-dao', () => ({
  insertTeacherSuggestion: jest.fn(() => Promise.resolve('suggestion-id')),
}));

jest.mock('@/config/shared-constants', () => {
  const actual = jest.requireActual('@/config/shared-constants');
  return {
    ...actual,
    REVIEWER_GATE: {
      ENABLED: false,
      MIN_TEXT_LENGTH: 500,
      REVIEWER_TEMPERATURE: 0.2,
      REVIEWER_MAX_TOKENS: 800,
    },
    TEACHER_GATE: {
      ENABLED: false,
      TEACHER_TEMPERATURE: 0.2,
      TEACHER_MAX_TOKENS: 1500,
      EDITOR_PRONOUNCED_THRESHOLD: 1,
      EDITOR_AGAINST_THRESHOLD: 2,
      DIAGNOSIS_SYNDROME_COUNT_THRESHOLD: 3,
    },
  };
});

// ========== 导入（在 mock 之后，以便拿到 mock 实现） ==========

import { sendMessage } from '../chat-service';
import { streamChat, type ChatMessage } from '../llm-client';
import { validateDiagnosisOutput } from '../diagnosis-validator';
import {
  getTeachingState,
  updatePhase,
  updateBeginnerLevel,
} from '../../db/dao/teaching-state-dao';
import {
  appendTeachingHistory,
  getTeachingHistory,
} from '../../db/dao/student-model-dao';
import type {
  TeachingHistoryRecord,
  TrainingRecord,
  DiagnosisRecord,
} from '../../db/dao/student-model-dao';
import { listActiveProblems } from '../../db/dao/diagnosis-dao';
import type {
  BeginnerLevel,
  TeachingPhase,
  Severity,
  AttitudeLevel,
  TeachingSubphase,
} from '../../types/db';

// ========== Mock 引用 ==========

const mockedStreamChat = streamChat as jest.Mock;
const mockedValidateDiagnosisOutput = validateDiagnosisOutput as jest.Mock;
const mockedGetTeachingState = getTeachingState as jest.Mock;
const mockedUpdatePhase = updatePhase as jest.Mock;
const mockedUpdateBeginnerLevel = updateBeginnerLevel as jest.Mock;
const mockedAppendTeachingHistory = appendTeachingHistory as jest.Mock;
const mockedGetTeachingHistory = getTeachingHistory as jest.Mock;
const mockedListActiveProblems = listActiveProblems as jest.Mock;

// ========== E2ETestDb：模拟真实 SQLite 行为（方案 A） ==========

interface TeachingStateRow {
  current_phase: TeachingPhase | null;
  current_subphase: TeachingSubphase | null;
  attitude_level: AttitudeLevel | null;
  beginner_level: BeginnerLevel | null;
}

interface ActiveProblemRow {
  syndrome_id: string;
  syndrome_name: string;
  severity: Severity;
  confirmation_status: string;
  confirmed_at: number | null;
}

/**
 * 专用 E2E 测试 DB。
 * 模拟真实 SQLite 行为：维护内存表 + 跨调用状态保持。
 * 仅覆盖 E2E 测试所需的 DAO 操作子集。
 */
class E2ETestDb {
  private teachingState: TeachingStateRow | null = null;
  private teachingHistory: TeachingHistoryRecord[] = [];
  private activeProblems: ActiveProblemRow[] = [];

  /** 设置/覆盖 teaching_state（覆盖式，非合并） */
  setTeachingState(state: Partial<TeachingStateRow>): void {
    this.teachingState = {
      current_phase: null,
      current_subphase: null,
      attitude_level: 'doubao',
      beginner_level: null,
      ...state,
    };
  }

  /** 追加 teaching_history 记录（模拟 appendTeachingHistory 的 append 语义） */
  appendHistory(record: TeachingHistoryRecord): void {
    this.teachingHistory.push(record);
  }

  /** 设置 active_problems（覆盖式） */
  setActiveProblems(
    problems: Array<{
      syndrome_id: string;
      syndrome_name: string;
      severity: Severity;
      confirmation_status?: string;
      confirmed_at?: number | null;
    }>,
  ): void {
    this.activeProblems = problems.map((p) => ({
      syndrome_id: p.syndrome_id,
      syndrome_name: p.syndrome_name,
      severity: p.severity,
      confirmation_status: p.confirmation_status ?? 'confirmed',
      confirmed_at: p.confirmed_at ?? null,
    }));
  }

  /** 读取当前 beginner_level（供测试断言用） */
  getBeginnerLevel(): BeginnerLevel | null {
    return this.teachingState?.beginner_level ?? null;
  }

  /**
   * 把 E2ETestDb 状态绑定到所有 DAO mock。
   * 在 beforeEach 中调用，确保每个测试用例使用独立的 DB 状态。
   */
  bindToMocks(): void {
    mockedGetTeachingState.mockImplementation(async () =>
      this.teachingState ? { ...this.teachingState } : null,
    );
    mockedUpdatePhase.mockImplementation(
      async (_sid: string, phase: TeachingPhase) => {
        if (this.teachingState) {
          this.teachingState.current_phase = phase;
        }
      },
    );
    mockedUpdateBeginnerLevel.mockImplementation(
      async (_sid: string, level: BeginnerLevel) => {
        if (this.teachingState) {
          this.teachingState.beginner_level = level;
        }
      },
    );
    mockedGetTeachingHistory.mockImplementation(async () => [
      ...this.teachingHistory,
    ]);
    mockedAppendTeachingHistory.mockImplementation(
      async (_sid: string, record: unknown) => {
        this.teachingHistory.push(record as TeachingHistoryRecord);
      },
    );
    mockedListActiveProblems.mockImplementation(async () => [
      ...this.activeProblems,
    ]);
  }
}

// ========== 辅助函数 ==========

/**
 * 构造 streamChat mock 实现：输出含 [YS_DIAGNOSIS] 块的完整回复。
 * parseDiagnosis 要求 syndromes/suggested_actions/confidence 字段合法。
 */
function makeDiagnosisStreamResponse(
  diagnosisJson: object,
  displayContent: string = '诊断正文',
): (
  messages: ChatMessage[],
  callback: (r: { content: string; isDone: boolean }) => void,
) => Promise<void> {
  return async (
    messages: ChatMessage[],
    callback: (r: { content: string; isDone: boolean }) => void,
  ) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    capturedMessages = messages;
    callback({ content: displayContent, isDone: false });
    callback({
      content: `[YS_DIAGNOSIS]\n${JSON.stringify(diagnosisJson)}\n[/YS_DIAGNOSIS]`,
      isDone: false,
    });
    callback({ content: '', isDone: true });
  };
}

/** 构造 streamChat mock 实现：输出纯文本（无诊断块） */
function makePlainTextStreamResponse(
  content: string,
): (
  messages: ChatMessage[],
  callback: (r: { content: string; isDone: boolean }) => void,
) => Promise<void> {
  return async (
    messages: ChatMessage[],
    callback: (r: { content: string; isDone: boolean }) => void,
  ) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    capturedMessages = messages;
    callback({ content, isDone: false });
    callback({ content: '', isDone: true });
  };
}

/** 设置 validateDiagnosisOutput mock 返回特定 diagnosis */
function setValidatorDiagnosis(
  diagnosis: Record<string, unknown> | null,
): void {
  mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
    passed: true,
    displayContent: display,
    diagnosis,
    errors: [],
  }));
}

/** 运行 sendMessage 的辅助函数 */
async function runSendMessage(opts: {
  phase?: TeachingPhase;
  attitude?: AttitudeLevel;
  subphase?: TeachingSubphase;
  content?: string;
} = {}): Promise<void> {
  const callbacks = {
    onStream: jest.fn(),
    onComplete: jest.fn().mockResolvedValue(undefined),
    onError: jest.fn(),
  };
  await sendMessage(
    'session-1',
    opts.content ?? '用户消息',
    callbacks,
    {
      phase: opts.phase ?? 'P0_ENGAGE',
      attitude: opts.attitude ?? 'doubao',
    },
    opts.subphase,
  );
}

// ========== 全局 beforeEach ==========

let e2eDb: E2ETestDb;
let capturedMessages: ChatMessage[];

beforeEach(() => {
  jest.clearAllMocks();
  e2eDb = new E2ETestDb();
  e2eDb.bindToMocks();
  capturedMessages = [];

  // streamChat 默认实现：捕获 messages 并输出普通回复
  mockedStreamChat.mockImplementation(
    async (
      messages: ChatMessage[],
      callback: (r: { content: string; isDone: boolean }) => void,
    ) => {
      capturedMessages = messages;
      callback({ content: 'AI 回复', isDone: false });
      callback({ content: '', isDone: true });
    },
  );

  // validateDiagnosisOutput 默认返回 null diagnosis（无诊断）
  mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
    passed: true,
    displayContent: display,
    diagnosis: null,
    errors: [],
  }));
});

// ========== E2E-1: L1 - AI 输出 suggested_beginner_level → 落库 ==========

describe('E2E-1: L1 - AI 输出 suggested_beginner_level → 落库', () => {
  it('N0 + AI 输出 N1_ELEMENTS → updateBeginnerLevel 被调用 N1_ELEMENTS，再次读取 beginner_level=N1', async () => {
    // 初始状态：beginner_level=N0_ENGAGE
    e2eDb.setTeachingState({
      beginner_level: 'N0_ENGAGE',
      current_phase: 'P0_ENGAGE',
    });

    // AI 输出含 suggested_beginner_level=N1_ELEMENTS 的诊断块
    mockedStreamChat.mockImplementation(
      makeDiagnosisStreamResponse({
        syndromes: [
          {
            syndrome_id: 'P001',
            name: '情绪标签化',
            severity: 'L2',
            evidence: ['片段'],
            explanation: '解释',
          },
        ],
        suggested_actions: ['A001'],
        confidence: 0.85,
        suggested_beginner_level: 'N1_ELEMENTS',
      }),
    );

    // validateDiagnosisOutput 返回含 suggested_beginner_level 的 diagnosis
    setValidatorDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_beginner_level: 'N1_ELEMENTS',
    });

    await runSendMessage();

    // 真源对照 L1：updateBeginnerLevel 被调用，参数为 N1_ELEMENTS
    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith(
      'session-1',
      'N1_ELEMENTS',
    );

    // 方案 A 核心价值：状态保持验证——再次读取应返回 N1
    expect(e2eDb.getBeginnerLevel()).toBe('N1_ELEMENTS');
  });
});

// ========== E2E-2: L3 - phase-mapper-resolver 互斥校验 ==========

describe('E2E-2: L3 - phase-mapper-resolver 互斥校验', () => {
  it('N0 + 冲突信号 P2+N1 → updateBeginnerLevel=N1, updatePhase 未调用（P2 被规则1 拒绝）', async () => {
    // 初始状态：beginner_level=N0_ENGAGE
    e2eDb.setTeachingState({
      beginner_level: 'N0_ENGAGE',
      current_phase: 'P0_ENGAGE',
    });

    // AI 输出含冲突信号（suggested_phase=P2 + suggested_beginner_level=N1）
    mockedStreamChat.mockImplementation(
      makeDiagnosisStreamResponse({
        syndromes: [
          {
            syndrome_id: 'P001',
            name: '情绪标签化',
            severity: 'L2',
            evidence: ['片段'],
            explanation: '解释',
          },
        ],
        suggested_actions: ['A001'],
        confidence: 0.85,
        suggested_phase: 'P2_PRACTICE_LOOP',
        suggested_beginner_level: 'N1_ELEMENTS',
      }),
    );

    setValidatorDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_phase: 'P2_PRACTICE_LOOP',
      suggested_beginner_level: 'N1_ELEMENTS',
    });

    await runSendMessage();

    // 真源对照 L3：updateBeginnerLevel 被调用（N1 合法推进）
    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith(
      'session-1',
      'N1_ELEMENTS',
    );
    // updatePhase 未被调用（P2 被规则1 拒绝：N0 阶段 P 系虚拟挂起）
    expect(mockedUpdatePhase).not.toHaveBeenCalled();
  });
});

// ========== E2E-3: L4 - training-evaluator 输出注入上下文 ==========

describe('E2E-3: L4 - training-evaluator 输出注入上下文', () => {
  it('2 条 DiagnosisRecord 含目标症候 → messages 含 buildEvaluationSummary 输出', async () => {
    // 初始状态：有活跃症候 P001
    e2eDb.setActiveProblems([
      {
        syndrome_id: 'P001',
        syndrome_name: '情绪标签化',
        severity: 'L2',
      },
    ]);

    // teaching_history 含 2 条 DiagnosisRecord（均含 P001，满足 diagnosisCount >= 2）
    const olderRecord: DiagnosisRecord = {
      type: 'diagnosis',
      syndromes: ['P001'],
      maxSeverity: 'L3',
      timestamp: 100,
      sessionId: 'session-1',
    };
    const newerRecord: DiagnosisRecord = {
      type: 'diagnosis',
      syndromes: ['P001'],
      maxSeverity: 'L2',
      timestamp: 200,
      sessionId: 'session-1',
    };
    e2eDb.appendHistory(olderRecord);
    e2eDb.appendHistory(newerRecord);

    // streamChat 输出纯文本（无诊断块，避免触发 resolver 路径）
    mockedStreamChat.mockImplementation(makePlainTextStreamResponse('AI 回复'));

    await runSendMessage();

    // 真源对照 L4：messages 中含 buildEvaluationSummary 输出
    // buildEvaluationSummary 输出格式："[训练评估（代码计算）]\n症候: P001\n..."
    const systemMsgs = capturedMessages.filter((m) => m.role === 'system');
    const evalMsg = systemMsgs.find(
      (m) => m.content.includes('训练评估') || m.content.includes('症候'),
    );
    expect(evalMsg).toBeDefined();
    expect(evalMsg!.content).toContain('P001');
  });
});

// ========== E2E-4: L5 - TrainingRecord 持久化 ==========

describe('E2E-4: L5 - TrainingRecord 持久化', () => {
  it('FEEDBACK + "达标" + 有 activeProblems → appendTeachingHistory type=training result=passed', async () => {
    // 初始状态：有活跃症候 P001
    e2eDb.setActiveProblems([
      {
        syndrome_id: 'P001',
        syndrome_name: '情绪标签化',
        severity: 'L2',
      },
    ]);

    // streamChat 输出含"达标"的纯文本（触发 parseTrainingResult → 'passed'）
    mockedStreamChat.mockImplementation(
      makePlainTextStreamResponse('训练达标了，很好'),
    );

    await runSendMessage({ subphase: 'FEEDBACK' });

    // 真源对照 L5：appendTeachingHistory 被调用，record.type='training', result='passed'
    expect(mockedAppendTeachingHistory).toHaveBeenCalledTimes(1);
    const record = mockedAppendTeachingHistory.mock.calls[0][1];
    expect(record.type).toBe('training');
    expect(record.result).toBe('passed');
    expect(record.syndromeId).toBe('P001');
    expect(record.sessionId).toBe('session-1');
  });
});

// ========== E2E-5: L6 - N3→N2 自动降级 ==========

describe('E2E-5: L6 - N3→N2 自动降级', () => {
  it('N3 + 3 条 failed TrainingRecord + AI 仅输出 suggested_phase → updateBeginnerLevel=N2_SCENE', async () => {
    // 初始状态：beginner_level=N3_DIAGNOSE
    e2eDb.setTeachingState({
      beginner_level: 'N3_DIAGNOSE',
      current_phase: 'P0_ENGAGE',
    });

    // 活跃症候 P001（用于 focusSyndromeId 计算）
    e2eDb.setActiveProblems([
      {
        syndrome_id: 'P001',
        syndrome_name: '情绪标签化',
        severity: 'L2',
      },
    ]);

    // teaching_history 含 3 条 failed TrainingRecord（目标症候 P001）
    const failedRecords: TrainingRecord[] = [
      {
        type: 'training',
        syndromeId: 'P001',
        result: 'failed',
        timestamp: 100,
        sessionId: 'session-1',
      },
      {
        type: 'training',
        syndromeId: 'P001',
        result: 'failed',
        timestamp: 200,
        sessionId: 'session-1',
      },
      {
        type: 'training',
        syndromeId: 'P001',
        result: 'failed',
        timestamp: 300,
        sessionId: 'session-1',
      },
    ];
    for (const r of failedRecords) {
      e2eDb.appendHistory(r);
    }

    // AI 输出仅含 suggested_phase（无 suggested_beginner_level），触发 N3 降级检查
    mockedStreamChat.mockImplementation(
      makeDiagnosisStreamResponse({
        syndromes: [
          {
            syndrome_id: 'P001',
            name: '情绪标签化',
            severity: 'L2',
            evidence: ['片段'],
            explanation: '解释',
          },
        ],
        suggested_actions: ['A001'],
        confidence: 0.85,
        suggested_phase: 'P1_WORLD',
      }),
    );

    setValidatorDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_phase: 'P1_WORLD',
    });

    await runSendMessage();

    // 真源对照 L6：updateBeginnerLevel 被调用，参数为 N2_SCENE（自动降级）
    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith(
      'session-1',
      'N2_SCENE',
    );
  });
});

// ========== E2E-6: L6 边界 - 不降级 ==========

describe('E2E-6: L6 边界 - 不降级', () => {
  it('N3 + 2 条 failed TrainingRecord（< 3）→ updateBeginnerLevel 未被调用', async () => {
    // 初始状态：beginner_level=N3_DIAGNOSE
    e2eDb.setTeachingState({
      beginner_level: 'N3_DIAGNOSE',
      current_phase: 'P0_ENGAGE',
    });

    // 活跃症候 P001
    e2eDb.setActiveProblems([
      {
        syndrome_id: 'P001',
        syndrome_name: '情绪标签化',
        severity: 'L2',
      },
    ]);

    // teaching_history 仅含 2 条 failed TrainingRecord（< 3，不触发降级）
    const failedRecords: TrainingRecord[] = [
      {
        type: 'training',
        syndromeId: 'P001',
        result: 'failed',
        timestamp: 100,
        sessionId: 'session-1',
      },
      {
        type: 'training',
        syndromeId: 'P001',
        result: 'failed',
        timestamp: 200,
        sessionId: 'session-1',
      },
    ];
    for (const r of failedRecords) {
      e2eDb.appendHistory(r);
    }

    // AI 输出仅含 suggested_phase（无 suggested_beginner_level）
    mockedStreamChat.mockImplementation(
      makeDiagnosisStreamResponse({
        syndromes: [
          {
            syndrome_id: 'P001',
            name: '情绪标签化',
            severity: 'L2',
            evidence: ['片段'],
            explanation: '解释',
          },
        ],
        suggested_actions: ['A001'],
        confidence: 0.85,
        suggested_phase: 'P1_WORLD',
      }),
    );

    setValidatorDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_phase: 'P1_WORLD',
    });

    await runSendMessage();

    // 真源对照 L6 边界：updateBeginnerLevel 未被调用（2 < 3，不降级）
    expect(mockedUpdateBeginnerLevel).not.toHaveBeenCalled();
  });
});

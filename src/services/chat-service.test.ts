/**
 * chat-service 单元测试
 *
 * 覆盖：
 * - 导出的纯函数 parseTrainingResult
 * - sendMessage 的 Reviewer 门控阶段（P4-007 批 1 MVP）
 */

// ========== Mock 外部依赖（jest.mock 会被 hoist 到文件顶部） ==========

jest.mock('./reviewer-service', () => ({
  callReviewer: jest.fn(),
}));

jest.mock('./editor-service', () => ({
  callEditorStream: jest.fn(),
}));

// P4-008 批 5：mock Teacher service（路由测试关键依赖）
jest.mock('./teacher-service', () => ({
  callTeacherStream: jest.fn(),
}));

// P4-008 批 5：mock message-card-service（Diagnosis 分支动态 import，避免真实 DB 调用）
jest.mock('./message-card-service', () => ({
  insertDiagnosisResultCard: jest.fn(() => Promise.resolve()),
}));

jest.mock('./llm-client', () => ({
  streamChat: jest.fn(),
  chatCompletion: jest.fn(),
}));

jest.mock('./skill-dispatcher', () => ({
  buildSystemPromptV2: jest.fn(() => ({
    systemPrompt: 'mock-system-prompt',
    l2Mode: 'off',
  })),
  validatePrompt: jest.fn(() => ({ valid: true, errors: [], warnings: [] })),
}));

jest.mock('../db/dao/basic-dao', () => ({
  addMessage: jest.fn(() => Promise.resolve('msg-id')),
  listMessages: jest.fn(() => Promise.resolve([])),
  createBlankSession: jest.fn(() => Promise.resolve('session-id')),
  listSessions: jest.fn(() => Promise.resolve([])),
  getChapter: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../db/dao/teaching-state-dao', () => ({
  getTeachingState: jest.fn(() => Promise.resolve(null)),
  persistAttitudeTx: jest.fn(() => Promise.resolve()),
  updateSubphase: jest.fn(() => Promise.resolve()),
  updatePhase: jest.fn(() => Promise.resolve()),
  updateBeginnerLevel: jest.fn(() => Promise.resolve()),
}));

jest.mock('../db/dao/diagnosis-dao', () => ({
  listActiveProblems: jest.fn(() => Promise.resolve([])),
  getLatestEvidenceForSyndromes: jest.fn(() => Promise.resolve(new Map())),
  getLatestTeachingFocus: jest.fn(() => Promise.resolve(null)),
  getRecentFocusHistory: jest.fn(() => Promise.resolve([])),
}));

jest.mock('../db/dao/student-model-dao', () => ({
  appendTeachingHistory: jest.fn(() => Promise.resolve()),
}));

jest.mock('../db/index', () => ({
  ...jest.requireActual('../db/index'),
  nowSec: jest.fn(() => 1000),
}));

jest.mock('../db/dao/reference-dao', () => ({
  listReferencesOfSession: jest.fn(() => Promise.resolve([])),
  getPrimaryReference: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('../db/dao/file-dao', () => ({
  listAttachedFiles: jest.fn(() => Promise.resolve([])),
  getAttachedFile: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('./student-profile', () => ({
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

jest.mock('./diagnosis-validator', () => ({
  validateDiagnosisOutput: jest.fn((display: string) => ({
    passed: true,
    displayContent: display,
    diagnosis: null,
    errors: [],
  })),
  formatValidationErrors: jest.fn(() => ''),
}));

jest.mock('./diagnosis-service', () => ({
  commitDiagnosisWithHistory: jest.fn(() => Promise.resolve()),
}));

// R1：mock editor-observation-dao（避免真实 DB 调用，验证 observation 持久化接入）
jest.mock('../db/dao/editor-observation-dao', () => ({
  insertEditorObservation: jest.fn(() => Promise.resolve('observation-id')),
}));

// P4-008 批 6a：mock teacher-suggestion-dao（避免真实 DB 调用）
jest.mock('../db/dao/teacher-suggestion-dao', () => ({
  insertTeacherSuggestion: jest.fn(() => Promise.resolve('suggestion-id')),
}));

jest.mock('@/config/shared-constants', () => {
  const actual = jest.requireActual('../config/shared-constants');
  return {
    ...actual,
    REVIEWER_GATE: {
      ENABLED: false,
      MIN_TEXT_LENGTH: 500,
      REVIEWER_TEMPERATURE: 0.2,
      REVIEWER_MAX_TOKENS: 800,
    },
    // P4-008 批 5：TEACHER_GATE 单独覆盖（fresh 非 const 对象，便于运行时切换 ENABLED）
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

import { parseTrainingResult, sendMessage } from './chat-service';
import { callReviewer } from './reviewer-service';
import { callEditorStream } from './editor-service';
import { callTeacherStream } from './teacher-service';
import { streamChat, type ChatMessage } from './llm-client';
import { getPrimaryReference } from '../db/dao/reference-dao';
import { getChapter } from '../db/dao/basic-dao';
import { validateDiagnosisOutput } from './diagnosis-validator';
// R1：导入 observation DAO 用于断言调用参数
import { insertEditorObservation } from '../db/dao/editor-observation-dao';
// DESIGN-002 B1：导入阶段迁移 DAO 用于断言调用参数
import { updatePhase, updateBeginnerLevel } from '../db/dao/teaching-state-dao';
import { REVIEWER_GATE, TEACHER_GATE } from '@/config/shared-constants';
import type { Chapter } from '../types/db';
import { appendTeachingHistory } from '../db/dao/student-model-dao';
import { listActiveProblems } from '../db/dao/diagnosis-dao';

const mockedCallReviewer = callReviewer as jest.Mock;
const mockedAppendTeachingHistory = appendTeachingHistory as jest.Mock;
const mockedCallEditorStream = callEditorStream as jest.Mock;
const mockedCallTeacherStream = callTeacherStream as jest.Mock;
const mockedStreamChat = streamChat as jest.Mock;
const mockedGetPrimaryReference = getPrimaryReference as jest.Mock;
const mockedGetChapter = getChapter as jest.Mock;
const mockedListActiveProblems = listActiveProblems as jest.Mock;
const mockedValidateDiagnosisOutput = validateDiagnosisOutput as jest.Mock;
// R1：observation 持久化 mock 引用
const mockedInsertEditorObservation = insertEditorObservation as jest.Mock;
// DESIGN-002 B1：阶段迁移 mock 引用
const mockedUpdatePhase = updatePhase as jest.Mock;
const mockedUpdateBeginnerLevel = updateBeginnerLevel as jest.Mock;

// ========== 测试 parseTrainingResult（纯函数，无外部依赖） ==========

describe('parseTrainingResult', () => {
  // -- 精确匹配（优先级最高） --

  it('should return "partial" for exact "部分达标" match', () => {
    expect(parseTrainingResult('你的写作部分达标，继续加油')).toBe('partial');
  });

  it('should return "failed" for exact "未达标" match', () => {
    expect(parseTrainingResult('本次训练未达标，需要重新练习')).toBe('failed');
  });

  it('should return "passed" for exact "达标" match', () => {
    expect(parseTrainingResult('你的训练达标了，很好')).toBe('passed');
  });

  // -- 优先级：精确短语在前 --

  it('should prioritize "部分达标" over "达标"', () => {
    expect(parseTrainingResult('部分达标但还有改进空间，达标的标准还要提高')).toBe(
      'partial',
    );
  });

  it('should prioritize "未达标" over "达标"', () => {
    expect(parseTrainingResult('未达标，距离达标还有差距')).toBe('failed');
  });

  // -- 关键词降级匹配 --

  it('should match "passed" keywords', () => {
    expect(parseTrainingResult('写得很好，通过了')).toBe('passed');
    expect(parseTrainingResult('任务完成')).toBe('passed');
    expect(parseTrainingResult('恭喜你成功了')).toBe('passed');
  });

  it('should match "partial" keywords', () => {
    expect(parseTrainingResult('方向对了但还需要打磨')).toBe('partial');
    expect(parseTrainingResult('部分正确，继续调整')).toBe('partial');
  });

  it('should match "failed" keywords', () => {
    expect(parseTrainingResult('需要重新来一次')).toBe('failed');
    expect(parseTrainingResult('这个答案不太对')).toBe('failed');
  });

  // -- 空/无匹配 --

  it('should return null for empty content', () => {
    expect(parseTrainingResult('')).toBeNull();
  });

  it('should return null for unrelated content', () => {
    expect(parseTrainingResult('今天天气真好')).toBeNull();
  });

  it('should return null for random LLM chat', () => {
    expect(
      parseTrainingResult('我理解你的困扰，写作确实需要长期练习。'),
    ).toBeNull();
  });

  // -- 边界 --

  it('should handle long content', () => {
    const long = 'A'.repeat(50000) + '达标' + 'B'.repeat(50000);
    expect(parseTrainingResult(long)).toBe('passed');
  });

  it('should handle emoji in content', () => {
    expect(parseTrainingResult('✅ 训练完成！')).toBe('passed');
  });
});

// ========== sendMessage - Reviewer 门控（P4-007 批 1 MVP） ==========

function makeChapter(content: string): Chapter {
  return {
    id: 'ch-1',
    manuscript_id: 'm1',
    title: '测试章节',
    content,
    previous_content: null,
    word_count: content.length,
    sort_order: 1,
    status: 'draft',
    last_diagnosed_at: null,
    created_at: 0,
    updated_at: 0,
  };
}

function setReviewerGateEnabled(enabled: boolean): void {
  (REVIEWER_GATE as { ENABLED: boolean }).ENABLED = enabled;
}

// P4-008 批 5：Teacher 门控开关（运行时切换，便于测试触发条件）
function setTeacherGateEnabled(enabled: boolean): void {
  (TEACHER_GATE as { ENABLED: boolean }).ENABLED = enabled;
}

describe('sendMessage - Reviewer 门控 (P4-007 批 1)', () => {
  let capturedMessages: ChatMessage[];

  beforeEach(() => {
    jest.clearAllMocks();
    capturedMessages = [];
    // streamChat 默认实现：捕获 messages 并模拟一次普通回复
    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: 'AI 回复内容', isDone: false });
        callback({ content: '', isDone: true });
      },
    );
    // 默认状态：两道门控均关闭、无主引用、无章节
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(false);
    mockedGetPrimaryReference.mockResolvedValue(null);
    mockedGetChapter.mockResolvedValue(null);
    mockedCallReviewer.mockResolvedValue(null);
    // Editor 默认返回有效 displayContent，observation 为 null
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });
    // Teacher 默认返回空 displayContent + null teacher（不触发合并）
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '',
      teacher: null,
    });
    // validateDiagnosisOutput 默认返回 null diagnosis（保持与原测试套件一致）
    mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
      passed: true,
      displayContent: display,
      diagnosis: null,
      errors: [],
    }));
  });

  async function runSendMessage() {
    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };
    await sendMessage('session-1', '用户消息', callbacks, {
      phase: 'P0_ENGAGE',
      attitude: 'doubao',
    });
    return { callbacks, capturedMessages };
  }

  // -- 触发判断 --

  it('ENABLED=false 时不调用 Reviewer（零回归）', async () => {
    setReviewerGateEnabled(false);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));

    await runSendMessage();

    expect(mockedCallReviewer).not.toHaveBeenCalled();
    expect(
      capturedMessages.some((m) => m.content.includes('审稿人门控提示')),
    ).toBe(false);
  });

  it('ENABLED=true + chapter + 内容 > 500 时调用 Reviewer', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    const longContent = 'A'.repeat(600);
    mockedGetChapter.mockResolvedValue(makeChapter(longContent));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });

    await runSendMessage();

    expect(mockedCallReviewer).toHaveBeenCalledTimes(1);
    expect(mockedCallReviewer).toHaveBeenCalledWith(longContent);
  });

  it('ENABLED=true 但非 chapter 引用时不调用 Reviewer', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'manuscript',
      ref_id: 'm-1',
    });

    await runSendMessage();

    expect(mockedCallReviewer).not.toHaveBeenCalled();
  });

  it('ENABLED=true + chapter 但内容 < 500 时不调用 Reviewer', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('短文本'));

    await runSendMessage();

    expect(mockedCallReviewer).not.toHaveBeenCalled();
  });

  // -- FAIL 路由：matched_signals 注入 --

  it('Reviewer FAIL 时注入 matched_signals 提示 system message', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue({
      genre: '玄幻',
      verdict: 'FAIL',
      matched_signals: ['开篇前 300 字纯设定说明', '视角越界'],
      reason: '命中两个信号',
      needs_editor: false,
    });

    const { capturedMessages: messages } = await runSendMessage();

    const signalMsg = messages.find((m) =>
      m.content.includes('审稿人门控提示'),
    );
    expect(signalMsg).toBeDefined();
    expect(signalMsg!.role).toBe('system');
    expect(signalMsg!.content).toContain('FAIL');
    expect(signalMsg!.content).toContain('开篇前 300 字纯设定说明');
    expect(signalMsg!.content).toContain('视角越界');
  });

  // -- PASS 路由：needs_editor=false 走现有流程（批 2：needs_editor=true 走 Editor） --

  it('Reviewer PASS + needs_editor=false 时不注入命中信号提示，走现有流程', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: false,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallReviewer).toHaveBeenCalledTimes(1);
    expect(
      capturedMessages.some((m) => m.content.includes('审稿人门控提示')),
    ).toBe(false);
    expect(mockedCallEditorStream).not.toHaveBeenCalled();
    expect(mockedStreamChat).toHaveBeenCalledTimes(1);
    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
  });

  // -- 降级路径 --

  it('Reviewer 返回 null（失败/解析失败）时降级走现有流程', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue(null);

    const { callbacks } = await runSendMessage();

    expect(mockedCallReviewer).toHaveBeenCalledTimes(1);
    expect(
      capturedMessages.some((m) => m.content.includes('审稿人门控提示')),
    ).toBe(false);
    expect(mockedStreamChat).toHaveBeenCalledTimes(1);
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it('Reviewer 抛错时降级走现有流程，不抛出', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockRejectedValue(new Error('网络错误'));

    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };

    await expect(
      sendMessage('session-1', '用户消息', callbacks, {
        phase: 'P0_ENGAGE',
        attitude: 'doubao',
      }),
    ).resolves.toBeUndefined();

    expect(mockedStreamChat).toHaveBeenCalledTimes(1);
    expect(
      capturedMessages.some((m) => m.content.includes('审稿人门控提示')),
    ).toBe(false);
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- P4-007 批 2：Editor 路由 --

  it('Reviewer PASS + needs_editor=true 时调 callEditorStream，不调现有 streamChat', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    const longContent = 'A'.repeat(600);
    mockedGetChapter.mockResolvedValue(makeChapter(longContent));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallReviewer).toHaveBeenCalledTimes(1);
    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedCallEditorStream).toHaveBeenCalledWith(
      longContent,
      expect.any(Function),
      undefined,
    );
    // 不调现有 streamChat（避免双倍 LLM 调用）
    expect(mockedStreamChat).not.toHaveBeenCalled();
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it('Reviewer FAIL 时不调 callEditorStream，走批 1 路由', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue({
      genre: '玄幻',
      verdict: 'FAIL',
      matched_signals: ['开篇前 300 字纯设定说明'],
      reason: '命中信号',
      needs_editor: false,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).not.toHaveBeenCalled();
    // 走现有 streamChat（批 1 路由：matched_signals 注入 + 现有流程）
    expect(mockedStreamChat).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  it('Editor 返回空 displayContent 时降级 onError，不抛错', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '   ',
      observation: null,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedStreamChat).not.toHaveBeenCalled();
    expect(callbacks.onError).toHaveBeenCalledWith('AI 返回为空');
    expect(callbacks.onComplete).not.toHaveBeenCalled();
  });

  it('Editor 调用抛错时降级 onError，不抛出', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });
    mockedCallEditorStream.mockRejectedValue(new Error('网络错误'));

    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };

    await expect(
      sendMessage('session-1', '用户消息', callbacks, {
        phase: 'P0_ENGAGE',
        attitude: 'doubao',
      }),
    ).resolves.toBeUndefined();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedStreamChat).not.toHaveBeenCalled();
    expect(callbacks.onError).toHaveBeenCalledWith('网络错误');
    expect(callbacks.onComplete).not.toHaveBeenCalled();
  });

  it('Editor 返回有效 observation 时 onComplete 触发', async () => {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter('A'.repeat(600)));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });
    const mockObservation = {
      possible_intent: '测试意图',
      intent_confidence: 'moderate',
      observations: [
        {
          dimension: 'character_agency',
          dimension_name: '角色主动性',
          phenomenon: '主角主动选择场景较少',
          evidence: ['片段1'],
          reader_impact: '读者可能感到角色被动',
          observation_visibility: 'moderate',
          intent_alignment: 'aligned',
        },
      ],
      overall_impression: '整体印象',
      strengths: ['优点1'],
    };
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: mockObservation,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedStreamChat).not.toHaveBeenCalled();
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });
});

// ========== sendMessage - 阶段迁移写入链路（DESIGN-002 B1） ==========

/**
 * 阶段迁移写入链路测试覆盖：
 * 1. diagnosis 含 suggested_phase 时调用 updatePhase
 * 2. diagnosis 含 suggested_beginner_level 时调用 updateBeginnerLevel
 * 3. diagnosis 不含阶段字段时不调用 updatePhase / updateBeginnerLevel
 * 4. updatePhase 失败时不影响后续流程（诊断已 commit）
 */
describe('sendMessage - 阶段迁移写入链路 (DESIGN-002 B1)', () => {
  let capturedMessages: ChatMessage[];

  beforeEach(() => {
    jest.clearAllMocks();
    capturedMessages = [];
    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: 'AI 回复内容', isDone: false });
        callback({ content: '', isDone: true });
      },
    );
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(false);
    mockedGetPrimaryReference.mockResolvedValue(null);
    mockedGetChapter.mockResolvedValue(null);
    mockedCallReviewer.mockResolvedValue(null);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '',
      teacher: null,
    });
    // 默认不输出诊断（null diagnosis）
    mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
      passed: true,
      displayContent: display,
      diagnosis: null,
      errors: [],
    }));
  });

  async function runSendMessageWithDiagnosis(diagnosis: Record<string, unknown> | null) {
    mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
      passed: true,
      displayContent: display,
      diagnosis,
      jsonValidation: { valid: true, errors: [] },
      nlValidation: { valid: true, fixes: [], cleaned: display },
    }));
    // 让 streamChat 输出含 [YS_DIAGNOSIS] 标记的文本，触发 parseDiagnosis 路径
    // 注：parseDiagnosis 要求 syndromes 是非空数组，否则返回 null；这里给一个占位症候
    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: '诊断正文', isDone: false });
        callback({
          content:
            '[YS_DIAGNOSIS]\n{"syndromes":[{"syndrome_id":"P001","name":"情绪标签化","severity":"L2","evidence":["片段"],"explanation":"解释"}],"suggested_actions":["A001"],"confidence":0.85}\n[/YS_DIAGNOSIS]',
          isDone: false,
        });
        callback({ content: '', isDone: true });
      },
    );

    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };
    await sendMessage('session-1', '用户消息', callbacks, {
      phase: 'P0_ENGAGE',
      attitude: 'doubao',
    });
    return { callbacks, capturedMessages };
  }

  it('diagnosis 含 suggested_phase 时调用 updatePhase', async () => {
    await runSendMessageWithDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_phase: 'P1_WORLD',
    });

    expect(mockedUpdatePhase).toHaveBeenCalledWith('session-1', 'P1_WORLD');
  });

  it('diagnosis 含 suggested_beginner_level 时调用 updateBeginnerLevel', async () => {
    await runSendMessageWithDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_beginner_level: 'N0_ENGAGE',
    });

    expect(mockedUpdateBeginnerLevel).toHaveBeenCalledWith('session-1', 'N0_ENGAGE');
  });

  it('diagnosis 不含阶段字段时不调用 updatePhase / updateBeginnerLevel', async () => {
    await runSendMessageWithDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
    });

    expect(mockedUpdatePhase).not.toHaveBeenCalled();
    expect(mockedUpdateBeginnerLevel).not.toHaveBeenCalled();
  });

  it('updatePhase 失败时不影响后续流程（诊断已 commit）', async () => {
    mockedUpdatePhase.mockRejectedValueOnce(new Error('DB error'));

    const { callbacks } = await runSendMessageWithDiagnosis({
      syndromes: [],
      suggested_actions: [],
      confidence: 0.8,
      suggested_phase: 'P1_WORLD',
    });

    // updatePhase 被调用过
    expect(mockedUpdatePhase).toHaveBeenCalledWith('session-1', 'P1_WORLD');
    // onComplete 仍被调用（后续流程未中断）
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onError).not.toHaveBeenCalled();
  });
});

// ========== sendMessage - Teacher 门控（P4-008 批 5） ==========

/**
 * Teacher 路由测试覆盖（≥ 5 用例，对应交接文档步骤 4）：
 * 1. TEACHER_GATE.ENABLED=false 零回归：Teacher 不触发
 * 2. Editor 分支 + 触发条件满足（pronounced observation）→ 调 callTeacherStream
 * 3. Editor 分支 + 触发条件不满足（全 subtle observation）→ 不调 callTeacherStream
 * 4. Diagnosis 分支 + 触发条件满足（L2 症候）→ 调 callTeacherStream
 * 5. Teacher 失败降级：mock callTeacherStream 抛错，验证 Editor 输出不受影响
 * 6. Editor 分支 + 触发条件满足（against >= 2）→ 调 callTeacherStream（补充 against 阈值分支）
 */
describe('sendMessage - Teacher 门控 (P4-008 批 5)', () => {
  let capturedMessages: ChatMessage[];

  beforeEach(() => {
    jest.clearAllMocks();
    capturedMessages = [];
    // streamChat 默认实现：捕获 messages 并模拟一次普通回复
    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: 'AI 回复内容', isDone: false });
        callback({ content: '', isDone: true });
      },
    );
    // 默认状态：两道门控均关闭
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(false);
    mockedGetPrimaryReference.mockResolvedValue(null);
    mockedGetChapter.mockResolvedValue(null);
    mockedCallReviewer.mockResolvedValue(null);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '',
      teacher: null,
    });
    mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
      passed: true,
      displayContent: display,
      diagnosis: null,
      errors: [],
    }));
  });

  async function runSendMessage() {
    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };
    await sendMessage('session-1', '用户消息', callbacks, {
      phase: 'P0_ENGAGE',
      attitude: 'doubao',
    });
    return { callbacks, capturedMessages };
  }

  /** 构造 Editor observation（默认全 subtle + aligned，不触发 Teacher） */
  function makeObservation(opts: {
    visibility?: string;
    alignment?: string;
  }): unknown {
    return {
      possible_intent: '测试意图',
      intent_confidence: 'moderate',
      observations: [
        {
          dimension: 'character_agency',
          dimension_name: '角色主动性',
          phenomenon: '现象描述',
          evidence: ['片段1'],
          reader_impact: '读者影响',
          observation_visibility: opts.visibility ?? 'subtle',
          intent_alignment: opts.alignment ?? 'aligned',
        },
        {
          dimension: 'character_depth',
          dimension_name: '角色深度',
          phenomenon: '现象描述2',
          evidence: ['片段2'],
          reader_impact: '读者影响2',
          observation_visibility: 'subtle',
          intent_alignment: 'aligned',
        },
        {
          dimension: 'pacing_control',
          dimension_name: '节奏控制',
          phenomenon: '现象描述3',
          evidence: ['片段3'],
          reader_impact: '读者影响3',
          observation_visibility: 'subtle',
          intent_alignment: 'aligned',
        },
      ],
      overall_impression: '整体印象',
      strengths: ['优点1'],
    };
  }

  /** 触发 Reviewer PASS + needs_editor=true 路由到 Editor 分支 */
  function routeToEditorBranch(longContent: string): void {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter(longContent));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });
  }

  // -- 用例 1：ENABLED=false 零回归（即使 observation 满足 pronounced 条件，Teacher 不触发） --

  it('TEACHER_GATE.ENABLED=false 时即使 Editor observation 含 pronounced 也不触发 Teacher', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(false); // 显式关闭 Teacher 门控
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservation({ visibility: 'pronounced' }),
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).not.toHaveBeenCalled();
    // 走原 Editor 流程，输出不含 Teacher 段
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 2：Editor 分支 + pronounced 触发条件满足 → 调 callTeacherStream --

  it('Editor 分支 + pronounced observation 满足阈值 → 调 callTeacherStream 并合并输出', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservation({ visibility: 'pronounced' }),
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '教学反馈内容',
      teacher: {
        teaching_decision: 'guide',
        teaching_reason: '理由',
        natural_language: '反馈',
      },
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).toHaveBeenCalledTimes(1);
    // 验证 Teacher 入参：source='editor'，chapterContent 为章节内容
    const teacherCallArgs = mockedCallTeacherStream.mock.calls[0];
    expect(teacherCallArgs[0]).toMatchObject({
      source: 'editor',
      chapterContent: 'A'.repeat(600),
    });
    expect(teacherCallArgs[0].editorResult.observations[0].observation_visibility).toBe('pronounced');
    // 验证 onStream 用于 Teacher 输出追加流式
    expect(teacherCallArgs[1]).toBe(callbacks.onStream);
    // 合并后 onComplete 收到 Editor + Teacher
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith(
      '编辑观察正文\n\n教学反馈内容',
      'msg-id',
    );
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 3：Editor 分支 + 全 subtle 观察不满足触发条件 → 不调 callTeacherStream --

  it('Editor 分支 + 全 subtle observation 不满足阈值 → 不调 callTeacherStream', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservation({ visibility: 'subtle', alignment: 'aligned' }),
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).not.toHaveBeenCalled();
    // 走原 Editor 流程，输出不含 Teacher 段
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 4：Diagnosis 分支 + L2 症候触发条件满足 → 调 callTeacherStream --

  it('Diagnosis 分支 + 命中 L2 症候 → 调 callTeacherStream 并合并输出', async () => {
    // 走 Diagnosis 分支：Reviewer 门控关闭（不走 Editor 路由），走默认 streamChat
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(true);

    // mock streamChat 产出含 [YS_DIAGNOSIS] 的内容，触发 parseDiagnosis 返回非 null
    // 注：parseDiagnosis 不剥离 markdown 代码块标记，需输出原始 JSON
    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: '诊断正文', isDone: false });
        callback({
          content:
            '[YS_DIAGNOSIS]\n{"syndromes":[{"syndrome_id":"P001","name":"情绪标签化","severity":"L2","evidence":["片段"],"explanation":"解释"}],"suggested_actions":["A001"],"confidence":0.85}\n[/YS_DIAGNOSIS]',
          isDone: false,
        });
        callback({ content: '', isDone: true });
      },
    );

    // mock validateDiagnosisOutput 返回含 L2 症候的 diagnosis 对象
    const l2Diagnosis = {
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
      feedback_summary: '摘要',
    };
    mockedValidateDiagnosisOutput.mockReturnValue({
      passed: true,
      displayContent: '诊断正文',
      diagnosis: l2Diagnosis,
      errors: [],
    });

    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '教学反馈',
      teacher: null,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedStreamChat).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).toHaveBeenCalledTimes(1);
    // 验证 Teacher 入参：source='diagnosis'，diagnosis 为 L2 diagnosis
    const teacherCallArgs = mockedCallTeacherStream.mock.calls[0];
    expect(teacherCallArgs[0]).toMatchObject({
      source: 'diagnosis',
      diagnosis: l2Diagnosis,
    });
    expect(teacherCallArgs[1]).toBe(callbacks.onStream);
    // 合并后 onComplete 收到 Diagnosis + Teacher
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith(
      '诊断正文\n\n教学反馈',
      'msg-id',
    );
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 5：Teacher 失败降级（mock callTeacherStream 抛错），Editor 输出不受影响 --

  it('Teacher 抛错时降级，Editor 输出不受影响（onComplete 收到原 Editor 内容）', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservation({ visibility: 'pronounced' }),
    });
    // Teacher 抛错（不应被调用方抛出，但 chat-service 内有 try/catch 兜底）
    mockedCallTeacherStream.mockRejectedValue(new Error('Teacher 网络错误'));

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).toHaveBeenCalledTimes(1);
    // 降级：teacherDisplayContent = ''，combinedContent = editorResult.displayContent
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 6（补充 against 阈值分支）：Editor 分支 + 2 个 against 观察满足触发条件 --

  it('Editor 分支 + 2 个 against observation 满足阈值 → 调 callTeacherStream', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    // 构造 2 个 against 观察的 observation（visibility 全 subtle，仅 against 满足）
    const againstObservation = {
      possible_intent: '测试意图',
      intent_confidence: 'moderate',
      observations: [
        {
          dimension: 'character_agency',
          dimension_name: '角色主动性',
          phenomenon: '现象1',
          evidence: ['片段1'],
          reader_impact: '影响1',
          observation_visibility: 'subtle',
          intent_alignment: 'against',
        },
        {
          dimension: 'character_depth',
          dimension_name: '角色深度',
          phenomenon: '现象2',
          evidence: ['片段2'],
          reader_impact: '影响2',
          observation_visibility: 'subtle',
          intent_alignment: 'against',
        },
        {
          dimension: 'pacing_control',
          dimension_name: '节奏控制',
          phenomenon: '现象3',
          evidence: ['片段3'],
          reader_impact: '影响3',
          observation_visibility: 'subtle',
          intent_alignment: 'aligned',
        },
      ],
      overall_impression: '整体印象',
      strengths: ['优点1'],
    };
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: againstObservation,
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '教学反馈',
      teacher: null,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedCallEditorStream).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream.mock.calls[0][0]).toMatchObject({
      source: 'editor',
    });
    expect(callbacks.onComplete).toHaveBeenCalledWith(
      '编辑观察正文\n\n教学反馈',
      'msg-id',
    );
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 7（Diagnosis 失败降级）：Diagnosis 分支 Teacher 抛错，Diagnosis 输出不受影响 --

  it('Diagnosis 分支 Teacher 抛错时降级，Diagnosis 输出不受影响', async () => {
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(true);

    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: '诊断正文', isDone: false });
        callback({
          content:
            '[YS_DIAGNOSIS]\n{"syndromes":[{"syndrome_id":"P001","name":"情绪标签化","severity":"L2","evidence":["片段"],"explanation":"解释"}],"suggested_actions":["A001"],"confidence":0.85}\n[/YS_DIAGNOSIS]',
          isDone: false,
        });
        callback({ content: '', isDone: true });
      },
    );

    const l2Diagnosis = {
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
      feedback_summary: '摘要',
    };
    mockedValidateDiagnosisOutput.mockReturnValue({
      passed: true,
      displayContent: '诊断正文',
      diagnosis: l2Diagnosis,
      errors: [],
    });

    mockedCallTeacherStream.mockRejectedValue(new Error('Teacher 网络错误'));

    const { callbacks } = await runSendMessage();

    expect(mockedStreamChat).toHaveBeenCalledTimes(1);
    expect(mockedCallTeacherStream).toHaveBeenCalledTimes(1);
    // 降级：teacherDisplayContent = ''，combinedContent = displayContent
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith('诊断正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });
});

// ========== sendMessage - R1 Editor observation 持久化 ==========

/**
 * R1 测试覆盖（≥ 3 用例，对应交接文档步骤 8）：
 * 1. Editor 返回 observation → 调 insertEditorObservation（teacher_triggered=true，含 pronounced/against 计数）
 * 2. Teacher 未触发时 observation 仍写入（teacher_triggered=false，全 subtle observation）
 * 3. observation 持久化失败降级（mock 抛错，Editor/Teacher 输出不受影响）
 * 4. observation=null 时不调 insertEditorObservation（边界保护）
 * 5. against 计数与 pronounced 计数正确传入 DAO（参数核对）
 */
describe('sendMessage - R1 Editor observation 持久化', () => {
  let capturedMessages: ChatMessage[];

  beforeEach(() => {
    jest.clearAllMocks();
    capturedMessages = [];
    mockedStreamChat.mockImplementation(
      async (
        messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        capturedMessages = messages;
        callback({ content: 'AI 回复内容', isDone: false });
        callback({ content: '', isDone: true });
      },
    );
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(false);
    mockedGetPrimaryReference.mockResolvedValue(null);
    mockedGetChapter.mockResolvedValue(null);
    mockedCallReviewer.mockResolvedValue(null);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '',
      teacher: null,
    });
    mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
      passed: true,
      displayContent: display,
      diagnosis: null,
      errors: [],
    }));
  });

  async function runSendMessage() {
    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };
    await sendMessage('session-1', '用户消息', callbacks, {
      phase: 'P0_ENGAGE',
      attitude: 'doubao',
    });
    return { callbacks, capturedMessages };
  }

  /** 触发 Reviewer PASS + needs_editor=true 路由到 Editor 分支 */
  function routeToEditorBranch(longContent: string): void {
    setReviewerGateEnabled(true);
    mockedGetPrimaryReference.mockResolvedValue({
      ref_type: 'chapter',
      ref_id: 'ch-1',
    });
    mockedGetChapter.mockResolvedValue(makeChapter(longContent));
    mockedCallReviewer.mockResolvedValue({
      genre: '言情',
      verdict: 'PASS',
      matched_signals: [],
      reason: 'OK',
      needs_editor: true,
    });
  }

  /** 构造 observation（可指定 visibility / alignment 数组以控制计数） */
  function makeObservationWithCounts(opts: {
    visibilities?: string[]; // 每个 observation 的 visibility
    alignments?: string[];   // 每个 observation 的 alignment
  }): unknown {
    const visibilities = opts.visibilities ?? ['subtle', 'subtle', 'subtle'];
    const alignments = opts.alignments ?? ['aligned', 'aligned', 'aligned'];
    const dimensions = ['character_agency', 'character_depth', 'pacing_control'];
    const names = ['角色主动性', '角色深度', '节奏控制'];
    return {
      possible_intent: '测试意图',
      intent_confidence: 'moderate',
      observations: visibilities.map((v, i) => ({
        dimension: dimensions[i],
        dimension_name: names[i],
        phenomenon: `现象${i + 1}`,
        evidence: [`片段${i + 1}`],
        reader_impact: `影响${i + 1}`,
        observation_visibility: v,
        intent_alignment: alignments[i],
      })),
      overall_impression: '整体印象',
      strengths: ['优点1', '优点2'],
    };
  }

  // -- 用例 1：Editor 返回 observation → 调 insertEditorObservation（teacher_triggered=true） --

  it('Editor 返回含 pronounced 的 observation → 调 insertEditorObservation 且 teacher_triggered=true', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    // 1 个 pronounced + 0 个 against → 触发 Teacher（pronounced >= 1）
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservationWithCounts({
        visibilities: ['pronounced', 'subtle', 'subtle'],
        alignments: ['aligned', 'aligned', 'aligned'],
      }),
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '教学反馈',
      teacher: null,
    });

    const { callbacks } = await runSendMessage();

    // 验证 observation 已写入 DB
    expect(mockedInsertEditorObservation).toHaveBeenCalledTimes(1);
    const callArgs = mockedInsertEditorObservation.mock.calls[0][0];
    expect(callArgs.session_id).toBe('session-1');
    expect(callArgs.message_id).toBe('msg-id');
    expect(callArgs.teacher_triggered).toBe(true);
    expect(callArgs.pronounced_count).toBe(1);
    expect(callArgs.against_count).toBe(0);
    // editorResult 完整传入
    expect(callArgs.editorResult.possible_intent).toBe('测试意图');
    expect(callArgs.editorResult.observations).toHaveLength(3);
    // 输出不受影响
    expect(callbacks.onComplete).toHaveBeenCalledWith(
      '编辑观察正文\n\n教学反馈',
      'msg-id',
    );
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 2：Teacher 未触发时 observation 仍写入（teacher_triggered=false） --

  it('Editor 返回全 subtle observation（Teacher 未触发）→ 仍调 insertEditorObservation 且 teacher_triggered=false', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    // 全 subtle + 全 aligned → 不触发 Teacher（pronounced=0 < 1, against=0 < 2）
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservationWithCounts({
        visibilities: ['subtle', 'subtle', 'subtle'],
        alignments: ['aligned', 'aligned', 'aligned'],
      }),
    });

    const { callbacks } = await runSendMessage();

    // Teacher 未触发
    expect(mockedCallTeacherStream).not.toHaveBeenCalled();
    // observation 仍写入 DB（总是写入，便于审计"为什么没触发"）
    expect(mockedInsertEditorObservation).toHaveBeenCalledTimes(1);
    const callArgs = mockedInsertEditorObservation.mock.calls[0][0];
    expect(callArgs.teacher_triggered).toBe(false);
    expect(callArgs.pronounced_count).toBe(0);
    expect(callArgs.against_count).toBe(0);
    // 输出仅含 Editor 内容
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 3：observation 持久化失败降级（Editor/Teacher 输出不受影响） --

  it('insertEditorObservation 抛错时降级，Editor/Teacher 输出不受影响', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: makeObservationWithCounts({
        visibilities: ['pronounced', 'subtle', 'subtle'],
        alignments: ['against', 'aligned', 'aligned'],
      }),
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '教学反馈',
      teacher: null,
    });
    // DB 写入失败
    mockedInsertEditorObservation.mockRejectedValue(new Error('DB 写入失败'));

    const { callbacks } = await runSendMessage();

    // observation 写入被调用（但失败）
    expect(mockedInsertEditorObservation).toHaveBeenCalledTimes(1);
    // 降级：Editor + Teacher 输出不受影响
    expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
    expect(callbacks.onComplete).toHaveBeenCalledWith(
      '编辑观察正文\n\n教学反馈',
      'msg-id',
    );
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 4：observation=null 时不调 insertEditorObservation（边界保护） --

  it('Editor 返回 observation=null 时不调 insertEditorObservation', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });

    const { callbacks } = await runSendMessage();

    expect(mockedInsertEditorObservation).not.toHaveBeenCalled();
    expect(callbacks.onComplete).toHaveBeenCalledWith('编辑观察正文', 'msg-id');
    expect(callbacks.onError).not.toHaveBeenCalled();
  });

  // -- 用例 5：against 计数与 pronounced 计数正确传入 DAO --

  it('pronounced_count / against_count 正确计算并传入 DAO（2 pronounced + 2 against 混合）', async () => {
    routeToEditorBranch('A'.repeat(600));
    setTeacherGateEnabled(true);
    // 构造 2 pronounced + 2 against + 1 aligned 的混合 observation（共 5 条）
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: {
        possible_intent: '混合意图',
        intent_confidence: 'high',
        observations: [
          {
            dimension: 'character_agency',
            dimension_name: '角色主动性',
            phenomenon: 'p1',
            evidence: ['e1'],
            reader_impact: 'r1',
            observation_visibility: 'pronounced',
            intent_alignment: 'against',
          },
          {
            dimension: 'character_depth',
            dimension_name: '角色深度',
            phenomenon: 'p2',
            evidence: ['e2'],
            reader_impact: 'r2',
            observation_visibility: 'pronounced',
            intent_alignment: 'aligned',
          },
          {
            dimension: 'pacing_control',
            dimension_name: '节奏控制',
            phenomenon: 'p3',
            evidence: ['e3'],
            reader_impact: 'r3',
            observation_visibility: 'subtle',
            intent_alignment: 'against',
          },
          {
            dimension: 'scene_craft',
            dimension_name: '场景营造',
            phenomenon: 'p4',
            evidence: ['e4'],
            reader_impact: 'r4',
            observation_visibility: 'moderate',
            intent_alignment: 'against',
          },
          {
            dimension: 'language_precision',
            dimension_name: '语言精度',
            phenomenon: 'p5',
            evidence: ['e5'],
            reader_impact: 'r5',
            observation_visibility: 'subtle',
            intent_alignment: 'aligned',
          },
        ],
        overall_impression: '混合印象',
        strengths: ['优点A'],
      },
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '教学反馈',
      teacher: null,
    });

    await runSendMessage();

    expect(mockedInsertEditorObservation).toHaveBeenCalledTimes(1);
    const callArgs = mockedInsertEditorObservation.mock.calls[0][0];
    // pronounced 计数：第 1、2 条 → 2
    expect(callArgs.pronounced_count).toBe(2);
    // against 计数：第 1、3、4 条 → 3
    expect(callArgs.against_count).toBe(3);
    // 触发 Teacher（pronounced >= 1 或 against >= 2）
    expect(callArgs.teacher_triggered).toBe(true);
    // editorResult 完整传入
    expect(callArgs.editorResult.observations).toHaveLength(5);
    expect(callArgs.editorResult.intent_confidence).toBe('high');
  });
});

// ========== sendMessage - TrainingRecord 持久化（DESIGN-002-B3c-1） ==========

describe('sendMessage - TrainingRecord 持久化 (DESIGN-002-B3c-1)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setReviewerGateEnabled(false);
    setTeacherGateEnabled(false);
    mockedGetPrimaryReference.mockResolvedValue(null);
    mockedGetChapter.mockResolvedValue(null);
    mockedCallReviewer.mockResolvedValue(null);
    mockedCallEditorStream.mockResolvedValue({
      displayContent: '编辑观察正文',
      observation: null,
    });
    mockedCallTeacherStream.mockResolvedValue({
      displayContent: '',
      teacher: null,
    });
    mockedValidateDiagnosisOutput.mockImplementation((display: string) => ({
      passed: true,
      displayContent: display,
      diagnosis: null,
      errors: [],
    }));
    mockedListActiveProblems.mockResolvedValue([
      { syndrome_id: 'P001', syndrome_name: '测试症候', severity: 'L2', confirmation_status: 'confirmed', confirmed_at: 1000 },
    ]);
  });

  it('TR-B1: FEEDBACK 阶段 + "达标" + 有 activeProblems → appendTeachingHistory 被调用，record.type="training", result="passed"', async () => {
    mockedStreamChat.mockImplementation(
      async (
        _messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        callback({ content: '训练达标了，很好', isDone: false });
        callback({ content: '', isDone: true });
      },
    );

    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };

    await sendMessage('session-1', '用户消息', callbacks, {
      phase: 'P0_ENGAGE',
      attitude: 'doubao',
    }, 'FEEDBACK');

    expect(mockedAppendTeachingHistory).toHaveBeenCalledTimes(1);
    const record = mockedAppendTeachingHistory.mock.calls[0][1];
    expect(record.type).toBe('training');
    expect(record.syndromeId).toBe('P001');
    expect(record.result).toBe('passed');
    expect(record.timestamp).toBe(1000);
    expect(record.sessionId).toBe('session-1');
  });

  it('TR-B2: 非 FEEDBACK 阶段 + "达标" → 不写入 TrainingRecord', async () => {
    mockedStreamChat.mockImplementation(
      async (
        _messages: ChatMessage[],
        callback: (r: { content: string; isDone: boolean }) => void,
      ) => {
        callback({ content: '训练达标了，很好', isDone: false });
        callback({ content: '', isDone: true });
      },
    );

    const callbacks = {
      onStream: jest.fn(),
      onComplete: jest.fn().mockResolvedValue(undefined),
      onError: jest.fn(),
    };

    await sendMessage('session-1', '用户消息', callbacks, {
      phase: 'P0_ENGAGE',
      attitude: 'doubao',
    }, 'DIAGNOSIS');

    expect(mockedAppendTeachingHistory).not.toHaveBeenCalled();
  });
});

/**
 * progressive-diagnosis 单元测试
 *
 * 覆盖范围：
 * - shouldTriggerDiagnosis: 诊断触发时机评估（首次诊断 / 再次诊断的消息数阈值）
 * - runProgressiveDiagnosis: 长文本渐进式诊断的分片、合并、上下文累积与降级逻辑
 */

import {
  shouldTriggerDiagnosis,
  runProgressiveDiagnosis,
  type ProgressiveDiagnosisOptions,
} from './progressive-diagnosis';

// ========== Mock 依赖 ==========

jest.mock('./llm-client', () => ({
  chatCompletion: jest.fn(() => Promise.resolve('{"notes":[]}')),
  streamChat: jest.fn(() => Promise.resolve()),
}));

jest.mock('../db/index', () => ({
  getDb: jest.fn(() => Promise.resolve({})),
}));

jest.mock('../assets/skills/syndrome-diagnosis', () => ({
  content: 'MOCK_SYNDROME_DIAGNOSIS_SKILL_CONTENT',
}));

jest.mock('../db/dao/diagnosis-dao', () => ({
  listActiveProblems: jest.fn(() => Promise.resolve([])),
}));

import { chatCompletion, streamChat } from './llm-client';
import { getDb } from '../db/index';
import { listActiveProblems } from '../db/dao/diagnosis-dao';

// ========== 辅助：构造 mock db ==========

interface DbOverrides {
  /** 最近一次诊断记录（null 表示从未诊断） */
  lastDiag?: { timestamp: number } | null;
  /** 用户消息总数（用于从未诊断场景） */
  msgCount?: number;
  /** 距上次诊断后的用户消息数（用于已有诊断场景） */
  msgsSince?: number;
}

/**
 * 构造一个 mock db 对象，根据 SQL 语句区分返回内容：
 * - 含 'diagnosis_results' → 返回 lastDiag
 * - 含 'created_at >'      → 返回 { cnt: msgsSince }
 * - 其他（messages 计数）   → 返回 { cnt: msgCount }
 */
function makeDb(overrides: DbOverrides = {}) {
  const { lastDiag = null, msgCount = 0, msgsSince = 0 } = overrides;
  const getFirstAsync = jest.fn(async (sql: string) => {
    if (sql.includes('diagnosis_results')) {
      return lastDiag;
    }
    if (sql.includes('created_at >')) {
      return { cnt: msgsSince };
    }
    return { cnt: msgCount };
  });
  return {
    getFirstAsync,
    getAllAsync: jest.fn(async () => []),
    runAsync: jest.fn(async () => ({ lastInsertRowId: 1, changes: 1 })),
  };
}

/** 构造多段落长文本，避免单段落触发 splitContent 死循环 */
function makeLongContent(paragraphCount = 10, paragraphSize = 500): string {
  const paragraph = 'a'.repeat(paragraphSize);
  return Array(paragraphCount).fill(paragraph).join('\n\n');
}

/** 构造 streamChat 的 mock 实现，依次通过回调推送指定内容片段 */
function makeStreamChatMock(chunks: string[]) {
  return async (
    _messages: unknown,
    onChunk: (resp: { isDone: boolean; content: string }) => void,
  ) => {
    for (const c of chunks) {
      onChunk({ isDone: false, content: c });
    }
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  // 默认值，单测可覆写
  (chatCompletion as jest.Mock).mockResolvedValue('{"notes":[]}');
  (streamChat as jest.Mock).mockResolvedValue(undefined);
  (listActiveProblems as jest.Mock).mockResolvedValue([]);
  (getDb as jest.Mock).mockResolvedValue(makeDb());
});

// ========== shouldTriggerDiagnosis ==========

describe('shouldTriggerDiagnosis', () => {
  it('从未诊断过 + 用户消息 ≥ 3 → shouldTrigger=true', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: null, msgCount: 5 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(true);
    expect(result.messagesSinceLastDiagnosis).toBe(5);
    expect(result.reason).toContain('5');
    expect(result.reason).toContain('首次诊断');
  });

  it('从未诊断过 + 用户消息 = 3（边界）→ shouldTrigger=true', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: null, msgCount: 3 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(true);
    expect(result.messagesSinceLastDiagnosis).toBe(3);
  });

  it('从未诊断过 + 用户消息 < 3 → shouldTrigger=false', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: null, msgCount: 2 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(false);
    expect(result.messagesSinceLastDiagnosis).toBe(2);
    expect(result.reason).toContain('2');
  });

  it('从未诊断过 + 用户消息 = 0 → shouldTrigger=false', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: null, msgCount: 0 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(false);
    expect(result.messagesSinceLastDiagnosis).toBe(0);
  });

  it('已有诊断 + 距上次诊断消息 ≥ 3 → shouldTrigger=true', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: { timestamp: 1000 }, msgsSince: 4 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(true);
    expect(result.messagesSinceLastDiagnosis).toBe(4);
    expect(result.reason).toContain('4');
    expect(result.reason).toContain('重新诊断');
  });

  it('已有诊断 + 距上次诊断消息 = 3（边界）→ shouldTrigger=true', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: { timestamp: 1000 }, msgsSince: 3 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(true);
    expect(result.messagesSinceLastDiagnosis).toBe(3);
  });

  it('已有诊断 + 距上次诊断消息 < 3 → shouldTrigger=false', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: { timestamp: 1000 }, msgsSince: 2 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(false);
    expect(result.messagesSinceLastDiagnosis).toBe(2);
    expect(result.reason).toContain('2');
  });

  it('已有诊断 + 距上次诊断消息 = 0 → shouldTrigger=false', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: { timestamp: 1000 }, msgsSince: 0 }),
    );

    const result = await shouldTriggerDiagnosis('session-1');

    expect(result.shouldTrigger).toBe(false);
    expect(result.messagesSinceLastDiagnosis).toBe(0);
  });

  it('正确返回 messagesSinceLastDiagnosis 字段', async () => {
    (getDb as jest.Mock).mockResolvedValue(
      makeDb({ lastDiag: null, msgCount: 7 }),
    );

    const result = await shouldTriggerDiagnosis('session-xyz');

    expect(result).toHaveProperty('messagesSinceLastDiagnosis', 7);
    expect(typeof result.messagesSinceLastDiagnosis).toBe('number');
  });
});

// ========== runProgressiveDiagnosis ==========

describe('runProgressiveDiagnosis', () => {
  it('内容长度 ≤ CHUNK_THRESHOLD(4000) → 返回 null（不走渐进式流程）', async () => {
    const onContent = jest.fn();
    const onProgress = jest.fn();
    const options: ProgressiveDiagnosisOptions = {
      content: '短文本内容',
      title: '测试章节',
    };

    const result = await runProgressiveDiagnosis(options, onContent, onProgress);

    expect(result).toBeNull();
    expect(chatCompletion).not.toHaveBeenCalled();
    expect(streamChat).not.toHaveBeenCalled();
    expect(onContent).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
    expect(listActiveProblems).not.toHaveBeenCalled();
  });

  it('长文本 → 走分片流程，调用 chatCompletion 和 streamChat，返回 ProgressiveResult', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue(
      JSON.stringify({
        notes: [
          {
            syndromeId: 'P003',
            description: '情绪标签化问题',
            evidence: ['他生气地走开了'],
            severity: 'L2',
          },
        ],
      }),
    );

    const streamedChunks = ['[YS_DIAGNOSIS]', '最终诊断', '[/YS_DIAGNOSIS]'];
    (streamChat as jest.Mock).mockImplementation(makeStreamChatMock(streamedChunks));

    const onContent = jest.fn();
    const onProgress = jest.fn();
    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500), // 5018 字符，> 4000
      title: '长章节',
    };

    const result = await runProgressiveDiagnosis(options, onContent, onProgress);

    expect(result).not.toBeNull();
    expect(result!.chunkCount).toBeGreaterThan(0);
    expect(result!.failedChunks).toBe(0);
    expect(result!.fullContent).toBe(streamedChunks.join(''));

    expect(chatCompletion).toHaveBeenCalled();
    expect(streamChat).toHaveBeenCalledTimes(1);
    expect(onContent).toHaveBeenCalledTimes(1);
    expect(onContent).toHaveBeenCalledWith(streamedChunks.join(''));

    // chunk 阶段进度：每个分片触发一次 (i+1, total)
    const chunkProgressCalls = onProgress.mock.calls.filter(c => c[0] === 'chunk');
    expect(chunkProgressCalls).toHaveLength(result!.chunkCount);
    // merge 阶段进度：触发一次 (0, 1)
    const mergeProgressCalls = onProgress.mock.calls.filter(c => c[0] === 'merge');
    expect(mergeProgressCalls).toHaveLength(1);
    expect(mergeProgressCalls[0][1]).toBe(0);
    expect(mergeProgressCalls[0][2]).toBe(1);
  });

  it('sessionId 传入时调用 listActiveProblems 累积诊断上下文', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue('{"notes":[]}');
    (streamChat as jest.Mock).mockImplementation(
      makeStreamChatMock(['诊断结果']),
    );
    (listActiveProblems as jest.Mock).mockResolvedValue([
      { syndrome_id: 'P003', syndrome_name: '情绪标签化', severity: 'L2' },
      { syndrome_id: 'P005', syndrome_name: '视角漂移', severity: 'L1' },
    ]);

    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500),
      title: '长章节',
      sessionId: 'session-with-history',
    };

    await runProgressiveDiagnosis(options, jest.fn());

    expect(listActiveProblems).toHaveBeenCalledWith('session-with-history');
  });

  it('sessionId 为空时不调用 listActiveProblems', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue('{"notes":[]}');
    (streamChat as jest.Mock).mockImplementation(
      makeStreamChatMock(['诊断结果']),
    );

    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500),
      title: '长章节',
    };

    await runProgressiveDiagnosis(options, jest.fn());

    expect(listActiveProblems).not.toHaveBeenCalled();
  });

  it('所有分片都失败 → 返回 null', async () => {
    (chatCompletion as jest.Mock).mockRejectedValue(
      new Error('LLM unavailable'),
    );

    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500),
      title: '长章节',
    };

    const result = await runProgressiveDiagnosis(options, jest.fn(), jest.fn());

    expect(result).toBeNull();
    expect(streamChat).not.toHaveBeenCalled();
  });

  it('部分分片失败但非全部 → 仍走 merge 流程', async () => {
    // 第一个分片成功，后续分片失败
    (chatCompletion as jest.Mock)
      .mockResolvedValueOnce(
        JSON.stringify({
          notes: [
            {
              syndromeId: 'P003',
              description: '问题',
              evidence: ['x'],
              severity: 'L1',
            },
          ],
        }),
      )
      .mockRejectedValue(new Error('LLM error'));
    (streamChat as jest.Mock).mockImplementation(
      makeStreamChatMock(['部分诊断结果']),
    );

    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500),
      title: '长章节',
    };

    const result = await runProgressiveDiagnosis(options, jest.fn());

    expect(result).not.toBeNull();
    expect(result!.failedChunks).toBeGreaterThan(0);
    expect(result!.failedChunks).toBeLessThan(result!.chunkCount);
    expect(streamChat).toHaveBeenCalledTimes(1);
  });

  it('intent=followup 时不影响主流程，仍返回 ProgressiveResult', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue('{"notes":[]}');
    (streamChat as jest.Mock).mockImplementation(
      makeStreamChatMock(['跟进诊断']),
    );

    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500),
      title: '长章节',
      intent: 'followup',
    };

    const result = await runProgressiveDiagnosis(options, jest.fn());

    expect(result).not.toBeNull();
    expect(result!.fullContent).toBe('跟进诊断');
  });

  it('intent=recheck 时不影响主流程，仍返回 ProgressiveResult', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue('{"notes":[]}');
    (streamChat as jest.Mock).mockImplementation(
      makeStreamChatMock(['复检诊断']),
    );

    const options: ProgressiveDiagnosisOptions = {
      content: makeLongContent(10, 500),
      title: '长章节',
      intent: 'recheck',
    };

    const result = await runProgressiveDiagnosis(options, jest.fn());

    expect(result).not.toBeNull();
    expect(result!.fullContent).toBe('复检诊断');
  });
});

/**
 * editor-service 单元测试
 *
 * 覆盖 callEditorStream 的成功/失败/流式拦截路径。
 * mock llm-client.streamChat，模拟流式 chunk 输出，验证：
 * - [YS_EDITOR] 块拦截（不转发 displayContent）
 * - 解析 + 校验串联
 * - 各种降级路径
 */

import { streamChat } from './llm-client';
import { callEditorStream } from './editor-service';

jest.mock('./llm-client', () => ({
  streamChat: jest.fn(),
}));

const makeEditorObservation = (overrides: Record<string, unknown> = {}) => ({
  dimension: 'character_agency',
  dimension_name: '角色行动力',
  phenomenon: '主角被动',
  evidence: ['第2段主角只是听别人说'],
  reader_impact: '读者感受不到主角存在',
  observation_visibility: 'subtle',
  intent_alignment: 'aligned',
  ...overrides,
});

const makeEditorResult = (overrides: Record<string, unknown> = {}) => ({
  possible_intent: '展示主角成长',
  intent_confidence: 'high',
  observations: [
    makeEditorObservation(),
    makeEditorObservation({ dimension: 'pacing_control', dimension_name: '节奏控制' }),
    makeEditorObservation({ dimension: 'dialogue_dynamics', dimension_name: '对话张力' }),
  ],
  overall_impression: '整体不错',
  strengths: ['文笔流畅', '人物鲜明'],
  ...overrides,
});

const wrapEditor = (display: string, editorJson: string) =>
  `${display}\n[YS_EDITOR]\n${editorJson}\n[/YS_EDITOR]`;

type StreamChunk = { content?: string; isDone?: boolean };

function mockStreamChunks(chunks: StreamChunk[]) {
  (streamChat as jest.Mock).mockImplementation(
    (_messages: unknown[], onChunk: (r: StreamChunk) => void) => {
      for (const chunk of chunks) {
        onChunk(chunk);
      }
      onChunk({ isDone: true });
      return Promise.resolve();
    },
  );
}

describe('callEditorStream', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('成功路径：displayContent 不含 [YS_EDITOR]，observation 校验通过', async () => {
    const editorJson = JSON.stringify(makeEditorResult());
    const full = wrapEditor('这段文字的叙事节奏不错。', editorJson);

    mockStreamChunks([{ content: full }]);

    const onStream = jest.fn();
    const result = await callEditorStream('test text', onStream);

    expect(result.displayContent).toBe('这段文字的叙事节奏不错。');
    expect(result.observation).not.toBeNull();
    expect(result.observation!.observations).toHaveLength(3);
    expect(onStream).toHaveBeenCalled();
    const streamed = onStream.mock.calls
      .map((c: string[]) => c[0])
      .join('');
    expect(streamed.trim()).toBe('这段文字的叙事节奏不错。');
    expect(streamed).not.toContain('[YS_EDITOR]');
  });

  it('流式 chunk 中 [YS_EDITOR] 跨 chunk 拆分时不误转发', async () => {
    const editorJson = JSON.stringify(makeEditorResult());
    const before = '先看一下这段文字。';
    const marker = '[YS_EDITOR]';
    const after = `${editorJson}\n[/YS_EDITOR]`;

    const chunk1 = before + marker.slice(0, 4);
    const chunk2 = marker.slice(4) + after;

    mockStreamChunks([{ content: chunk1 }, { content: chunk2 }]);

    const onStream = jest.fn();
    const result = await callEditorStream('test', onStream);

    expect(result.displayContent).toBe(before);
    const streamed = onStream.mock.calls
      .map((c: string[]) => c[0])
      .join('');
    expect(streamed).toBe(before);
    expect(streamed).not.toContain('[YS_EDITOR]');
    expect(result.observation).not.toBeNull();
  });

  it('无 [YS_EDITOR] 块 → observation=null，displayContent 为全文', async () => {
    mockStreamChunks([{ content: '只是普通回复。' }]);

    const onStream = jest.fn();
    const result = await callEditorStream('test', onStream);

    expect(result.displayContent).toBe('只是普通回复。');
    expect(result.observation).toBeNull();
  });

  it('JSON 缺字段 → validator failed → observation=null', async () => {
    const badJson = JSON.stringify({ observations: [] });
    mockStreamChunks([{ content: wrapEditor('ok', badJson) }]);

    const result = await callEditorStream('test', jest.fn());
    expect(result.observation).toBeNull();
    expect(result.displayContent).toBe('ok');
  });

  it('streamChat 抛错 → 返回兜底文案，不 throw', async () => {
    (streamChat as jest.Mock).mockRejectedValue(new Error('network error'));

    const result = await callEditorStream('test', jest.fn());
    expect(result.displayContent).toContain('审稿通过');
    expect(result.observation).toBeNull();
  });

  it('observations 含判决词 → validator 拒 → observation=null', async () => {
    const badObs = makeEditorResult({
      observations: [
        makeEditorObservation({ phenomenon: '你应该改这里' }),
        makeEditorObservation({ dimension: 'pacing_control', dimension_name: '节奏' }),
        makeEditorObservation({ dimension: 'dialogue_dynamics', dimension_name: '对话' }),
      ],
    });
    mockStreamChunks([{ content: wrapEditor('review', JSON.stringify(badObs)) }]);

    const result = await callEditorStream('test', jest.fn());
    expect(result.observation).toBeNull();
  });

  it('user prompt 包含传入的文本', async () => {
    const testText = '一段测试章节内容';
    mockStreamChunks([{ content: wrapEditor('ok', JSON.stringify(makeEditorResult())) }]);

    await callEditorStream(testText, jest.fn());

    const callArgs = (streamChat as jest.Mock).mock.calls[0][0];
    const userMsg = callArgs.find((m: { role: string }) => m.role === 'user');
    expect(userMsg.content).toContain(testText);
  });

  it('abortSignal 透传给 streamChat', async () => {
    mockStreamChunks([]);
    const controller = new AbortController();

    await callEditorStream('test', jest.fn(), controller.signal);

    const callArgs = (streamChat as jest.Mock).mock.calls[0];
    expect(callArgs[2]).toBe(controller.signal);
  });
});

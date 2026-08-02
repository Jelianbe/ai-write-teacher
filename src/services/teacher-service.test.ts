/**
 * teacher-service 单元测试
 *
 * 覆盖 callTeacherStream 的 Editor/Diagnosis 两分支 + 降级路径。
 * mock llm-client.streamChat，模拟流式 chunk 输出。
 */

import { streamChat } from './llm-client';
import { callTeacherStream } from './teacher-service';
import type { EditorResult } from './editor-validator';
import type { DiagnosisResult } from '../types/db';

jest.mock('./llm-client', () => ({
  streamChat: jest.fn(),
}));

const makeTeacherResult = (overrides: Record<string, unknown> = {}) => ({
  teaching_decision: 'guide',
  teaching_reason: '有明确改进空间',
  natural_language: '这段可以从角色动作入手优化。',
  training_task: {
    target_syndrome_id: 'P001',
    target_dimension: 'character_agency',
    task_type: 'rewrite',
    task_description: '改写第2段，用动作展示情绪',
    difficulty: 'easy',
    evaluation_criteria: ['动作描写生动'],
  },
  ...overrides,
});

const wrapTeacher = (display: string, teacherJson: string) =>
  `${display}\n[YS_TEACHER]\n${teacherJson}\n[/YS_TEACHER]`;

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

function makeEditorResult(): EditorResult {
  return {
    possible_intent: '展示主角成长',
    intent_confidence: 'high',
    observations: [
      {
        dimension: 'character_agency',
        dimension_name: '角色行动力',
        phenomenon: '主角被动',
        evidence: ['第2段主角只是听别人说'],
        reader_impact: '读者感受不到主角存在',
        observation_visibility: 'subtle',
        intent_alignment: 'aligned',
      },
      {
        dimension: 'pacing_control',
        dimension_name: '节奏控制',
        phenomenon: '节奏偏慢',
        evidence: ['开篇铺垫过长'],
        reader_impact: '读者容易走神',
        observation_visibility: 'pronounced',
        intent_alignment: 'against',
      },
      {
        dimension: 'dialogue_dynamics',
        dimension_name: '对话张力',
        phenomenon: '对话平淡',
        evidence: ['对话信息量低'],
        reader_impact: '缺乏戏剧张力',
        observation_visibility: 'moderate',
        intent_alignment: 'aligned',
      },
    ],
    overall_impression: '整体不错',
    strengths: ['文笔流畅', '人物鲜明'],
  } as EditorResult;
}

function makeDiagnosisResult(): Omit<DiagnosisResult, 'session_id' | 'message_id'> {
  return {
    syndromes: [
      {
        syndrome_id: 'P001',
        name: '情绪标签化',
        severity: 'L2',
        evidence: ['她很开心'],
        explanation: '直接用情绪词概括',
      },
    ],
    suggested_actions: ['加强动作描写'],
    confidence: 0.9,
    feedback_summary: '有明确情绪标签化问题',
  };
}

describe('callTeacherStream', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Editor 分支', () => {
    it('成功路径：displayContent 不含 [YS_TEACHER]，teacher 校验通过', async () => {
      const teacherJson = JSON.stringify(makeTeacherResult());
      const full = wrapTeacher('我们来看看这段文字可以怎么优化。', teacherJson);

      mockStreamChunks([{ content: full }]);

      const onStream = jest.fn();
      const result = await callTeacherStream(
        {
          source: 'editor',
          editorResult: makeEditorResult(),
          chapterContent: 'test chapter',
        },
        onStream,
      );

      expect(result.displayContent.trim()).toBe('我们来看看这段文字可以怎么优化。');
      expect(result.displayContent).not.toContain('[YS_TEACHER]');
      expect(result.teacher).not.toBeNull();
      expect(result.teacher!.teaching_decision).toBe('guide');
      expect(result.teacher!.training_task).not.toBeNull();
    });

    it('user prompt 包含 observation JSON', async () => {
      const teacherJson = JSON.stringify(makeTeacherResult());
      mockStreamChunks([{ content: wrapTeacher('ok', teacherJson) }]);

      const editorResult = makeEditorResult();
      await callTeacherStream(
        { source: 'editor', editorResult, chapterContent: 'chapter' },
        jest.fn(),
      );

      const callArgs = (streamChat as jest.Mock).mock.calls[0][0];
      const userMsg = callArgs.find((m: { role: string }) => m.role === 'user');
      expect(userMsg.content).toContain('编辑观察');
      expect(userMsg.content).toContain('character_agency');
    });
  });

  describe('Diagnosis 分支', () => {
    it('成功路径：displayContent 不含 [YS_TEACHER]，teacher 校验通过', async () => {
      const teacherJson = JSON.stringify(makeTeacherResult({
        teaching_decision: 'train',
      }));
      const full = wrapTeacher('根据诊断结果，我们做一个针对性练习。', teacherJson);

      mockStreamChunks([{ content: full }]);

      const onStream = jest.fn();
      const result = await callTeacherStream(
        {
          source: 'diagnosis',
          diagnosis: makeDiagnosisResult(),
          chapterContent: 'test chapter',
        },
        onStream,
      );

      expect(result.displayContent.trim()).toBe('根据诊断结果，我们做一个针对性练习。');
      expect(result.displayContent).not.toContain('[YS_TEACHER]');
      expect(result.teacher).not.toBeNull();
      expect(result.teacher!.teaching_decision).toBe('train');
    });

    it('user prompt 包含 syndromes JSON', async () => {
      const teacherJson = JSON.stringify(makeTeacherResult());
      mockStreamChunks([{ content: wrapTeacher('ok', teacherJson) }]);

      const diagnosis = makeDiagnosisResult();
      await callTeacherStream(
        { source: 'diagnosis', diagnosis, chapterContent: 'chapter' },
        jest.fn(),
      );

      const callArgs = (streamChat as jest.Mock).mock.calls[0][0];
      const userMsg = callArgs.find((m: { role: string }) => m.role === 'user');
      expect(userMsg.content).toContain('诊断结果');
      expect(userMsg.content).toContain('P001');
    });
  });

  describe('降级路径', () => {
    it('无 [YS_TEACHER] 块 → teacher=null，displayContent 为全文', async () => {
      mockStreamChunks([{ content: '只是普通回复。' }]);

      const result = await callTeacherStream(
        { source: 'editor', editorResult: makeEditorResult(), chapterContent: 'c' },
        jest.fn(),
      );

      expect(result.teacher).toBeNull();
      expect(result.displayContent).toBe('只是普通回复。');
    });

    it('JSON 缺字段 → validator failed → teacher=null', async () => {
      const badJson = JSON.stringify({ teaching_decision: 'guide' });
      mockStreamChunks([{ content: wrapTeacher('ok', badJson) }]);

      const result = await callTeacherStream(
        { source: 'editor', editorResult: makeEditorResult(), chapterContent: 'c' },
        jest.fn(),
      );

      expect(result.teacher).toBeNull();
    });

    it('natural_language 含判决词 → validator 拒 → teacher=null', async () => {
      const bad = makeTeacherResult({
        natural_language: '你必须修改这里，否则就失败了。',
      });
      mockStreamChunks([{ content: wrapTeacher('review', JSON.stringify(bad)) }]);

      const result = await callTeacherStream(
        { source: 'editor', editorResult: makeEditorResult(), chapterContent: 'c' },
        jest.fn(),
      );

      expect(result.teacher).toBeNull();
    });

    it('streamChat 抛错 → 返回空 displayContent，不 throw', async () => {
      (streamChat as jest.Mock).mockRejectedValue(new Error('network error'));

      const result = await callTeacherStream(
        { source: 'editor', editorResult: makeEditorResult(), chapterContent: 'c' },
        jest.fn(),
      );

      expect(result.displayContent).toBe('');
      expect(result.teacher).toBeNull();
    });

    it('abortSignal 透传给 streamChat', async () => {
      mockStreamChunks([]);
      const controller = new AbortController();

      await callTeacherStream(
        { source: 'editor', editorResult: makeEditorResult(), chapterContent: 'c' },
        jest.fn(),
        controller.signal,
      );

      const callArgs = (streamChat as jest.Mock).mock.calls[0];
      expect(callArgs[2]).toBe(controller.signal);
    });
  });
});

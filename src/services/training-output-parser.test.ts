/**
 * TRAINING-V3-AI-LIBERATION 阶段A：训练输出协议解析器测试
 */
import { parseTrainingEvaluation, TRAINING_START, TRAINING_END } from './training-output-parser';

describe('parseTrainingEvaluation', () => {
  describe('[YS_TRAINING] 协议解析', () => {
    test('完整协议块 → 返回完整评估', () => {
      const content = `你的修改很好。
${TRAINING_START}
{
  "result": "passed",
  "reason": "学员将情绪标签换成了可观察的动作，证据模式消失",
  "evidence": ["他很生气 → 他把杯子重重搁在桌上"],
  "next_step": "下一轮让动作同时传达两种情绪",
  "state_suggestion": "in_progress"
}
${TRAINING_END}`;
      const result = parseTrainingEvaluation(content);
      expect(result).toEqual({
        result: 'passed',
        reason: '学员将情绪标签换成了可观察的动作，证据模式消失',
        evidence: ['他很生气 → 他把杯子重重搁在桌上'],
        nextStep: '下一轮让动作同时传达两种情绪',
        stateSuggestion: 'in_progress',
      });
    });

    test('协议在文本中间也能提取（协议前有反馈正文）', () => {
      const content = `反馈正文……${TRAINING_START}\n{"result":"partial","reason":"方向对但没到位"}\n${TRAINING_END}`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('partial');
      expect(result?.reason).toBe('方向对但没到位');
    });

    test('中文引号容错（parseJsonLenient）', () => {
      const content = `${TRAINING_START}
{"result":"failed","reason":"学员仍然使用情绪标签，原文“他很难过”未修改"}
${TRAINING_END}`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('failed');
      expect(result?.reason).toContain('他很难过');
    });

    test('AI 判断与代码数据冲突时以协议 result 为准（解放核心）', () => {
      // 正文包含"达标"关键词，但协议明确判 failed——协议优先
      const content = `本次训练部分达标，但……${TRAINING_START}\n{"result":"failed","reason":"只是换了另一个情绪词，本质模式没变"}\n${TRAINING_END}`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('failed');
      expect(result?.reason).toBe('只是换了另一个情绪词，本质模式没变');
    });

    test('result 非法值 → 协议失败回退关键词', () => {
      const content = `${TRAINING_START}\n{"result":"excellent"}\n${TRAINING_END} 本次训练达标了`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('passed');
      expect(result?.reason).toBeUndefined();
    });

    test('result 缺失 → 协议失败回退关键词', () => {
      const content = `${TRAINING_START}\n{"reason":"没写result"}\n${TRAINING_END} 未达标`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('failed');
    });

    test('缺少结束标记 → 回退关键词', () => {
      const content = `${TRAINING_START}\n{"result":"passed"}\n 训练完成`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('passed');
    });

    test('协议 JSON 非 JSON 内容 → 回退关键词', () => {
      const content = `${TRAINING_START} 这是一段话 ${TRAINING_END} 你通过了`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('passed');
    });

    test('state_suggestion 非法值被忽略', () => {
      const content = `${TRAINING_START}\n{"result":"passed","state_suggestion":"super_master"}\n${TRAINING_END}`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('passed');
      expect(result?.stateSuggestion).toBeUndefined();
    });

    test('空 evidence 数组被忽略', () => {
      const content = `${TRAINING_START}\n{"result":"passed","evidence":[]}\n${TRAINING_END}`;
      const result = parseTrainingEvaluation(content);
      expect(result?.result).toBe('passed');
      expect(result?.evidence).toBeUndefined();
    });
  });

  describe('关键词兜底（无协议）', () => {
    test('纯文本"达标" → passed', () => {
      expect(parseTrainingEvaluation('你的训练达标了，很好')?.result).toBe('passed');
    });

    test('纯文本"部分达标" → partial', () => {
      expect(parseTrainingEvaluation('你的写作部分达标，继续加油')?.result).toBe('partial');
    });

    test('纯文本"未达标" → failed', () => {
      expect(parseTrainingEvaluation('本次训练未达标，需要重新练习')?.result).toBe('failed');
    });

    test('空内容 → null', () => {
      expect(parseTrainingEvaluation('')).toBeNull();
    });

    test('无关内容 → null', () => {
      expect(parseTrainingEvaluation('今天天气真好')).toBeNull();
    });
  });
});

/**
 * chat-service 单元测试
 *
 * 覆盖导出的纯函数 parseTrainingResult。
 * 需要 mock 外部依赖以阻止模块级的导入链失败。
 */

import { parseTrainingResult } from './chat-service';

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

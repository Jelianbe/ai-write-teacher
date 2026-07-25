/**
 * reviewer-service 单元测试
 *
 * 覆盖 callReviewer 的成功/失败路径。
 * mock llm-client.chatCompletion，验证 parseReviewerReview +
 * validateReviewerOutput 的串联调用和降级逻辑。
 */

import { chatCompletion } from './llm-client';
import { callReviewer } from './reviewer-service';

jest.mock('./llm-client', () => ({
  chatCompletion: jest.fn(),
}));

const PASS_JSON = JSON.stringify({
  genre: '言情',
  verdict: 'PASS',
  matched_signals: [],
  reason: '文本符合言情类型标准，未命中任何技术问题信号',
  needs_editor: true,
  review_summary: '文笔自然',
});

const FAIL_JSON = JSON.stringify({
  genre: '悬疑',
  verdict: 'FAIL',
  matched_signals: ['节奏拖沓', '信息密度低'],
  reason: '命中两个技术问题信号',
  needs_editor: false,
  review_summary: '开场节奏慢',
});

const wrap = (display: string, reviewJson: string) =>
  `${display}\n[YS_REVIEW]\n${reviewJson}\n[/YS_REVIEW]`;

describe('callReviewer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('PASS 结果：解析+校验通过，返回 ReviewerResult', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue(
      wrap('文本整体流畅。', PASS_JSON),
    );
    const result = await callReviewer('test text');
    expect(result).not.toBeNull();
    expect(result!.verdict).toBe('PASS');
    expect(result!.genre).toBe('言情');
    expect(result!.needs_editor).toBe(true);
    expect(chatCompletion).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ role: 'system' }),
        expect.objectContaining({ role: 'user' }),
      ]),
    );
  });

  it('FAIL 结果：解析+校验通过，返回 ReviewerResult', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue(
      wrap('以下是审稿意见。', FAIL_JSON),
    );
    const result = await callReviewer('test text');
    expect(result).not.toBeNull();
    expect(result!.verdict).toBe('FAIL');
    expect(result!.matched_signals).toHaveLength(2);
    expect(result!.needs_editor).toBe(false);
  });

  it('chatCompletion 抛错 → 返回 null（降级）', async () => {
    (chatCompletion as jest.Mock).mockRejectedValue(new Error('API 500'));
    const result = await callReviewer('test text');
    expect(result).toBeNull();
  });

  it('无 [YS_REVIEW] 块 → parse 返回 null → 返回 null', async () => {
    (chatCompletion as jest.Mock).mockResolvedValue('只是一段纯文本回复');
    const result = await callReviewer('test text');
    expect(result).toBeNull();
  });

  it('JSON 缺字段 → validator failed → 返回 null', async () => {
    const badJson = JSON.stringify({ verdict: 'PASS' });
    (chatCompletion as jest.Mock).mockResolvedValue(
      wrap('review', badJson),
    );
    const result = await callReviewer('test text');
    expect(result).toBeNull();
  });

  it('user prompt 包含传入的文本', async () => {
    const testText = '一段测试文本';
    (chatCompletion as jest.Mock).mockResolvedValue(wrap('ok', PASS_JSON));
    await callReviewer(testText);
    const callArgs = (chatCompletion as jest.Mock).mock.calls[0][0];
    const userMsg = callArgs.find((m: { role: string }) => m.role === 'user');
    expect(userMsg.content).toContain(testText);
  });
});

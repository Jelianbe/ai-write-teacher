/**
 * reviewer-parser.ts 测试
 * 覆盖：parseReviewerReview / getReviewerPendingMarkerPrefix
 *
 * 参照 editor-parser.test.ts 的设计模式
 */

import { parseReviewerReview, getReviewerPendingMarkerPrefix } from './reviewer-parser';

const makeValidReviewObj = (overrides: Record<string, unknown> = {}) => ({
  genre: '言情',
  verdict: 'PASS',
  matched_signals: [],
  reason: '文本符合言情类型标准，未命中任何技术问题信号',
  needs_editor: true,
  ...overrides,
});

const wrap = (display: string, reviewJson: string) =>
  `${display}\n[YS_REVIEW]\n${reviewJson}\n[/YS_REVIEW]`;

// ============================================================
// parseReviewerReview
// ============================================================
describe('parseReviewerReview', () => {
  it('returns displayContent = rawText when no marker present', () => {
    const raw = '这是一段普通的回复文本，没有任何审稿标记。';
    const result = parseReviewerReview(raw);
    expect(result.displayContent).toBe(raw);
    expect(result.review).toBeNull();
  });

  it('parses valid PASS review with all required fields', () => {
    const json = JSON.stringify(makeValidReviewObj());
    const raw = wrap('审稿完成。', json);
    const result = parseReviewerReview(raw);

    expect(result.displayContent).toBe('审稿完成。');
    expect(result.review).not.toBeNull();
    expect(result.review!.genre).toBe('言情');
    expect(result.review!.verdict).toBe('PASS');
    expect(result.review!.matched_signals).toEqual([]);
    expect(result.review!.needs_editor).toBe(true);
  });

  it('parses valid FAIL review with matched_signals', () => {
    const json = JSON.stringify(makeValidReviewObj({
      verdict: 'FAIL',
      matched_signals: ['开篇前 300 字纯设定说明', '视角越界'],
      reason: '命中两个技术问题信号',
      needs_editor: false,
    }));
    const raw = wrap('审稿完成。', json);
    const result = parseReviewerReview(raw);

    expect(result.review!.verdict).toBe('FAIL');
    expect(result.review!.matched_signals).toHaveLength(2);
    expect(result.review!.needs_editor).toBe(false);
  });

  it('parses review wrapped in markdown code block', () => {
    const json = '```json\n' + JSON.stringify(makeValidReviewObj()) + '\n```';
    const raw = wrap('正文。', json);
    const result = parseReviewerReview(raw);

    expect(result.review).not.toBeNull();
    expect(result.review!.verdict).toBe('PASS');
  });

  it('parses review wrapped in plain markdown (no json lang)', () => {
    const json = '```\n' + JSON.stringify(makeValidReviewObj()) + '\n```';
    const raw = wrap('正文。', json);
    const result = parseReviewerReview(raw);

    expect(result.review).not.toBeNull();
  });

  it('returns null when start marker exists but end marker missing', () => {
    const json = JSON.stringify(makeValidReviewObj());
    const raw = `正文。[YS_REVIEW]\n${json}`;
    const result = parseReviewerReview(raw);

    // 有起始无结束 → displayContent 是起始前的内容
    expect(result.review).toBeNull();
    expect(result.displayContent).toBe('正文。');
  });

  it('returns null when JSON is invalid', () => {
    const raw = wrap('正文。', '{invalid json}');
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
    expect(result.displayContent).toBe('正文。');
  });

  it('parses JSON with Chinese full-width quotes (LLM 偶发输出容错)', () => {
    // 模拟 DeepSeek 偶发输出中文引号（U+201C/U+201D）导致原生 JSON.parse 失败
    // 来源: P4-008 四层 smoke test 文本1 的真实失败案例
    const chineseQuoteJson =
      '{\u201Cgenre\u201D:\u201C言情\u201D,\u201Cverdict\u201D:\u201CPASS\u201D,\u201Cmatched_signals\u201D:[],\u201Creason\u201D:\u201Cok\u201D,\u201Cneeds_editor\u201D:true}';
    const raw = wrap('正文。', chineseQuoteJson);
    const result = parseReviewerReview(raw);

    expect(result.review).not.toBeNull();
    expect(result.review!.genre).toBe('言情');
    expect(result.review!.verdict).toBe('PASS');
    expect(result.review!.needs_editor).toBe(true);
  });

  it('returns null when verdict is missing (schema fail)', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { verdict: _v, ...rest } = makeValidReviewObj();
    const raw = wrap('正文。', JSON.stringify(rest));
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
  });

  it('returns null when genre is empty (schema fail)', () => {
    const obj = makeValidReviewObj({ genre: '' });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
  });

  it('returns null when verdict is invalid value (schema fail)', () => {
    const obj = makeValidReviewObj({ verdict: 'MAYBE' });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
  });

  it('returns null when needs_editor is missing (schema fail)', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { needs_editor: _n, ...rest } = makeValidReviewObj();
    const raw = wrap('正文。', JSON.stringify(rest));
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
  });

  it('returns null when reason is empty (schema fail)', () => {
    const obj = makeValidReviewObj({ reason: '' });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
  });

  it('returns null when matched_signals contains non-string (schema fail)', () => {
    const obj = makeValidReviewObj({ verdict: 'FAIL', matched_signals: ['信号', 123] });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseReviewerReview(raw);

    expect(result.review).toBeNull();
  });

  it('extracts only the first [YS_REVIEW] block when multiple exist', () => {
    const json1 = JSON.stringify(makeValidReviewObj({ genre: '言情' }));
    const json2 = JSON.stringify(makeValidReviewObj({ genre: '玄幻' }));
    const raw = `正文。[YS_REVIEW]\n${json1}\n[/YS_REVIEW]\n中间。[YS_REVIEW]\n${json2}\n[/YS_REVIEW]`;

    const result = parseReviewerReview(raw);
    expect(result.review!.genre).toBe('言情');
  });

  it('handles empty displayContent before marker', () => {
    const json = JSON.stringify(makeValidReviewObj());
    const raw = `[YS_REVIEW]\n${json}\n[/YS_REVIEW]`;
    const result = parseReviewerReview(raw);
    expect(result.displayContent).toBe('');
    expect(result.review).not.toBeNull();
  });

  it('handles needs_editor=false for FAIL', () => {
    const obj = makeValidReviewObj({
      verdict: 'FAIL',
      matched_signals: ['信号1'],
      needs_editor: false,
    });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseReviewerReview(raw);

    expect(result.review).not.toBeNull();
    expect(result.review!.needs_editor).toBe(false);
  });
});

// ============================================================
// getReviewerPendingMarkerPrefix
// ============================================================
describe('getReviewerPendingMarkerPrefix', () => {
  it('returns 0 when content does not end with any marker prefix', () => {
    expect(getReviewerPendingMarkerPrefix('普通文本')).toBe(0);
  });

  it('returns 0 when content already contains complete marker', () => {
    // 完整标记应被 indexOf 捕获，不返回前缀
    expect(getReviewerPendingMarkerPrefix('文本[YS_REVIEW]')).toBe(0);
  });

  it('returns matching prefix length when content ends with partial marker', () => {
    // [YS_ 是 4 个字符（[ Y S _）
    expect(getReviewerPendingMarkerPrefix('文本[YS_')).toBe(4);
  });

  it('returns matching prefix length for single bracket', () => {
    expect(getReviewerPendingMarkerPrefix('文本[')).toBe(1);
  });

  it('returns matching prefix length for [YS_REVI', () => {
    // [YS_REVI 是 8 个字符
    expect(getReviewerPendingMarkerPrefix('文本[YS_REVI')).toBe(8);
  });

  it('returns 0 for empty string', () => {
    expect(getReviewerPendingMarkerPrefix('')).toBe(0);
  });

  it('handles multi-byte content before prefix', () => {
    expect(getReviewerPendingMarkerPrefix('你好世界 [YS_R')).toBe(5);
  });
});

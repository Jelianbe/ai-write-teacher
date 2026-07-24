/**
 * teacher-parser.ts 测试
 * 覆盖：parseTeacherDecision / getTeacherPendingMarkerPrefix
 *
 * 参照 editor-parser.test.ts / reviewer-parser.test.ts 的设计模式
 */

import { parseTeacherDecision, getTeacherPendingMarkerPrefix } from './teacher-parser';

const makeValidTeacherObj = (overrides: Record<string, unknown> = {}) => ({
  teaching_decision: 'encourage',
  teaching_reason: 'Editor 观察 visibility 全 subtle，鼓励继续',
  natural_language: '这段描写里你把情绪藏在动作里，读者能自己体会，节奏也舒服，继续这样的写法。',
  ...overrides,
});

const makeValidTrainObj = (overrides: Record<string, unknown> = {}) => ({
  teaching_decision: 'train',
  teaching_reason: 'Diagnosis 命中 L2 症候，需要针对性训练',
  natural_language: '这段写法里情绪主要靠直接说出来，可以试试让动作和表情承担更多。',
  training_task: {
    target_syndrome_id: 'P003',
    target_dimension: null,
    task_type: 'rewrite',
    task_description: '请重写第三段，把情绪词替换为动作描写',
    difficulty: 'medium',
    evaluation_criteria: ['情绪由动作呈现', '不出现"愤怒"等直接情绪词'],
  },
  ...overrides,
});

const wrap = (display: string, teacherJson: string) =>
  `${display}\n[YS_TEACHER]\n${teacherJson}\n[/YS_TEACHER]`;

// ============================================================
// parseTeacherDecision
// ============================================================
describe('parseTeacherDecision', () => {
  it('returns displayContent = rawText when no marker present', () => {
    const raw = '这是一段普通的回复文本，没有任何教学决策标记。';
    const result = parseTeacherDecision(raw);
    expect(result.displayContent).toBe(raw);
    expect(result.teacher).toBeNull();
  });

  it('parses valid encourage decision with all required fields', () => {
    const json = JSON.stringify(makeValidTeacherObj());
    const raw = wrap('教学决策完成。', json);
    const result = parseTeacherDecision(raw);

    expect(result.displayContent).toBe('教学决策完成。');
    expect(result.teacher).not.toBeNull();
    expect(result.teacher!.teaching_decision).toBe('encourage');
    expect(result.teacher!.teaching_reason).toContain('鼓励继续');
    expect(result.teacher!.training_task).toBeUndefined();
  });

  it('parses valid train decision with training_task', () => {
    const json = JSON.stringify(makeValidTrainObj());
    const raw = wrap('正文。', json);
    const result = parseTeacherDecision(raw);

    expect(result.teacher).not.toBeNull();
    expect(result.teacher!.teaching_decision).toBe('train');
    expect(result.teacher!.training_task).toBeDefined();
    expect(result.teacher!.training_task!.task_type).toBe('rewrite');
    expect(result.teacher!.training_task!.difficulty).toBe('medium');
    expect(result.teacher!.training_task!.evaluation_criteria).toHaveLength(2);
  });

  it('parses decision wrapped in markdown code block with json lang', () => {
    const json = '```json\n' + JSON.stringify(makeValidTeacherObj()) + '\n```';
    const raw = wrap('正文。', json);
    const result = parseTeacherDecision(raw);

    expect(result.teacher).not.toBeNull();
    expect(result.teacher!.teaching_decision).toBe('encourage');
  });

  it('parses decision wrapped in plain markdown (no json lang)', () => {
    const json = '```\n' + JSON.stringify(makeValidTeacherObj()) + '\n```';
    const raw = wrap('正文。', json);
    const result = parseTeacherDecision(raw);

    expect(result.teacher).not.toBeNull();
  });

  it('returns null when start marker exists but end marker missing', () => {
    const json = JSON.stringify(makeValidTeacherObj());
    const raw = `正文。[YS_TEACHER]\n${json}`;
    const result = parseTeacherDecision(raw);

    // 有起始无结束 → displayContent 是起始前的内容
    expect(result.teacher).toBeNull();
    expect(result.displayContent).toBe('正文。');
  });

  it('returns null when JSON is invalid', () => {
    const raw = wrap('正文。', '{invalid json}');
    const result = parseTeacherDecision(raw);

    expect(result.teacher).toBeNull();
    expect(result.displayContent).toBe('正文。');
  });

  it('parses JSON with Chinese full-width quotes (LLM 偶发输出容错)', () => {
    // 模拟 DeepSeek 偶发输出中文引号（U+201C/U+201D）导致原生 JSON.parse 失败
    // 来源: P4-008 四层 smoke test 发现的隐患
    const chineseQuoteJson =
      '{\u201Cteaching_decision\u201D:\u201Cencourage\u201D,\u201Cteaching_reason\u201D:\u201C观察全 subtle\u201D,\u201Cnatural_language\u201D:\u201C这段写得不错，继续保持\u201D}';
    const raw = wrap('正文。', chineseQuoteJson);
    const result = parseTeacherDecision(raw);

    expect(result.teacher).not.toBeNull();
    expect(result.teacher!.teaching_decision).toBe('encourage');
    expect(result.teacher!.teaching_reason).toBe('观察全 subtle');
    expect(result.teacher!.natural_language).toBe('这段写得不错，继续保持');
  });

  it('returns null when teaching_decision is missing (schema fail)', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { teaching_decision: _d, ...rest } = makeValidTeacherObj();
    const raw = wrap('正文。', JSON.stringify(rest));
    const result = parseTeacherDecision(raw);

    expect(result.teacher).toBeNull();
  });

  it('returns null when teaching_decision is invalid (schema fail)', () => {
    const obj = makeValidTeacherObj({ teaching_decision: 'push' });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseTeacherDecision(raw);

    expect(result.teacher).toBeNull();
  });

  it('returns null when natural_language is empty (schema fail)', () => {
    const obj = makeValidTeacherObj({ natural_language: '' });
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseTeacherDecision(raw);

    expect(result.teacher).toBeNull();
  });

  it('returns null when training_task.task_type is invalid (schema fail)', () => {
    const obj = makeValidTrainObj();
    (obj.training_task as any).task_type = 'memorize';
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseTeacherDecision(raw);

    expect(result.teacher).toBeNull();
  });

  it('extracts only the first [YS_TEACHER] block when multiple exist', () => {
    const json1 = JSON.stringify(makeValidTeacherObj({ teaching_reason: '第一个决策' }));
    const json2 = JSON.stringify(makeValidTeacherObj({ teaching_reason: '第二个决策' }));
    const raw = `正文。[YS_TEACHER]\n${json1}\n[/YS_TEACHER]\n中间。[YS_TEACHER]\n${json2}\n[/YS_TEACHER]`;

    const result = parseTeacherDecision(raw);
    expect(result.teacher!.teaching_reason).toBe('第一个决策');
  });

  it('handles empty displayContent before marker', () => {
    const json = JSON.stringify(makeValidTeacherObj());
    const raw = `[YS_TEACHER]\n${json}\n[/YS_TEACHER]`;
    const result = parseTeacherDecision(raw);
    expect(result.displayContent).toBe('');
    expect(result.teacher).not.toBeNull();
  });

  it('handles empty string input', () => {
    const result = parseTeacherDecision('');
    expect(result.displayContent).toBe('');
    expect(result.teacher).toBeNull();
  });

  it('preserves multi-byte content before marker', () => {
    // 多字节中文内容 + 标记
    const json = JSON.stringify(makeValidTeacherObj());
    const raw = wrap('你好世界，这是一段多字节内容。', json);
    const result = parseTeacherDecision(raw);
    expect(result.displayContent).toBe('你好世界，这是一段多字节内容。');
    expect(result.teacher).not.toBeNull();
  });
});

// ============================================================
// getTeacherPendingMarkerPrefix
// ============================================================
describe('getTeacherPendingMarkerPrefix', () => {
  it('returns 0 when content does not end with any marker prefix', () => {
    expect(getTeacherPendingMarkerPrefix('普通文本')).toBe(0);
  });

  it('returns 0 when content already contains complete marker', () => {
    // 完整标记应被 indexOf 捕获，不返回前缀
    expect(getTeacherPendingMarkerPrefix('文本[YS_TEACHER]')).toBe(0);
  });

  it('returns matching prefix length when content ends with partial marker', () => {
    // [YS_ 是 4 个字符（[ Y S _）
    expect(getTeacherPendingMarkerPrefix('文本[YS_')).toBe(4);
  });

  it('returns matching prefix length for single bracket', () => {
    expect(getTeacherPendingMarkerPrefix('文本[')).toBe(1);
  });

  it('returns matching prefix length for [YS_TEACH', () => {
    // [YS_TEACH 是 9 个字符
    expect(getTeacherPendingMarkerPrefix('文本[YS_TEACH')).toBe(9);
  });

  it('returns 0 for empty string', () => {
    expect(getTeacherPendingMarkerPrefix('')).toBe(0);
  });

  it('handles multi-byte content before prefix', () => {
    expect(getTeacherPendingMarkerPrefix('你好世界 [YS_T')).toBe(5);
  });
});

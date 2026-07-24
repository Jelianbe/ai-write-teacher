/**
 * editor-parser.ts 测试
 * 覆盖：parseEditorObservation / getEditorPendingMarkerPrefix
 *
 * 参照 diagnosis-parser.test.ts 的设计模式
 */

import { parseEditorObservation, getEditorPendingMarkerPrefix } from './editor-parser';

const makeValidEditorObj = () => ({
  possible_intent: '表现都市情感的细腻波动',
  intent_confidence: 'moderate' as const,
  observations: [
    {
      dimension: 'character_agency',
      dimension_name: '角色主动性',
      phenomenon: '主角行为变化主要由外部事件推动，主动选择场景较少',
      evidence: ['林晓扶起醉酒的赵磊'],
      reader_impact: '读者可能较难形成对角色目标的持续期待',
      observation_visibility: 'moderate' as const,
      intent_alignment: 'unclear' as const,
    },
    {
      dimension: 'pacing_control',
      dimension_name: '节奏控制',
      phenomenon: '前半部分事件推进速度较慢，信息变化集中在后段',
      evidence: ['两人沉默地走完一条街'],
      reader_impact: '读者可能在前半段感到节奏略缓',
      observation_visibility: 'subtle' as const,
      intent_alignment: 'aligned' as const,
    },
    {
      dimension: 'theme_expression',
      dimension_name: '主题表达',
      phenomenon: '主题通过人物对话自然呈现，未直接点明',
      evidence: ['"我们都变了。"'],
      reader_impact: '读者在对话中自行体会主题',
      observation_visibility: 'subtle' as const,
      intent_alignment: 'aligned' as const,
    },
  ],
  overall_impression: '都市情感文本，整体氛围克制内敛',
  strengths: ['对话留白较多，给读者想象空间', '场景描写有画面感'],
});

const wrap = (display: string, editorJson: string) =>
  `${display}\n[YS_EDITOR]\n${editorJson}\n[/YS_EDITOR]`;

// ============================================================
// parseEditorObservation
// ============================================================
describe('parseEditorObservation', () => {
  it('returns displayContent = rawText when no marker present', () => {
    const raw = '这是一段普通的回复文本，没有任何编辑观察标记。';
    const result = parseEditorObservation(raw);
    expect(result.displayContent).toBe(raw);
    expect(result.observation).toBeNull();
  });

  it('parses valid editor observation with all required fields', () => {
    const json = JSON.stringify(makeValidEditorObj());
    const raw = wrap('这里是正文展示内容。', json);
    const result = parseEditorObservation(raw);

    expect(result.displayContent).toBe('这里是正文展示内容。');
    expect(result.observation).not.toBeNull();
    expect(result.observation!.possible_intent).toBe('表现都市情感的细腻波动');
    expect(result.observation!.observations).toHaveLength(3);
    expect(result.observation!.strengths).toHaveLength(2);
  });

  it('parses observation wrapped in markdown code block', () => {
    const json = '```json\n' + JSON.stringify(makeValidEditorObj()) + '\n```';
    const raw = wrap('正文。', json);
    const result = parseEditorObservation(raw);

    expect(result.observation).not.toBeNull();
    expect(result.observation!.observations).toHaveLength(3);
  });

  it('returns null when start marker exists but end marker missing', () => {
    const json = JSON.stringify(makeValidEditorObj());
    const raw = `正文。[YS_EDITOR]\n${json}`;
    const result = parseEditorObservation(raw);

    // 有起始无结束 → displayContent 是起始前的内容
    expect(result.observation).toBeNull();
  });

  it('returns null when JSON is invalid', () => {
    const raw = wrap('正文。', '{invalid json}');
    const result = parseEditorObservation(raw);

    expect(result.observation).toBeNull();
    expect(result.displayContent).toBe('正文。');
  });

  it('parses JSON with Chinese full-width quotes (LLM 偶发输出容错)', () => {
    // 模拟 DeepSeek 偶发输出中文引号（U+201C/U+201D）导致原生 JSON.parse 失败
    // 来源: P4-008 四层 smoke test 发现的隐患
    const chineseQuoteJson =
      '{\u201Cpossible_intent\u201D:\u201C表现都市情感\u201D,\u201Cintent_confidence\u201D:\u201Cmoderate\u201D,\u201Cobservations\u201D:[{\u201Cdimension\u201D:\u201Ccharacter_agency\u201D,\u201Cdimension_name\u201D:\u201C角色主动性\u201D,\u201Cphenomenon\u201D:\u201C主角行为被动\u201D,\u201Cevidence\u201D:[\u201C林晓扶起赵磊\u201D],\u201Creader_impact\u201D:\u201C代入感弱\u201D,\u201Cobservation_visibility\u201D:\u201Cmoderate\u201D,\u201Cintent_alignment\u201D:\u201Cunclear\u201D},{\u201Cdimension\u201D:\u201Cpacing_control\u201D,\u201Cdimension_name\u201D:\u201C节奏控制\u201D,\u201Cphenomenon\u201D:\u201C前半段偏慢\u201D,\u201Cevidence\u201D:[\u201C沉默走完一条街\u201D],\u201Creader_impact\u201D:\u201C节奏略缓\u201D,\u201Cobservation_visibility\u201D:\u201Csubtle\u201D,\u201Cintent_alignment\u201D:\u201Caligned\u201D},{\u201Cdimension\u201D:\u201Ctheme_expression\u201D,\u201Cdimension_name\u201D:\u201C主题表达\u201D,\u201Cphenomenon\u201D:\u201C主题通过对话呈现\u201D,\u201Cevidence\u201D:[\u201C我们都变了\u201D],\u201Creader_impact\u201D:\u201C读者自行体会\u201D,\u201Cobservation_visibility\u201D:\u201Csubtle\u201D,\u201Cintent_alignment\u201D:\u201Caligned\u201D}],\u201Coverall_impression\u201D:\u201C克制内敛\u201D,\u201Cstrengths\u201D:[\u201C对话留白多\u201D,\u201C场景有画面感\u201D]}';
    const raw = wrap('正文。', chineseQuoteJson);
    const result = parseEditorObservation(raw);

    expect(result.observation).not.toBeNull();
    expect(result.observation!.possible_intent).toBe('表现都市情感');
    expect(result.observation!.observations).toHaveLength(3);
    expect(result.observation!.strengths).toHaveLength(2);
  });

  it('returns null when observations has fewer than 3 items (schema fail)', () => {
    const obj = makeValidEditorObj();
    obj.observations = obj.observations.slice(0, 2);
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseEditorObservation(raw);

    expect(result.observation).toBeNull();
  });

  it('returns null when possible_intent is empty', () => {
    const obj = makeValidEditorObj();
    obj.possible_intent = '';
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseEditorObservation(raw);

    expect(result.observation).toBeNull();
  });

  it('returns null when strengths is empty', () => {
    const obj = makeValidEditorObj();
    obj.strengths = [];
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseEditorObservation(raw);

    expect(result.observation).toBeNull();
  });

  it('returns null when observation_visibility is invalid', () => {
    const obj = makeValidEditorObj();
    (obj.observations[0] as any).observation_visibility = 'L2';
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseEditorObservation(raw);

    expect(result.observation).toBeNull();
  });

  it('returns null when dimension is not in EDITOR_DIMENSIONS', () => {
    const obj = makeValidEditorObj();
    (obj.observations[0] as any).dimension = 'unknown_dimension';
    const raw = wrap('正文。', JSON.stringify(obj));
    const result = parseEditorObservation(raw);

    expect(result.observation).toBeNull();
  });

  it('extracts only the first [YS_EDITOR] block when multiple exist', () => {
    const json1 = JSON.stringify(makeValidEditorObj());
    const obj2 = makeValidEditorObj();
    obj2.possible_intent = '第二个意图';
    const json2 = JSON.stringify(obj2);
    const raw = `正文。[YS_EDITOR]\n${json1}\n[/YS_EDITOR]\n中间。[YS_EDITOR]\n${json2}\n[/YS_EDITOR]`;

    const result = parseEditorObservation(raw);
    expect(result.observation!.possible_intent).toBe('表现都市情感的细腻波动');
  });
});

// ============================================================
// getEditorPendingMarkerPrefix
// ============================================================
describe('getEditorPendingMarkerPrefix', () => {
  it('returns 0 when content does not end with any marker prefix', () => {
    expect(getEditorPendingMarkerPrefix('普通文本')).toBe(0);
  });

  it('returns 0 when content already contains complete marker', () => {
    // 完整标记应被 indexOf 捕获，不返回前缀
    expect(getEditorPendingMarkerPrefix('文本[YS_EDITOR]')).toBe(0);
  });

  it('returns matching prefix length when content ends with partial marker', () => {
    // [YS_ 是 4 个字符（[ Y S _）
    expect(getEditorPendingMarkerPrefix('文本[YS_')).toBe(4);
  });

  it('returns matching prefix length for single bracket', () => {
    expect(getEditorPendingMarkerPrefix('文本[')).toBe(1);
  });

  it('returns 0 for empty string', () => {
    expect(getEditorPendingMarkerPrefix('')).toBe(0);
  });
});

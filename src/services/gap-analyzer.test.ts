/**
 * gap-analyzer.ts 单元测试
 *
 * 测试目的：覆盖 P3-3 差距分析工具中所有纯函数的行为，包括：
 *   1. detectGapMode — 根据用户消息检测显式/推断模式
 *   2. validateGapOutput — GAP_DETECT JSON 格式校验 (mode / gaps / gap_id / name / severity /
 *      intent / inferred_intent / confidence / 绝对化表述 / question / reality / mismatch)
 *   3. resolvePriority — P (症候) 与 G (差距) 同根因冲突时的优先级仲裁
 *   4. checkOutputLimits — GAP / SYNDROME 输出数量限制 (各 ≤ 2)
 *   5. buildGapContext — 构建可注入 LLM system prompt 的上下文文本
 *   6. formatGapValidation — 将校验结果格式化为文本
 *
 * 所有函数均为纯函数，无需 mock 依赖。
 */

import {
  detectGapMode,
  validateGapOutput,
  resolvePriority,
  checkOutputLimits,
  buildGapContext,
  formatGapValidation,
  type GapDetectOutput,
  type GapValidationResult,
} from './gap-analyzer';
import type { Syndrome } from '../types/db';

// ============================================================
// 工厂函数
// ============================================================

const makeValidExplicitGap = () => ({
  gap_id: 'G001' as const,
  name: '程度偏离',
  severity: 'L2' as const,
  intent: '我想写一个紧张的追逐场景',
  reality: '当前段落节奏平缓',
  mismatch: '意图与呈现之间存在差距',
  question: '你希望这段追逐场景传达什么情绪？',
});

const makeValidInferredGap = () => ({
  gap_id: 'G003' as const,
  name: '意图落空',
  severity: 'L2' as const,
  inferred_intent: '可能是想让读者感到紧张',
  reality: '当前段落节奏平缓',
  mismatch: '意图与呈现之间存在差距',
  confidence: 'medium' as const,
  question: '你希望这段追逐场景传达什么情绪？',
});

const makeValidExplicitOutput = (): GapDetectOutput => ({
  mode: 'explicit',
  gaps: [makeValidExplicitGap()],
  summary: '识别到一处差距',
});

const makeValidInferredOutput = (): GapDetectOutput => ({
  mode: 'inferred',
  gaps: [makeValidInferredGap()],
  summary: '识别到一处差距',
});

// ============================================================
// detectGapMode
// ============================================================
describe('detectGapMode', () => {
  const explicitSignals = [
    '我想写', '我想要', '我的想法是', '我想表达', '我想表现',
    '我设计的是', '我打算', '我的意图是', '我想让读者', '我希望读者',
    '这个角色应该是', '我的设定是', '我本来的想法', '我心里想的',
    '我希望', '我想塑造', '想达到的效果', '想要的是',
  ];

  it('returns "explicit" for every EXPLICIT_INTENT_SIGNAL keyword', () => {
    for (const signal of explicitSignals) {
      expect(detectGapMode(`这里有些铺垫，${signal}，后续要展开。`)).toBe('explicit');
    }
  });

  it('returns "explicit" when message starts with a signal', () => {
    expect(detectGapMode('我想写一个英雄故事')).toBe('explicit');
    expect(detectGapMode('我想要更多冲突')).toBe('explicit');
    expect(detectGapMode('我的想法是让主角失败')).toBe('explicit');
  });

  it('returns "explicit" when signal appears in the middle of the message', () => {
    expect(detectGapMode('首先做一些铺垫，然后我想写一段对话。')).toBe('explicit');
  });

  it('returns "inferred" for plain narrative text without intent declaration', () => {
    expect(detectGapMode('这段文字看起来节奏有点慢。')).toBe('inferred');
    expect(detectGapMode('主角似乎缺乏动机。')).toBe('inferred');
    expect(detectGapMode('夜色渐浓，他独自走在街上。')).toBe('inferred');
  });

  it('returns "inferred" for empty string', () => {
    expect(detectGapMode('')).toBe('inferred');
  });

  it('returns "inferred" when message contains only nearby but not exact signal words', () => {
    // "想写" 不在信号列表中 (信号是 "我想写")
    expect(detectGapMode('他想写一段对话')).toBe('inferred');
    // "希望" 单独不在列表中 (信号是 "我希望")
    expect(detectGapMode('希望大家喜欢')).toBe('inferred');
  });
});

// ============================================================
// validateGapOutput
// ============================================================
describe('validateGapOutput', () => {
  // --- 有效输出 ---
  it('returns valid=true for a well-formed explicit output', () => {
    const result = validateGapOutput(makeValidExplicitOutput());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('returns valid=true for a well-formed inferred output', () => {
    const result = validateGapOutput(makeValidInferredOutput());
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  // --- mode 校验 ---
  it('returns error when mode is invalid', () => {
    const output = makeValidExplicitOutput();
    (output as any).mode = 'none';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('无效的 mode'))).toBe(true);
  });

  it('returns error when mode is an arbitrary string', () => {
    const output = makeValidExplicitOutput();
    (output as any).mode = 'auto';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('"auto"'))).toBe(true);
  });

  // --- gaps 字段缺失/非数组 ---
  it('returns error when gaps field is missing', () => {
    const output = makeValidExplicitOutput();
    delete (output as any).gaps;
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('gaps 字段缺失'))).toBe(true);
  });

  it('returns error when gaps is not an array', () => {
    const output = makeValidExplicitOutput();
    (output as any).gaps = 'not-an-array';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('gaps 字段缺失'))).toBe(true);
  });

  // --- gaps 数量限制 ---
  it('returns error when gaps array exceeds MAX_GAPS (2)', () => {
    const output = makeValidExplicitOutput();
    output.gaps = [makeValidExplicitGap(), makeValidExplicitGap(), makeValidExplicitGap()];
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('超过上限'))).toBe(true);
  });

  it('accepts exactly 2 gaps without "exceed" error', () => {
    const output = makeValidExplicitOutput();
    output.gaps = [makeValidExplicitGap(), makeValidExplicitGap()];
    const result = validateGapOutput(output);
    expect(result.errors.some(e => e.includes('超过上限'))).toBe(false);
  });

  // --- gaps 为空 ---
  it('returns warning when gaps is empty array', () => {
    const output = makeValidExplicitOutput();
    output.gaps = [];
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('gaps 数组为空'))).toBe(true);
  });

  // --- gap_id 校验 ---
  it('returns error when gap_id is invalid (not G001-G004)', () => {
    const output = makeValidExplicitOutput();
    (output.gaps[0] as any).gap_id = 'G005';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('gap_id') && e.includes('G001-G004'))).toBe(true);
  });

  it('returns error when gap_id is empty', () => {
    const output = makeValidExplicitOutput();
    (output.gaps[0] as any).gap_id = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('gap_id'))).toBe(true);
  });

  it('accepts all valid gap_ids G001-G004 with matching names', () => {
    const validIds = ['G001', 'G002', 'G003', 'G004'];
    const validNames = ['程度偏离', '特质偏离', '意图落空', '发力错位'];
    for (let i = 0; i < validIds.length; i++) {
      const output = makeValidExplicitOutput();
      (output.gaps[0] as any).gap_id = validIds[i];
      output.gaps[0].name = validNames[i];
      const result = validateGapOutput(output);
      expect(result.errors.some(e => e.includes('G001-G004'))).toBe(false);
    }
  });

  // --- name 与 gap_id 不匹配 ---
  it('returns warning when name does not match gap_id expected name', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].gap_id = 'G001';
    output.gaps[0].name = '意图落空'; // G001 应为 程度偏离
    const result = validateGapOutput(output);
    expect(result.warnings.some(w =>
      w.includes('不匹配') && w.includes('程度偏离'),
    )).toBe(true);
  });

  it('does not warn about name mismatch when name matches gap_id', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].gap_id = 'G001';
    output.gaps[0].name = '程度偏离';
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('不匹配'))).toBe(false);
  });

  // --- severity 校验 ---
  it('returns error when severity is invalid', () => {
    const output = makeValidExplicitOutput();
    (output.gaps[0] as any).severity = 'L4';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('severity') && e.includes('L1/L2/L3'))).toBe(true);
  });

  it('returns error when severity is empty', () => {
    const output = makeValidExplicitOutput();
    (output.gaps[0] as any).severity = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('severity'))).toBe(true);
  });

  // --- explicit 模式 intent ---
  it('returns error in explicit mode when intent is missing', () => {
    const output = makeValidExplicitOutput();
    delete output.gaps[0].intent;
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('显式模式下缺少 intent'))).toBe(true);
  });

  it('returns error in explicit mode when intent is empty string', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].intent = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('intent'))).toBe(true);
  });

  // --- inferred 模式 inferred_intent ---
  it('returns error in inferred mode when inferred_intent is missing', () => {
    const output = makeValidInferredOutput();
    delete output.gaps[0].inferred_intent;
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('推断模式下缺少 inferred_intent'))).toBe(true);
  });

  it('returns error in inferred mode when inferred_intent is empty string', () => {
    const output = makeValidInferredOutput();
    output.gaps[0].inferred_intent = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('inferred_intent'))).toBe(true);
  });

  // --- confidence 校验 (推断模式) ---
  it('returns warning when confidence=low in inferred mode', () => {
    const output = makeValidInferredOutput();
    output.gaps[0].confidence = 'low';
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('confidence=low'))).toBe(true);
  });

  it('returns error when confidence value is invalid in inferred mode', () => {
    const output = makeValidInferredOutput();
    (output.gaps[0] as any).confidence = 'super-high';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e =>
      e.includes('confidence') && e.includes('high/medium/low'),
    )).toBe(true);
  });

  it('does not validate confidence in explicit mode', () => {
    const output = makeValidExplicitOutput();
    (output.gaps[0] as any).confidence = 'invalid';
    const result = validateGapOutput(output);
    expect(result.errors.some(e => e.includes('confidence'))).toBe(false);
  });

  // --- inferred_intent 绝对化表述 ---
  it('returns error when inferred_intent contains "你一定是"', () => {
    const output = makeValidInferredOutput();
    output.gaps[0].inferred_intent = '你一定是想让读者感到紧张';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('绝对化表述'))).toBe(true);
  });

  it('returns error when inferred_intent contains "你肯定是"', () => {
    const output = makeValidInferredOutput();
    output.gaps[0].inferred_intent = '你肯定是想表达悲伤';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('绝对化表述'))).toBe(true);
  });

  it('returns error when inferred_intent contains "绝对"', () => {
    const output = makeValidInferredOutput();
    output.gaps[0].inferred_intent = '绝对想让读者紧张';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('绝对化表述'))).toBe(true);
  });

  it('accepts inferred_intent with tentative wording (可能是)', () => {
    const output = makeValidInferredOutput();
    output.gaps[0].inferred_intent = '可能是想让读者感到紧张';
    const result = validateGapOutput(output);
    expect(result.errors.some(e => e.includes('绝对化表述'))).toBe(false);
  });

  it('does not check absolute phrasing in explicit mode', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].intent = '你一定是想让读者紧张';
    const result = validateGapOutput(output);
    expect(result.errors.some(e => e.includes('绝对化表述'))).toBe(false);
  });

  // --- question 缺失 ---
  it('returns error when question is missing', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].question = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('question 缺失'))).toBe(true);
  });

  it('returns error when question is empty string', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].question = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('question 缺失'))).toBe(true);
  });

  // --- question 封闭式 ---
  it('returns warning when question contains "是不是"', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].question = '你是不是想让这段更紧张？';
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('封闭式问题'))).toBe(true);
  });

  it('returns warning when question contains "对不对"', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].question = '这段描写对不对？';
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('封闭式问题'))).toBe(true);
  });

  it('does not warn for open-ended questions', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].question = '你希望这段传达什么情绪？';
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('封闭式问题'))).toBe(false);
  });

  // --- reality / mismatch 缺失 ---
  it('returns error when reality is missing', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].reality = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('reality 缺失'))).toBe(true);
  });

  it('returns error when reality is empty string', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].reality = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('reality 缺失'))).toBe(true);
  });

  it('returns error when mismatch is missing', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].mismatch = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('mismatch 缺失'))).toBe(true);
  });

  it('returns error when mismatch is empty string', () => {
    const output = makeValidExplicitOutput();
    output.gaps[0].mismatch = '';
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('mismatch 缺失'))).toBe(true);
  });

  // --- summary ---
  it('returns warning when summary is empty', () => {
    const output = makeValidExplicitOutput();
    output.summary = '';
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('summary 为空'))).toBe(true);
  });

  it('returns warning when summary is missing', () => {
    const output = makeValidExplicitOutput();
    delete (output as any).summary;
    const result = validateGapOutput(output);
    expect(result.warnings.some(w => w.includes('summary 为空'))).toBe(true);
  });

  // --- 多 gap 错误前缀 ---
  it('uses correct gaps[i] prefix in error messages', () => {
    const output = makeValidExplicitOutput();
    output.gaps = [
      makeValidExplicitGap(),
      { ...makeValidExplicitGap(), gap_id: 'INVALID' as any },
    ];
    const result = validateGapOutput(output);
    expect(result.errors.some(e => e.startsWith('gaps[1].gap_id'))).toBe(true);
  });

  // --- 综合多错误 ---
  it('aggregates multiple errors and warnings simultaneously', () => {
    const output: GapDetectOutput = {
      mode: 'invalid' as any,
      gaps: [{
        gap_id: 'G999' as any,
        name: '错误名称',
        severity: 'L9' as any,
        reality: '',
        mismatch: '',
        question: '是不是这样？',
      }],
      summary: '',
    };
    const result = validateGapOutput(output);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});

// ============================================================
// resolvePriority
// ============================================================
describe('resolvePriority', () => {
  // --- 无冲突 ---
  it('returns keep="both" when no overlapping syndromes', () => {
    const result = resolvePriority(['G001'], ['P001']);
    expect(result.conflict).toBe(false);
    expect(result.keep).toBe('both');
    expect(result.reason).toContain('不同根因');
  });

  it('returns keep="both" when gapIds is empty', () => {
    const result = resolvePriority([], ['P009']);
    expect(result.conflict).toBe(false);
    expect(result.keep).toBe('both');
  });

  it('returns keep="both" when syndromeIds is empty', () => {
    const result = resolvePriority(['G001'], []);
    expect(result.conflict).toBe(false);
    expect(result.keep).toBe('both');
  });

  it('returns keep="both" when both inputs are empty', () => {
    const result = resolvePriority([], []);
    expect(result.conflict).toBe(false);
    expect(result.keep).toBe('both');
  });

  it('returns keep="both" for unrelated syndromes', () => {
    const result = resolvePriority(['G001'], ['P001', 'P002', 'P003']);
    expect(result.conflict).toBe(false);
    expect(result.keep).toBe('both');
  });

  // --- 测试所有 GAP_TO_SYNDROMES 映射 ---
  it('detects conflict: G001 ↔ P009', () => {
    const result = resolvePriority(['G001'], ['P009']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
    expect(result.reason).toContain('G001↔P009');
  });

  it('detects conflict: G001 ↔ P006', () => {
    const result = resolvePriority(['G001'], ['P006']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G001 ↔ P016', () => {
    const result = resolvePriority(['G001'], ['P016']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G002 ↔ P009', () => {
    const result = resolvePriority(['G002'], ['P009']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G002 ↔ P018', () => {
    const result = resolvePriority(['G002'], ['P018']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G003 ↔ P012', () => {
    const result = resolvePriority(['G003'], ['P012']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G003 ↔ P006', () => {
    const result = resolvePriority(['G003'], ['P006']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G003 ↔ P015', () => {
    const result = resolvePriority(['G003'], ['P015']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G004 ↔ P006', () => {
    const result = resolvePriority(['G004'], ['P006']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G004 ↔ P008', () => {
    const result = resolvePriority(['G004'], ['P008']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  it('detects conflict: G004 ↔ P017', () => {
    const result = resolvePriority(['G004'], ['P017']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
  });

  // --- 多重冲突 ---
  it('lists all overlapping syndrome pairs in reason when multiple conflicts', () => {
    const result = resolvePriority(['G001', 'G002'], ['P009', 'P018']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
    expect(result.reason).toContain('G001↔P009');
    expect(result.reason).toContain('G002↔P009,P018');
  });

  it('detects conflict when syndrome list mixes matching and non-matching ids', () => {
    const result = resolvePriority(['G001'], ['P001', 'P009', 'P002']);
    expect(result.conflict).toBe(true);
    expect(result.keep).toBe('P');
    expect(result.reason).toContain('G001↔P009');
  });

  it('reason mentions "P 优先" when conflict exists', () => {
    const result = resolvePriority(['G001'], ['P009']);
    expect(result.reason).toContain('P 优先');
  });
});

// ============================================================
// checkOutputLimits
// ============================================================
describe('checkOutputLimits', () => {
  it('returns exceeded=false for (0, 0)', () => {
    const result = checkOutputLimits(0, 0);
    expect(result.exceeded).toBe(false);
    expect(result.gapsToRemove).toBe(0);
    expect(result.syndromesToRemove).toBe(0);
  });

  it('returns exceeded=false at the boundary (2, 2)', () => {
    const result = checkOutputLimits(2, 2);
    expect(result.exceeded).toBe(false);
    expect(result.gapsToRemove).toBe(0);
    expect(result.syndromesToRemove).toBe(0);
  });

  it('returns exceeded=false for under-limit counts (1, 1)', () => {
    const result = checkOutputLimits(1, 1);
    expect(result.exceeded).toBe(false);
    expect(result.gapsToRemove).toBe(0);
    expect(result.syndromesToRemove).toBe(0);
  });

  it('returns exceeded=true when only gapCount exceeds 2', () => {
    const result = checkOutputLimits(3, 0);
    expect(result.exceeded).toBe(true);
    expect(result.gapsToRemove).toBe(1);
    expect(result.syndromesToRemove).toBe(0);
  });

  it('returns exceeded=true when only syndromeCount exceeds 2', () => {
    const result = checkOutputLimits(0, 3);
    expect(result.exceeded).toBe(true);
    expect(result.gapsToRemove).toBe(0);
    expect(result.syndromesToRemove).toBe(1);
  });

  it('returns exceeded=true when both counts exceed limits', () => {
    const result = checkOutputLimits(5, 4);
    expect(result.exceeded).toBe(true);
    expect(result.gapsToRemove).toBe(3);
    expect(result.syndromesToRemove).toBe(2);
  });

  it('handles large excess counts correctly', () => {
    const result = checkOutputLimits(10, 10);
    expect(result.exceeded).toBe(true);
    expect(result.gapsToRemove).toBe(8);
    expect(result.syndromesToRemove).toBe(8);
  });
});

// ============================================================
// buildGapContext
// ============================================================
describe('buildGapContext', () => {
  const makeSyndrome = (id: string): Syndrome => ({
    syndrome_id: id,
    name: '测试症候',
    severity: 'L2',
    evidence: [],
    explanation: '',
  });

  it('returns inferred-mode context when user message has no explicit signal', () => {
    const text = buildGapContext('这段文字看起来节奏有点慢。', []);
    expect(text).toContain('[GAP分析] 模式: inferred');
    expect(text).toContain('推断模式');
    expect(text).toContain('inferred_intent');
  });

  it('returns explicit-mode context when user message contains explicit signal', () => {
    const text = buildGapContext('我想写一个紧张的追逐场景', []);
    expect(text).toContain('[GAP分析] 模式: explicit');
    expect(text).toContain('显式模式');
    expect(text).toContain('GAP_DETECT');
  });

  it('always includes output limits (GAP/SYNDROME ≤ 2)', () => {
    const text = buildGapContext('hello', []);
    expect(text).toContain('GAP 最多 2 个');
    expect(text).toContain('SYNDROME 最多 2 个');
  });

  it('always includes confidence=low rule', () => {
    const text = buildGapContext('hello', []);
    expect(text).toContain('confidence=low');
  });

  it('does not include syndrome info when currentSyndromes is empty', () => {
    const text = buildGapContext('hello', []);
    expect(text).not.toContain('当前症候');
    expect(text).not.toContain('优先级: P ≥ G');
    expect(text).not.toContain('映射提醒');
  });

  it('includes syndrome info when currentSyndromes is non-empty', () => {
    const text = buildGapContext('hello', [makeSyndrome('P009')]);
    expect(text).toContain('当前症候: [P009]');
    expect(text).toContain('优先级: P ≥ G');
    expect(text).toContain('映射提醒');
  });

  it('formats multiple syndrome ids with comma separator', () => {
    const text = buildGapContext('hello', [
      makeSyndrome('P009'),
      makeSyndrome('P001'),
    ]);
    expect(text).toContain('当前症候: [P009, P001]');
  });

  it('embeds GAP_TO_SYNDROMES mapping as JSON when syndromes present', () => {
    const text = buildGapContext('hello', [makeSyndrome('P009')]);
    expect(text).toContain('G001');
    expect(text).toContain('P006');
    expect(text).toContain('P016');
    expect(text).toContain('P018');
  });
});

// ============================================================
// formatGapValidation
// ============================================================
describe('formatGapValidation', () => {
  it('returns "✓ 通过" when validation is valid with no errors or warnings', () => {
    const validation: GapValidationResult = {
      valid: true,
      errors: [],
      warnings: [],
    };
    const text = formatGapValidation(validation);
    expect(text).toContain('[GAP校验] ✓ 通过');
    expect(text).not.toContain('错误');
    expect(text).not.toContain('警告');
  });

  it('formats errors with ❌ marker and count', () => {
    const validation: GapValidationResult = {
      valid: false,
      errors: ['gap_id 无效', 'severity 无效'],
      warnings: [],
    };
    const text = formatGapValidation(validation);
    expect(text).toContain('[GAP校验] 错误: 2 处');
    expect(text).toContain('❌ gap_id 无效');
    expect(text).toContain('❌ severity 无效');
  });

  it('formats warnings with ⚠️ marker and count', () => {
    const validation: GapValidationResult = {
      valid: true,
      errors: [],
      warnings: ['question 疑似封闭式问题', 'summary 为空'],
    };
    const text = formatGapValidation(validation);
    expect(text).toContain('[GAP校验] 警告: 2 处');
    expect(text).toContain('⚠️ question 疑似封闭式问题');
    expect(text).toContain('⚠️ summary 为空');
  });

  it('formats both errors and warnings together', () => {
    const validation: GapValidationResult = {
      valid: false,
      errors: ['gap_id 无效'],
      warnings: ['summary 为空'],
    };
    const text = formatGapValidation(validation);
    expect(text).toContain('错误: 1 处');
    expect(text).toContain('警告: 1 处');
    expect(text).toContain('❌');
    expect(text).toContain('⚠️');
  });

  it('does not show "✓ 通过" when there are errors', () => {
    const validation: GapValidationResult = {
      valid: false,
      errors: ['some error'],
      warnings: [],
    };
    const text = formatGapValidation(validation);
    expect(text).not.toContain('✓ 通过');
  });

  it('does not show "✓ 通过" when there are warnings even if valid', () => {
    const validation: GapValidationResult = {
      valid: true,
      errors: [],
      warnings: ['some warning'],
    };
    const text = formatGapValidation(validation);
    expect(text).not.toContain('✓ 通过');
  });

  it('returns non-empty string for any combination of errors/warnings', () => {
    const empty: GapValidationResult = { valid: true, errors: [], warnings: [] };
    expect(formatGapValidation(empty).length).toBeGreaterThan(0);
  });
});

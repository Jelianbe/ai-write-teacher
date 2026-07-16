import {
  getRhythmConfig,
  validateResponseRhythm,
  formatViolationsLog,
} from '../attitude-rhythm-validator';

// --------------- getRhythmConfig ---------------

describe('getRhythmConfig', () => {
  test('doubao: slow pace, high guidance, 3 questions', () => {
    const config = getRhythmConfig('doubao');
    expect(config.teachingPace).toBe('slow');
    expect(config.guidanceIntensity).toBe(0.85);
    expect(config.maxQuestionsPerRound).toBe(3);
    expect(config.discoveryGuideLevel).toBe('high');
  });

  test('yuesheng: medium pace, 2 questions', () => {
    const config = getRhythmConfig('yuesheng');
    expect(config.teachingPace).toBe('medium');
    expect(config.maxQuestionsPerRound).toBe(2);
    expect(config.readingPrerequisite).toBe('recommend');
  });

  test('sensei: fast pace, low guidance, 1 question', () => {
    const config = getRhythmConfig('sensei');
    expect(config.teachingPace).toBe('fast');
    expect(config.guidanceIntensity).toBe(0.25);
    expect(config.maxQuestionsPerRound).toBe(1);
    expect(config.discoveryGuideLevel).toBe('low');
  });
});

// --------------- validateResponseRhythm ---------------

describe('validateResponseRhythm', () => {
  test('无问句时通过所有态度', () => {
    ['doubao', 'yuesheng', 'sensei'].forEach((attitude) => {
      const result = validateResponseRhythm('今天天气不错。', attitude as any);
      expect(result.valid).toBe(true);
      expect(result.violations).toHaveLength(0);
    });
  });

  test('doubao: 3 个问句不违规', () => {
    const result = validateResponseRhythm('问题一？问题二？问题三？', 'doubao');
    expect(result.valid).toBe(true);
  });

  test('doubao: 4 个问句违规', () => {
    const result = validateResponseRhythm('一？二？三？四？', 'doubao');
    expect(result.valid).toBe(false);
    expect(result.violations[0].rule).toBe('maxQuestionsPerRound');
    expect(result.violations[0].severity).toBe('warning');
  });

  test('yuesheng: 2 个问句不违规', () => {
    const result = validateResponseRhythm('问一？问二？', 'yuesheng');
    expect(result.valid).toBe(true);
  });

  test('yuesheng: 3 个问句违规', () => {
    const result = validateResponseRhythm('一？二？三？', 'yuesheng');
    expect(result.valid).toBe(false);
  });

  test('sensei: 1 个问句不违规', () => {
    const result = validateResponseRhythm('一个问题？', 'sensei');
    expect(result.valid).toBe(true);
  });

  test('sensei: 多个问句 → error 严重度', () => {
    const result = validateResponseRhythm('一？二？', 'sensei');
    expect(result.valid).toBe(false);
    expect(result.violations[0].severity).toBe('error');
  });

  test('sensei: 追问触发 discoveryGuideLevel 规则', () => {
    const result = validateResponseRhythm('一？二？', 'sensei');
    // 两个违规：maxQuestionsPerRound + discoveryGuideLevel
    expect(result.violations.length).toBeGreaterThanOrEqual(2);
    const discoveryViolation = result.violations.find((v) => v.rule === 'discoveryGuideLevel');
    expect(discoveryViolation).toBeDefined();
    expect(discoveryViolation!.severity).toBe('warning');
  });

  test('英文问号同样计入', () => {
    const result = validateResponseRhythm('Q1? Q2? Q3? Q4?', 'doubao');
    expect(result.valid).toBe(false);
    expect(result.violations[0].actual).toContain('4');
  });

  test('中英文问号混合计数', () => {
    const result = validateResponseRhythm('问一？问二？Q3? 问四？问五？', 'doubao');
    expect(result.violations[0].actual).toContain('5');
  });
});

// --------------- formatViolationsLog ---------------

describe('formatViolationsLog', () => {
  test('空违规返回空字符串', () => {
    expect(formatViolationsLog([], 'doubao')).toBe('');
  });

  test('单条违规格式化', () => {
    const result = validateResponseRhythm('一？二？', 'sensei');
    const log = formatViolationsLog(result.violations, 'sensei');
    expect(log).toContain('RhythmValidation');
    expect(log).toContain('sensei');
    expect(log).toContain('maxQuestionsPerRound');
  });
});

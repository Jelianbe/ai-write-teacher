/**
 * skill-dispatcher.ts 测试
 * 覆盖：buildSystemPrompt / shouldLoadSkill / POSITION_GUIDANCE 注入
 */

import { buildSystemPrompt } from './skill-dispatcher';

// 路径映射让 jest 能解析 @/assets/skills
jest.mock('@/assets/skills', () => ({
  SKILL_REGISTRY: {
    'core-iron-triangle': {
      meta: {
        id: 'core-iron-triangle',
        group: 'core',
        estimatedTokens: 200,
        loadWhen: { phases: [], attitudes: [] },
      },
      content: '[CORE] 铁三角：冲突、人物、主题',
    },
    'core-product-identity': {
      meta: {
        id: 'core-product-identity',
        group: 'core',
        estimatedTokens: 150,
        loadWhen: { phases: [], attitudes: [] },
      },
      content: '[CORE] 产品定位：悦声写作教练',
    },
    'attitude-doubao': {
      meta: {
        id: 'attitude-doubao',
        group: 'attitude',
        estimatedTokens: 100,
        loadWhen: {
          phases: [],
          attitudes: ['doubao'],
        },
      },
      content: '[ATTITUDE] 豆包模式：鼓励为主',
    },
    'attitude-sensei': {
      meta: {
        id: 'attitude-sensei',
        group: 'attitude',
        estimatedTokens: 100,
        loadWhen: {
          phases: [],
          attitudes: ['sensei'],
        },
      },
      content: '[ATTITUDE] 先生模式：严格要求',
    },
    'training-templates': {
      meta: {
        id: 'training-templates',
        group: 'phase',
        estimatedTokens: 300,
        loadWhen: {
          phases: ['P3_TRAINING'],
          attitudes: ['yuesheng', 'sensei'],
        },
      },
      content: '[TRAINING] 训练模板',
    },
    'phase-mapper': {
      meta: {
        id: 'phase-mapper',
        group: 'phase',
        estimatedTokens: 200,
        loadWhen: {
          phases: ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP'],
          attitudes: ['doubao', 'yuesheng'],
        },
      },
      content: '[PHASE] 阶段映射器',
    },
  },
}));

describe('buildSystemPrompt', () => {
  // ── 核心 skill 始终加载 ──
  it('core skills are always loaded regardless of phase and attitude', () => {
    const prompt = buildSystemPrompt('P0_ENGAGE', 'doubao');
    expect(prompt).toContain('[CORE] 铁三角');
    expect(prompt).toContain('[CORE] 产品定位');
  });

  it('core skills are loaded even in P4_REVIEW with sensei', () => {
    const prompt = buildSystemPrompt('P4_REVIEW', 'sensei');
    expect(prompt).toContain('[CORE] 铁三角');
    expect(prompt).toContain('[CORE] 产品定位');
  });

  // ── attitude group ──
  it('loads doubao attitude skill only when attitude is doubao', () => {
    const withDoubao = buildSystemPrompt('P0_ENGAGE', 'doubao');
    const withSensei = buildSystemPrompt('P0_ENGAGE', 'sensei');

    expect(withDoubao).toContain('[ATTITUDE] 豆包模式');
    expect(withDoubao).not.toContain('[ATTITUDE] 先生模式');

    expect(withSensei).toContain('[ATTITUDE] 先生模式');
    expect(withSensei).not.toContain('[ATTITUDE] 豆包模式');
  });

  it('loads yuesheng attitude skill when attitude is yuesheng (no dedicated attitude skill defined → only core + phase match)', () => {
    // yuesheng 的 attitude group 没有定义 → 不会加载任何 attitude 独有的 skill
    const prompt = buildSystemPrompt('P0_ENGAGE', 'yuesheng');
    expect(prompt).not.toContain('[ATTITUDE] 豆包模式');
    expect(prompt).not.toContain('[ATTITUDE] 先生模式');
    expect(prompt).toContain('[CORE]');
  });

  // ── phase+attitude group ──
  it('loads phase-mapper for P0_ENGAGE + doubao (both match)', () => {
    const prompt = buildSystemPrompt('P0_ENGAGE', 'doubao');
    expect(prompt).toContain('[PHASE] 阶段映射器');
  });

  it('does not load phase-mapper for P3_TRAINING + doubao (phase mismatch)', () => {
    const prompt = buildSystemPrompt('P3_TRAINING', 'doubao');
    expect(prompt).not.toContain('[PHASE] 阶段映射器');
  });

  it('does not load training-templates for P3_TRAINING + doubao (attitude mismatch)', () => {
    const prompt = buildSystemPrompt('P3_TRAINING', 'doubao');
    expect(prompt).not.toContain('[TRAINING] 训练模板');
  });

  it('loads training-templates for P3_TRAINING + yuesheng (both match)', () => {
    const prompt = buildSystemPrompt('P3_TRAINING', 'yuesheng');
    expect(prompt).toContain('[TRAINING] 训练模板');
  });

  it('loads training-templates for P3_TRAINING + sensei (both match)', () => {
    const prompt = buildSystemPrompt('P3_TRAINING', 'sensei');
    expect(prompt).toContain('[TRAINING] 训练模板');
  });

  it('does not load training-templates for P2_PRACTICE_LOOP + yuesheng (phase mismatch)', () => {
    const prompt = buildSystemPrompt('P2_PRACTICE_LOOP', 'yuesheng');
    expect(prompt).not.toContain('[TRAINING] 训练模板');
  });

  // ── POSITION_GUIDANCE 追加 ──
  it('always appends POSITION_GUIDANCE at the end', () => {
    const prompt = buildSystemPrompt('P0_ENGAGE', 'doubao');
    expect(prompt).toContain('内容位置判断（必读）');
    expect(prompt).toContain('萧炎盘腿坐在床上');
    // 保证位置引导在末尾
    expect(prompt.endsWith('内容位置判断（必读）\n\n在对用户提供的写作内容进行诊断前，请先判断其位置（开头/中段/结尾），然后选择适用的诊断维度。\n\n**位置判断标准**：\n- 【开头】内容包含"主角首次出场、场景建立、冲突引入"等特征\n- 【中段】内容包含"冲突发展、情节推进、对话推进"等特征\n- 【结尾】内容包含"高潮、收束、悬念释放/埋设"等特征\n- 【全局】内容过短（< 1000 字）难以判断，或用户明确要求全篇检测\n\n**Few-shot 示例**：\n\n示例 1（开头）：\n> 萧炎盘腿坐在床上，双手结出修炼的印结，呼吸间，一缕淡白色气流从空气中抽离而出\n→ 【位置判断】开头（主角首次出场，进入修炼状态）\n\n示例 2（中段）：\n> "纳兰小姐，请问你此次前来，究竟有何贵干？"萧炎的声音平静，但眼中闪过一丝复杂\n→ 【位置判断】中段（对话推进情节，冲突正在发展）\n\n示例 3（结尾）：\n> 望着那道远去的背影，萧炎紧握的拳头缓缓松开，嘴角勾起一抹苦涩的弧度\n→ 【位置判断】结尾（情绪收束，悬念埋设）\n\n**关键要求**：\n1. 在诊断输出中首先明确写出【位置判断：XXX】\n2. 仅对 position_sensitivity 匹配当前位置的症候进行诊断\n3. 全局敏感（position_sensitivity: global）的症候在所有位置都适用\n4. 不要对不适用于当前位置的症候进行诊断（如不要在中段诊断"开篇钩子"）')).toBe(true);
  });

  // ── 分隔符 ──
  it('uses SKILL_SEPARATOR between skill chunks', () => {
    const prompt = buildSystemPrompt('P0_ENGAGE', 'doubao');
    // core(2) + phase-mapper + attitude-doubao + position_guidance = 5 items, 4 separators
    const separatorCount = (prompt.match(/\n\n---\n\n/g) || []).length;
    // core-iron-triangle, core-product-identity, attitude-doubao, phase-mapper → 4 skills + position guidance
    // 4 skills → 3 separators between them, then separator before position guidance
    expect(separatorCount).toBe(4);
  });

  // ── 边界 ──
  it('returns only position guidance when no non-core skill matches', () => {
    // P4_REVIEW + doubao: core always loaded, no phase/attitude skills match for this combination
    const prompt = buildSystemPrompt('P4_REVIEW', 'yuesheng');
    // core 2 items + position_guidance = 3 items, 2 separators
    expect(prompt).toContain('[CORE]');
    expect(prompt).toContain('内容位置判断');
  });

  // ── 多个 phase 和 attitude 验证 ──
  it('loads correct set for P2_PRACTICE_LOOP + yuesheng', () => {
    const prompt = buildSystemPrompt('P2_PRACTICE_LOOP', 'yuesheng');
    expect(prompt).toContain('[CORE] 铁三角');
    expect(prompt).toContain('[CORE] 产品定位');
    expect(prompt).toContain('[PHASE] 阶段映射器'); // P0/P1/P2 + doubao/yuesheng
    expect(prompt).not.toContain('[TRAINING] 训练模板'); // P3 only
    expect(prompt).not.toContain('[ATTITUDE] 豆包模式');
    expect(prompt).not.toContain('[ATTITUDE] 先生模式');
  });
});

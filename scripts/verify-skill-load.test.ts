import { buildSystemPrompt } from '../src/services/skill-dispatcher';
import type { TeachingPhase, AttitudeLevel } from '../src/types/db';

const PHASES: TeachingPhase[] = ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'];
const ATTITUDES: AttitudeLevel[] = ['doubao', 'yuesheng', 'sensei'];

describe('Skill 装载验证', () => {
  test('P0_ENGAGE 仅加载 core + attitude', () => {
    for (const attitude of ATTITUDES) {
      const prompt = buildSystemPrompt('P0_ENGAGE', attitude);
      expect(prompt).toMatch(/# SKILL: 铁三角/i);
      expect(prompt).toMatch(/# SKILL: 产品身份/i);
      expect(prompt).toMatch(/# SKILL: 教学策略/i);
      expect(prompt).toMatch(/# SKILL: 场景规则/i);
      expect(prompt).toMatch(/# SKILL: 输出验证/i);
      expect(prompt).not.toMatch(/# SKILL: 症候诊断/i);
      expect(prompt).not.toMatch(/# SKILL: 教学动作库/i);
    }
  });

  test('P1_WORLD 加载 core + attitude + syndrome-diagnosis', () => {
    for (const attitude of ATTITUDES) {
      const prompt = buildSystemPrompt('P1_WORLD', attitude);
      expect(prompt).toMatch(/# SKILL: 症候诊断/i);
      expect(prompt).not.toMatch(/# SKILL: 认知反馈/i);
      expect(prompt).not.toMatch(/# SKILL: 教学动作库/i);
    }
  });

  test('P2_PRACTICE_LOOP 加载全部除 advanced-phases', () => {
    for (const attitude of ATTITUDES) {
      const prompt = buildSystemPrompt('P2_PRACTICE_LOOP', attitude);
      expect(prompt).toMatch(/# SKILL: 症候诊断/i);
      expect(prompt).toMatch(/# SKILL: 认知反馈/i);
      expect(prompt).toMatch(/# SKILL: 参考抽屉/i);
      expect(prompt).toMatch(/# SKILL: 教学动作库/i);
      expect(prompt).not.toMatch(/# SKILL: 进阶阶段指引/i);
    }
  });

  test('P3_TRAINING/P4_REVIEW 加载全部 skill', () => {
    for (const phase of ['P3_TRAINING', 'P4_REVIEW'] as TeachingPhase[]) {
      for (const attitude of ATTITUDES) {
        const prompt = buildSystemPrompt(phase, attitude);
        expect(prompt).toMatch(/# SKILL: 进阶阶段指引/i);
      }
    }
  });

  test('每个阶段只加载对应态度的 attitude skill', () => {
    const promptDoubao = buildSystemPrompt('P0_ENGAGE', 'doubao');
    const promptYuesheng = buildSystemPrompt('P0_ENGAGE', 'yuesheng');
    const promptSensei = buildSystemPrompt('P0_ENGAGE', 'sensei');

    expect(promptDoubao).toMatch(/# 态度：豆包/i);
    expect(promptDoubao).not.toMatch(/# 态度：月笙/i);
    expect(promptDoubao).not.toMatch(/# 态度：sensei/i);

    expect(promptYuesheng).toMatch(/# 态度：月笙/i);
    expect(promptYuesheng).not.toMatch(/# 态度：豆包/i);
    expect(promptYuesheng).not.toMatch(/# 态度：sensei/i);

    expect(promptSensei).toMatch(/# 态度：sensei/i);
    expect(promptSensei).not.toMatch(/# 态度：豆包/i);
    expect(promptSensei).not.toMatch(/# 态度：月笙/i);
  });
});

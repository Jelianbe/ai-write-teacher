/**
 * V2 试点开关单元测试
 *
 * 验证：
 *   1. USE_TRAINING_V2_PILOT 开关存在且为 boolean
 *   2. getL2SkillIds() 在开关关闭时返回 v1 skill ID 列表
 *   3. getL2SkillIds() 在开关打开时将 v1 训练相关 skill 替换为 v2 版本
 *   4. 替换仅作用于训练相关 skill，其他 skill 不受影响
 *   5. 非训练模式（beginner/outline 等）不受 V2 开关影响
 *
 * 注意：本测试直接使用真实的 skill-layers.ts 模块（不 mock），
 *      以验证开关切换的实际行为。
 */

import {
  L2_SKILL_MAP,
  getL2SkillIds,
  USE_TRAINING_V2_PILOT,
} from '@/assets/skills/skill-layers';
import { SKILL_REGISTRY } from '@/assets/skills';

describe('V2 试点开关', () => {
  it('USE_TRAINING_V2_PILOT 应为 boolean', () => {
    expect(typeof USE_TRAINING_V2_PILOT).toBe('boolean');
  });

  it('getL2SkillIds 是函数', () => {
    expect(typeof getL2SkillIds).toBe('function');
  });

  it('L2_SKILL_MAP.training 包含所有 v1 训练 skill（用于后续替换验证）', () => {
    const trainingIds = L2_SKILL_MAP.training;
    // 确认 v1 训练相关 skill 存在
    expect(trainingIds).toContain('training-loop');
    expect(trainingIds).toContain('training-templates');
    expect(trainingIds).toContain('training-evaluation');
    expect(trainingIds).toContain('text-surgery');
  });

  it('L2_SKILL_MAP.diagnosis 包含 coaching-actions（用于后续替换验证）', () => {
    expect(L2_SKILL_MAP.diagnosis).toContain('coaching-actions');
  });

  it('当开关关闭时，getL2SkillIds 返回与 L2_SKILL_MAP 完全相同的列表', () => {
    // 注意：由于开关是模块级常量，本测试在开关开启时无法直接验证关闭行为
    // 这里通过验证 getL2SkillIds 与 L2_SKILL_MAP 的关系来保证逻辑正确性
    // 当 USE_TRAINING_V2_PILOT = false 时，getL2SkillIds 应等于 L2_SKILL_MAP[mode]
    const modes: Array<keyof typeof L2_SKILL_MAP> = ['none', 'beginner', 'diagnosis', 'training', 'advanced', 'outline'];
    for (const mode of modes) {
      const result = getL2SkillIds(mode);
      const expected = L2_SKILL_MAP[mode];
      if (!USE_TRAINING_V2_PILOT) {
        expect(result).toEqual(expected);
      } else {
        // 开关开启时，列表长度应相同（只是 ID 被替换）
        expect(result.length).toBe(expected.length);
      }
    }
  });

  it('当开关开启时，training 模式下的 v1 训练 skill 被替换为 v2', () => {
    const trainingIds = getL2SkillIds('training');
    if (USE_TRAINING_V2_PILOT) {
      // v2 应存在
      expect(trainingIds).toContain('training-loop-v2');
      expect(trainingIds).toContain('training-templates-index');
      expect(trainingIds).toContain('training-evaluation-v2');
      expect(trainingIds).toContain('text-surgery-v2');
      // v1 应被替换掉
      expect(trainingIds).not.toContain('training-loop');
      expect(trainingIds).not.toContain('training-templates');
      expect(trainingIds).not.toContain('training-evaluation');
      expect(trainingIds).not.toContain('text-surgery');
    } else {
      // 开关关闭时 v1 保留
      expect(trainingIds).toContain('training-loop');
      expect(trainingIds).not.toContain('training-loop-v2');
    }
  });

  it('当开关开启时，diagnosis 模式下的 coaching-actions 被替换为 v2', () => {
    const diagnosisIds = getL2SkillIds('diagnosis');
    if (USE_TRAINING_V2_PILOT) {
      expect(diagnosisIds).toContain('coaching-actions-v2');
      expect(diagnosisIds).not.toContain('coaching-actions');
    } else {
      expect(diagnosisIds).toContain('coaching-actions');
      expect(diagnosisIds).not.toContain('coaching-actions-v2');
    }
  });

  it('非训练相关 skill 不受 V2 开关影响', () => {
    const trainingIds = getL2SkillIds('training');
    // 这些 skill 应该保留，不被替换
    expect(trainingIds).toContain('technique-library-index');
    expect(trainingIds).toContain('demonstration');
    expect(trainingIds).toContain('comparison');
    expect(trainingIds).toContain('revision-methodology');
    expect(trainingIds).toContain('reader-awareness');
    expect(trainingIds).toContain('writer-psychology');
  });

  it('beginner 模式不受 V2 开关影响（无训练相关 skill）', () => {
    const beginnerIds = getL2SkillIds('beginner');
    const expected = L2_SKILL_MAP.beginner;
    expect(beginnerIds).toEqual(expected);
  });

  it('outline 模式仅 coaching-actions 受 V2 开关影响（其他 skill 保留）', () => {
    const outlineIds = getL2SkillIds('outline');
    // 非 coaching-actions 的 skill 应保留
    expect(outlineIds).toContain('plot-design');
    expect(outlineIds).toContain('narrative-design');
    expect(outlineIds).toContain('outline-diagnosis');
    expect(outlineIds).toContain('reader-awareness');
    // coaching-actions 根据开关状态被替换或保留
    if (USE_TRAINING_V2_PILOT) {
      expect(outlineIds).toContain('coaching-actions-v2');
      expect(outlineIds).not.toContain('coaching-actions');
    } else {
      expect(outlineIds).toContain('coaching-actions');
      expect(outlineIds).not.toContain('coaching-actions-v2');
    }
  });

  it('none 模式始终返回空数组', () => {
    expect(getL2SkillIds('none')).toEqual([]);
  });
});

/**
 * V2 skill 注册验证
 *
 * 验证 v2 skill 已正确注册到 SKILL_REGISTRY，
 * 确保开关切换后 dispatcher 能找到 v2 skill 内容。
 */
describe('V2 skill 注册验证', () => {
  it('SKILL_REGISTRY 包含所有 v2 skill', () => {
    const v2Ids = [
      'training-loop-v2',
      'training-templates-v2',
      'training-evaluation-v2',
      'text-surgery-v2',
      'coaching-actions-v2',
    ];
    for (const id of v2Ids) {
      expect(SKILL_REGISTRY[id]).toBeDefined();
      expect(SKILL_REGISTRY[id].content).toBeTruthy();
      expect(SKILL_REGISTRY[id].meta.id).toBe(id);
    }
  });

  it('v2 skill 的 group 应为 training 或 coaching', () => {
    expect(SKILL_REGISTRY['training-loop-v2'].meta.group).toBe('training');
    expect(SKILL_REGISTRY['training-templates-v2'].meta.group).toBe('training');
    expect(SKILL_REGISTRY['training-evaluation-v2'].meta.group).toBe('training');
    expect(SKILL_REGISTRY['text-surgery-v2'].meta.group).toBe('training');
    expect(SKILL_REGISTRY['coaching-actions-v2'].meta.group).toBe('coaching');
  });

  it('v2 skill 的 estimatedTokens 应小于对应 v1 版本（验证 token 优化）', () => {
    // training-loop/text-surgery/training-evaluation/coaching-actions：v2 知识型定义应比 v1 脚本型更小
    const comparisons = [
      ['training-loop', 'training-loop-v2'],
      ['training-evaluation', 'training-evaluation-v2'],
      ['text-surgery', 'text-surgery-v2'],
      ['coaching-actions', 'coaching-actions-v2'],
    ] as const;
    for (const [v1, v2] of comparisons) {
      const v1Tokens = SKILL_REGISTRY[v1].meta.estimatedTokens;
      const v2Tokens = SKILL_REGISTRY[v2].meta.estimatedTokens;
      expect(v2Tokens).toBeLessThan(v1Tokens);
    }

    // training-templates 特殊：v2 采用 index+L3 拆分——L2 只加载索引（~1500 tokens），
    // 19 条症候完整知识（核心本质/教学要点/常见误区/严重度/素材库）作为 L3 检索源按焦点注入。
    // 因此 L2 侧的 estimatedTokens 应显著低于全量版（原 8550）。
    const v2TrainingTokens = SKILL_REGISTRY['training-templates-v2'].meta.estimatedTokens;
    expect(v2TrainingTokens).toBeLessThanOrEqual(2000); // index 版（~1500）
    expect(v2TrainingTokens).toBeLessThan(5000); // 远小于全量版（原 8550）
  });
});

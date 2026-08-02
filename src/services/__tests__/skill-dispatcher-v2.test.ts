/**
 * skill-dispatcher V2 单元测试（C-LAYER §2.4 T1）。
 *
 * 测试对象：buildSystemPromptV2（生产路径）
 * 与 services/skill-dispatcher.test.ts（V1 buildSystemPrompt，使用 mock SKILL_REGISTRY）分离，
 * 因为本测试需要真实 SKILL_REGISTRY 来验证 BEGINNER_N0_GUIDANCE 追加条件。
 *
 *   1. ctx.isBeginner === true（零基础映射路径 N0_ENGAGE） → 系统 prompt 包含零基础提示
 *   2. ctx.isBeginner === false / undefined → 不包含零基础提示
 *   3. L2Mode 决议不受 isBeginner 影响
 */

import { buildSystemPromptV2 } from '@/services/skill-dispatcher';
import type { SkillLoadContext } from '@/assets/skills/skill-layers';

const BEGINNER_MARKER = '【零基础教学路径提示】';

function baseCtx(override: Partial<SkillLoadContext> = {}): SkillLoadContext {
  return {
    phase: 'P0_ENGAGE',
    attitude: 'yuesheng',
    ...override,
  };
}

describe('buildSystemPromptV2 — BEGINNER_N0_GUIDANCE（C-LAYER T1）', () => {
  it('isBeginner = true 时，systemPrompt 包含零基础提示', () => {
    const result = buildSystemPromptV2(baseCtx({ isBeginner: true }));
    expect(result.systemPrompt).toContain(BEGINNER_MARKER);
  });

  it('isBeginner = true + P1_WORLD 时，同样追加零基础提示', () => {
    const result = buildSystemPromptV2(
      baseCtx({ phase: 'P1_WORLD', isBeginner: true }),
    );
    expect(result.systemPrompt).toContain(BEGINNER_MARKER);
  });

  it('isBeginner = true + P2_PRACTICE_LOOP 时，同样追加零基础提示', () => {
    const result = buildSystemPromptV2(
      baseCtx({ phase: 'P2_PRACTICE_LOOP', isBeginner: true }),
    );
    expect(result.systemPrompt).toContain(BEGINNER_MARKER);
  });

  it('isBeginner = false 时，systemPrompt 不包含零基础提示', () => {
    const result = buildSystemPromptV2(baseCtx({ isBeginner: false }));
    expect(result.systemPrompt).not.toContain(BEGINNER_MARKER);
  });

  it('isBeginner 未设置（undefined）时，systemPrompt 不包含零基础提示', () => {
    const result = buildSystemPromptV2(baseCtx());
    expect(result.systemPrompt).not.toContain(BEGINNER_MARKER);
  });

  it('isBeginner = true 时，l2Mode 仍返回 beginner（兼容 resolveL2Mode 原有逻辑）', () => {
    const result = buildSystemPromptV2(
      baseCtx({ phase: 'P0_ENGAGE', isBeginner: true }),
    );
    expect(result.l2Mode).toBe('beginner');
  });

  it('isBeginner = false + P2 DIAGNOSIS 时，l2Mode 返回 diagnosis，且不含零基础提示', () => {
    const result = buildSystemPromptV2(
      baseCtx({
        phase: 'P2_PRACTICE_LOOP',
        subphase: 'DIAGNOSIS',
        isBeginner: false,
      }),
    );
    expect(result.l2Mode).toBe('diagnosis');
    expect(result.systemPrompt).not.toContain(BEGINNER_MARKER);
  });

  // SK-2+SK-3+SK-6: injectL3 已移除，L3 注入统一由 chat-service.ts 负责
  // （buildStructuredSyndromeContext + getTrainingContent）
});

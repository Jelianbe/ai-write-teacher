/**
 * V2 试点端到端集成测试
 *
 * 目标：
 *   验证 USE_TRAINING_V2_PILOT = true 时，buildSystemPromptV2 在 training/diagnosis
 *   模式下加载的 system prompt 中实际包含 v2 skill 内容（而非 v1）。
 *
 * 策略：
 *   - 不 mock skill-dispatcher（验证真实 skill 加载链路）
 *   - 不 mock skill-layers（验证真实 V2 开关切换）
 *   - 不 mock SKILL_REGISTRY（验证 v2 skill 实际可被加载）
 *   - 不调用 chat-service（其依赖过多 DAO，且 V2 试点的核心验证点是 buildSystemPromptV2）
 *
 * 真源：本次 V2 试点重构需求
 */

import { buildSystemPromptV2 } from '../skill-dispatcher';
import { USE_TRAINING_V2_PILOT } from '@/assets/skills/skill-layers';
import { getTrainingContent } from '@/assets/skills/training-templates-v2';

// v1 skill 的特征文本（用于断言"v1 不应出现"）
const V1_SIGNATURES = [
  '# SKILL: 训练任务组合器',       // training-templates.ts 标题
  '# SKILL: 训练循环运行时',       // training-loop.ts 标题
  '# SKILL: 文本手术规则',         // text-surgery.ts 标题
  '# SKILL: 教学动作库',          // coaching-actions.ts 标题
];

// v2 skill 的特征文本（用于断言"v2 应出现"）
const V2_SIGNATURES = [
  '# SKILL: 写作问题教学知识索引（v2）',  // training-templates-v2.ts 的 L2 索引版
  '# SKILL: 训练循环指南',         // training-loop-v2.ts 标题
  '# SKILL: 文本锚定铁律',         // text-surgery-v2.ts 标题
  '# SKILL: 训练评估指南',         // training-evaluation-v2.ts 标题
];

describe('V2 试点端到端集成：system prompt 加载验证', () => {
  it('开关状态应为开启（true）', () => {
    expect(USE_TRAINING_V2_PILOT).toBe(true);
  });

  describe('training 模式（P2_PRACTICE_LOOP + PRACTICE 子阶段）', () => {
    let systemPrompt: string;

    beforeAll(() => {
      const result = buildSystemPromptV2({
        phase: 'P2_PRACTICE_LOOP',
        attitude: 'yuesheng',
        subphase: 'PRACTICE',
        isBeginner: false,
      });
      systemPrompt = result.systemPrompt;
    });

    it('system prompt 应非空', () => {
      expect(systemPrompt.length).toBeGreaterThan(0);
    });

    it('应包含所有 v2 训练相关 skill 的标题', () => {
      for (const sig of V2_SIGNATURES) {
        expect(systemPrompt).toContain(sig);
      }
    });

    it('不应包含任何 v1 训练相关 skill 的标题', () => {
      for (const sig of V1_SIGNATURES) {
        expect(systemPrompt).not.toContain(sig);
      }
    });

    it('L2 应包含 P003 索引条目（ID + 名称 + 一句话本质）', () => {
      expect(systemPrompt).toContain('P003 | 情绪标签化');
      expect(systemPrompt).toContain('用情绪词替代具体感官描写');
    });

    it('L2 不应包含完整症候知识（教学要点/常见误区走 L3 检索）', () => {
      // index 版不注入完整知识库（避免 19 条全量常驻 prompt）
      expect(systemPrompt).not.toContain('多感官通路');
      expect(systemPrompt).not.toContain('学员可能认为情绪词更高效');
    });

    it('L3 检索（getTrainingContent）应返回焦点症候的完整教学知识', () => {
      const trainingContent = getTrainingContent(['P003']);
      expect(trainingContent).toContain('P003 情绪标签化');
      expect(trainingContent).toContain('核心本质');
      expect(trainingContent).toContain('教学要点');
      expect(trainingContent).toContain('常见误区');
      expect(trainingContent).toContain('多感官通路');
    });

    it('应包含 v2 理念宣言（知识而非脚本）', () => {
      expect(systemPrompt).toContain('知识而非脚本');
    });

    it('应包含 v2 训练原则（四条底线）', () => {
      expect(systemPrompt).toContain('练习必须锚定学员原文');
      expect(systemPrompt).toContain('一次只练一个点');
      expect(systemPrompt).toContain('给出完成标准');
      expect(systemPrompt).toContain('根据学员实时反应调整');
    });

    it('应包含 v2 三条铁律', () => {
      expect(systemPrompt).toContain('铁律1');
      expect(systemPrompt).toContain('铁律2');
      expect(systemPrompt).toContain('铁律3');
    });

    it('应包含 v2 评估理念（允许 AI 独立判断）', () => {
      expect(systemPrompt).toContain('参考输入');
      expect(systemPrompt).toContain('以你的判断为准');
    });

    it('不应包含 v1 的五步手术流程', () => {
      expect(systemPrompt).not.toContain('手术流程（五步');
    });

    it('不应包含 v1 的固定话术模板特征', () => {
      // v1 training-templates 中的固定话术特征
      expect(systemPrompt).not.toContain('构建块A');
      expect(systemPrompt).not.toContain('构建块B');
      expect(systemPrompt).not.toContain('构建块C');
    });
  });

  describe('diagnosis 模式（P1_WORLD）', () => {
    let systemPrompt: string;

    beforeAll(() => {
      const result = buildSystemPromptV2({
        phase: 'P1_WORLD',
        attitude: 'doubao',
        isBeginner: false,
      });
      systemPrompt = result.systemPrompt;
    });

    it('应包含 v2 coaching-actions（diagnosis 模式也加载）', () => {
      expect(systemPrompt).toContain('# SKILL: 教学方法目录');
    });

    it('不应包含 v1 coaching-actions', () => {
      expect(systemPrompt).not.toContain('# SKILL: 教学动作库');
    });

    it('应包含 A004 现实锚点方法（P003 试点主用）', () => {
      expect(systemPrompt).toContain('A004 现实锚点');
    });

    it('应包含 v2 方法选择原则', () => {
      expect(systemPrompt).toContain('方法目录是参考，不是强制映射');
    });
  });

  describe('beginner 模式（P0_ENGAGE + 零基础）', () => {
    let systemPrompt: string;

    beforeAll(() => {
      const result = buildSystemPromptV2({
        phase: 'P0_ENGAGE',
        attitude: 'doubao',
        isBeginner: true,
      });
      systemPrompt = result.systemPrompt;
    });

    it('不应加载任何训练相关 skill（v1 或 v2）', () => {
      expect(systemPrompt).not.toContain('# SKILL: 训练循环指南');
      expect(systemPrompt).not.toContain('# SKILL: 训练循环运行时');
      expect(systemPrompt).not.toContain('# SKILL: 写作问题教学知识索引（v2）');
      expect(systemPrompt).not.toContain('# SKILL: 训练任务组合器');
    });
  });

  describe('FEEDBACK 子阶段（仍属 training 模式）', () => {
    let systemPrompt: string;

    beforeAll(() => {
      const result = buildSystemPromptV2({
        phase: 'P2_PRACTICE_LOOP',
        attitude: 'yuesheng',
        subphase: 'FEEDBACK',
        isBeginner: false,
      });
      systemPrompt = result.systemPrompt;
    });

    it('应加载 v2 训练 skill（FEEDBACK 也属于 training 模式）', () => {
      expect(systemPrompt).toContain('# SKILL: 训练循环指南');
      expect(systemPrompt).toContain('# SKILL: 训练评估指南');
    });

    it('不应加载 v1 训练 skill', () => {
      expect(systemPrompt).not.toContain('# SKILL: 训练循环运行时');
    });
  });
});

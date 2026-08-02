/**
 * Skill 三级加载调度器（编排版）
 *
 * 架构：
 *   L1 常驻（~12000 tokens）— 核心规则 + 态度档位，所有场景必加载
 *   L2 按需注入（~14000 tokens/组）— 按教学子阶段切换，每次只加载一组
 *   L3 检索触发（~600 tokens/条）— 代码按需检索症候/技法详情后追加
 *   注入管线 — 代码引擎（训练评估）结果注入到 prompt
 *
 * 版本：
 *   buildSystemPrompt(phase, attitude)    — V1 旧版全量加载（已废弃，仅测试用）
 *   buildSystemPromptV2(context)          — V2 三级加载（会话无关，生产路径）
 *
 * 对比旧版：
 *   旧版 buildSystemPrompt(phase, attitude) 一次性拼接 → ~117K tokens
 *   V2 buildSystemPromptV2(context) 三级加载 → ~26K tokens，节省 ~78%
 *
 * 兼容性：
 *   buildSystemPrompt(phase, attitude) 保留作为旧版包装，内部委托给 V2。
 *   T-010: V3 buildSystemPromptV3 已移除（零调用方死代码）
 */

import { SKILL_REGISTRY } from '@/assets/skills';
import { SYNDROME_INDEX_CONTENT } from '@/assets/skills/syndrome-diagnosis';
import { TECHNIQUE_INDEX_CONTENT } from '@/assets/skills/technique-library';
import { TRAINING_INDEX_CONTENT } from '@/assets/skills/training-templates-v2';
import {
  L1_SKILL_IDS,
  resolveL2Mode,
  getL2SkillIds,
  type L2Mode,
  type SkillLoadContext,
} from '@/assets/skills/skill-layers';
import type { AttitudeLevel, TeachingPhase } from '@/types/db';
import {
  setVirtualContent,
  type ValidationResult,
} from './skill-lifecycle';
import { TOKEN_ESTIMATE } from '@/config/shared-constants';

// ─── 常量 ─────────────────────────────────────────────────────

const SKILL_SEPARATOR = '\n\n---\n\n';

const POSITION_GUIDANCE = `## 内容位置判断（必读）

在对用户提供的写作内容进行诊断前，请先判断其位置（开头/中段/结尾），然后选择适用的诊断维度。

**位置判断标准**：
- 【开头】内容包含"主角首次出场、场景建立、冲突引入"等特征
- 【中段】内容包含"冲突发展、情节推进、对话推进"等特征
- 【结尾】内容包含"高潮、收束、悬念释放/埋设"等特征
- 【全局】内容过短（< 1000 字）难以判断，或用户明确要求全篇检测

**Few-shot 示例**：

示例 1（开头）：
> 萧炎盘腿坐在床上，双手结出修炼的印结，呼吸间，一缕淡白色气流从空气中抽离而出
→ 【位置判断】开头（主角首次出场，进入修炼状态）

示例 2（中段）：
> "纳兰小姐，请问你此次前来，究竟有何贵干？"萧炎的声音平静，但眼中闪过一丝复杂
→ 【位置判断】中段（对话推进情节，冲突正在发展）

示例 3（结尾）：
> 望着那道远去的背影，萧炎紧握的拳头缓缓松开，嘴角勾起一抹苦涩的弧度
→ 【位置判断】结尾（情绪收束，悬念埋设）

**关键要求**：
1. 在诊断输出中首先明确写出【位置判断：XXX】
2. 仅对 position_sensitivity 匹配当前位置的症候进行诊断
3. 全局敏感（position_sensitivity: global）的症候在所有位置都适用
4. 不要对不适用于当前位置的症候进行诊断（如不要在中段诊断"开篇钩子"）`;

/** 可配置的 token 预算上限 */
const MAX_TOKEN_BUDGET = TOKEN_ESTIMATE.MAX_BUDGET;

/** 零基础学员专属提示（C-LAYER T1：BEGINNER_N0_GUIDANCE） */
const BEGINNER_N0_GUIDANCE = `【零基础教学路径提示】

当前学员为"零基础"状态（N0-N2 生成式教学路径）。

教学原则：
1. 先"生成"再"诊断"：优先让学员写出东西，不要急于给问题和修正
2. 保护信心 > 追求质量：即使写得不好，也应该用三句话起步、渐进引导的方式推进
3. 不教复杂技法：N0-N2 阶段禁用 P003-P021 症候体系的技术性修正话术
4. 过渡点：当学员自然产出超过 3 段完整场景后，再渐进引入诊断式反馈`;

/** 虚拟 skill 内容初始化 */
setVirtualContent('syndrome-diagnosis-index', SYNDROME_INDEX_CONTENT);
setVirtualContent('technique-library-index', TECHNIQUE_INDEX_CONTENT);
setVirtualContent('training-templates-index', TRAINING_INDEX_CONTENT);

// ─── 接口 ─────────────────────────────────────────────────────

/** buildSystemPromptV2 返回的结构化结果 */
export interface SystemPromptResult {
  /** L1 + L2 拼接后的完整 system prompt（可直接传给 LLM） */
  systemPrompt: string;
  /** 当前生效的 L2 模式（供调用方了解加载了哪些技能组） */
  l2Mode: L2Mode;
}

// T-010: V3 编排版已移除（零调用方死代码，原 119-267 行）
// 原 SystemPromptResultV3 接口 + buildSystemPromptV3 函数已删除
// V3 相比 V2 增加了会话生命周期/注入管线/Token预算验证/依赖检查，
// 但生产路径只用 V2（chat-service.ts:120），V3 从未被调用

// ─── V2 三级加载引擎（无状态，向后兼容）─────────────────────

/**
 * 构建三级分层 system prompt。
 *
 * @param ctx 加载上下文（phase, attitude, subphase, isBeginner）
 * @returns SystemPromptResult，含 prompt 文本 + L3 注入函数
 */
export function buildSystemPromptV2(ctx: SkillLoadContext): SystemPromptResult {
  const chunks: string[] = [];

  // ═══════════════════════════════════════════════════════════
  // L1: 常驻层 — 核心规则（所有场景必加载）
  // ═══════════════════════════════════════════════════════════
  for (const skillId of L1_SKILL_IDS) {
    const skill = SKILL_REGISTRY[skillId];
    if (skill) {
      chunks.push(skill.content);
      if (__DEV__) {
        console.log(`[skill:L1] ${skillId} (${skill.meta.estimatedTokens}t)`);
      }
    }
  }

  // 态度档位 skill（L1 — 根据当前 attitude 加载一个）
  const attitudeKey = `attitude-${ctx.attitude}`;
  const attitudeSkill = SKILL_REGISTRY[attitudeKey];
  if (attitudeSkill) {
    chunks.push(attitudeSkill.content);
    if (__DEV__) {
      console.log(`[skill:L1] ${attitudeKey} (${attitudeSkill.meta.estimatedTokens}t)`);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // L2: 按需层 — 根据教学语境选择一组 skill
  // ═══════════════════════════════════════════════════════════
  const l2Mode = resolveL2Mode(ctx);
  const l2SkillIds = getL2SkillIds(l2Mode);

  if (__DEV__) {
    console.log(`[skill:L2] mode=${l2Mode}, skills=[${l2SkillIds.join(', ')}]`);
  }

  for (const skillId of l2SkillIds) {
    // 虚拟 skill：syndrome-diagnosis-index（不存在于 SKILL_REGISTRY）
    if (skillId === 'syndrome-diagnosis-index') {
      chunks.push(SYNDROME_INDEX_CONTENT);
      if (__DEV__) console.log(`[skill:L2] syndrome-diagnosis-index (virtual)`);
      continue;
    }
    // 虚拟 skill：technique-library-index（不存在于 SKILL_REGISTRY）
    if (skillId === 'technique-library-index') {
      chunks.push(TECHNIQUE_INDEX_CONTENT);
      if (__DEV__) console.log(`[skill:L2] technique-library-index (virtual)`);
      continue;
    }
    // 虚拟 skill：training-templates-index（不存在于 SKILL_REGISTRY，V2 训练索引）
    if (skillId === 'training-templates-index') {
      chunks.push(TRAINING_INDEX_CONTENT);
      if (__DEV__) console.log(`[skill:L2] training-templates-index (virtual)`);
      continue;
    }

    const skill = SKILL_REGISTRY[skillId];
    if (skill) {
      chunks.push(skill.content);
      if (__DEV__) {
        console.log(`[skill:L2] ${skillId} (${skill.meta.estimatedTokens}t)`);
      }
    }
  }

  // 位置判断引导语（L1 末尾，始终注入）
  chunks.push(POSITION_GUIDANCE);

  // 零基础提示（C-LAYER T1：BEGINNER_N0_GUIDANCE）
  if (ctx.isBeginner) {
    chunks.push(BEGINNER_N0_GUIDANCE);
  }

  // 拼接
  const systemPrompt = chunks.join(SKILL_SEPARATOR);

  if (__DEV__) {
    const estimatedTokens = Math.round(systemPrompt.length * TOKEN_ESTIMATE.CHAR_TO_TOKEN_RATIO); // 中文约 0.4 token/char
    console.log(`[skill] total estimated tokens: ~${estimatedTokens}`);
  }

  // L3 注入已迁移至 chat-service.ts，由 buildStructuredSyndromeContext（症候+技法）
  // 和 getTrainingContent（训练知识）统一负责，不再由 buildSystemPromptV2 返回。

  return { systemPrompt, l2Mode };
}

// ─── 向后兼容接口（旧版全量加载，供测试和渐进迁移使用）───────

/**
 * @deprecated 使用 buildSystemPromptV2 代替。
 *
 * 旧版加载逻辑：遍历所有 skill，按 phase + attitude 过滤，全部拼接。
 * 行为与改造前完全一致，保证现有测试不中断。
 */
export function buildSystemPrompt(
  phase: TeachingPhase,
  attitude: AttitudeLevel,
): string {
  const chunks: string[] = [];

  for (const [, skill] of Object.entries(SKILL_REGISTRY)) {
    const shouldLoad = shouldLoadSkillLegacy(skill.meta, phase, attitude);
    if (shouldLoad) {
      chunks.push(skill.content);
      if (__DEV__) {
        console.log(`[skill] loaded: ${skill.meta.id} (group=${skill.meta.group})`);
      }
    }
  }

  if (__DEV__) {
    console.log(`[skill] total loaded: ${chunks.length} skills`);
  }

  // 追加位置判断引导语
  chunks.push(POSITION_GUIDANCE);

  return chunks.join(SKILL_SEPARATOR);
}

/** 旧版过滤逻辑（保持与原 shouldLoadSkill 完全一致） */
function shouldLoadSkillLegacy(
  meta: typeof SKILL_REGISTRY[string]['meta'],
  phase: TeachingPhase,
  attitude: AttitudeLevel,
): boolean {
  if (meta.group === 'core') {
    return true;
  }

  if (meta.group === 'attitude') {
    return meta.loadWhen.attitudes.includes(attitude);
  }

  return (
    meta.loadWhen.phases.includes(phase) &&
    meta.loadWhen.attitudes.includes(attitude)
  );
}

// ─── 编排辅助函数 ─────────────────────────────────────────────
// SK-2+SK-3+SK-6: 已移除 3 个零调用方死函数：
//   - rebuildForAttitudeSwitch（动态切换态度档位）
//   - clearSessionInjections（清空会话注入块）
//   - injectEngineResults（注入代码引擎结果）
// 这三个函数均依赖会话生命周期编排层（skill-lifecycle/context-injector），
// 但生产路径使用无状态的 buildSystemPromptV2，从未调用它们。

/**
 * 验证当前会话的 system prompt。
 * 可在发送给 LLM 前调用以进行最终验证。
 *
 * 三档阈值：
 *   - TARGET_BUDGET（默认 26000）：软告警，提示优化 prompt 结构
 *   - MAX_BUDGET * WARNING_RATIO（默认 0.8 = 40000）：预算紧张告警
 *   - MAX_BUDGET（默认 50000）：硬限制，超过即视为错误
 */
export function validatePrompt(prompt: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!prompt || prompt.length === 0) {
    errors.push('system prompt 为空');
    return { valid: false, errors, warnings };
  }

  const tokenEstimate = Math.round(prompt.length * TOKEN_ESTIMATE.CHAR_TO_TOKEN_RATIO);
  const targetBudget = TOKEN_ESTIMATE.TARGET_BUDGET;
  if (tokenEstimate > MAX_TOKEN_BUDGET) {
    errors.push(`Token 估算超限: ~${tokenEstimate}/${MAX_TOKEN_BUDGET}`);
  } else if (tokenEstimate > MAX_TOKEN_BUDGET * TOKEN_ESTIMATE.WARNING_RATIO) {
    warnings.push(`Token 预算紧张: ~${tokenEstimate}/${MAX_TOKEN_BUDGET}`);
  } else if (tokenEstimate > targetBudget) {
    // SK-7：超过目标预算但未到紧张阈值，提示优化
    warnings.push(`Token 超过目标预算: ~${tokenEstimate}/${targetBudget}（建议优化 prompt 结构）`);
  }

  // 检查必要段是否存在
  if (!prompt.includes('核心铁三角')) {
    warnings.push('缺少"核心铁三角"规则段');
  }
  if (!prompt.includes('位置判断')) {
    warnings.push('缺少"位置判断"引导语');
  }

  return { valid: errors.length === 0, errors, warnings };
}

// ─── Re-export for convenience ─────────────────────────────────

export {
  // 会话管理
  getOrCreateSession,
  getSession,
  destroySession,
  // Token 核算
  tokenReport,
  validateTokenBudget,
  estimateTokens,
  // 注入
  addInjection,
  clearInjections,
  getInjectionsByPosition,
  // 验证
  validateRequiredSkills,
  // 调试
  debugSession,
} from './skill-lifecycle';

export {
  runInjectionPipeline,
  type PipelineInput,
  type PipelineOutput,
} from './context-injector';

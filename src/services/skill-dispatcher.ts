/**
 * Skill 三级加载调度器（编排版）
 *
 * 架构：
 *   L1 常驻（~12000 tokens）— 核心规则 + 态度档位，所有场景必加载
 *   L2 按需注入（~14000 tokens/组）— 按教学子阶段切换，每次只加载一组
 *   L3 检索触发（~600 tokens/条）— 代码按需检索症候/技法详情后追加
 *   注入管线 — 代码引擎（训练评估/确认状态/GAP分析）结果注入到 prompt
 *
 * 版本：
 *   buildSystemPrompt(phase, attitude)    — V1 旧版全量加载（已废弃）
 *   buildSystemPromptV2(context)          — V2 三级加载（会话无关）
 *   buildSystemPromptV3(sessionId, ctx)   — V3 编排版（生命周期 + 注入 + 验证）
 *
 * 对比旧版：
 *   旧版 buildSystemPrompt(phase, attitude) 一次性拼接 → ~117K tokens
 *   V2 buildSystemPromptV2(context) 三级加载 → ~26K tokens，节省 ~78%
 *   V3 buildSystemPromptV3(sessionId, ctx) 编排版 → ~28K tokens（含注入 + 验证）
 *
 * 兼容性：
 *   buildSystemPrompt(phase, attitude) 保留作为旧版包装，内部委托给 V2。
 */

import { SKILL_REGISTRY } from '@/assets/skills';
import { SYNDROME_INDEX_CONTENT, getSyndromeContent } from '@/assets/skills/syndrome-diagnosis';
import { TECHNIQUE_INDEX_CONTENT, getTechniqueContent, getTechniquesBySyndrome } from '@/assets/skills/technique-library';
import {
  L1_SKILL_IDS,
  L2_SKILL_MAP,
  resolveL2Mode,
  type L2Mode,
  type SkillLoadContext,
  type L3RetrievalContext,
} from '@/assets/skills/skill-layers';
import type { AttitudeLevel, TeachingPhase } from '@/types/db';
import {
  getOrCreateSession,
  getSession,
  loadL1Skills,
  switchL2Mode,
  switchAttitude as lifecycleSwitchAttitude,
  clearInjections,
  getInjectionsByPosition,
  tokenReport,
  validateTokenBudget,
  assembleContent,
  setVirtualContent,
  type SkillSession,
  type TokenReport,
  type ValidationResult,
} from './skill-lifecycle';
import {
  runInjectionPipeline,
  type PipelineInput,
} from './context-injector';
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

/** 虚拟 skill 内容初始化 */
setVirtualContent('syndrome-diagnosis-index', SYNDROME_INDEX_CONTENT);
setVirtualContent('technique-library-index', TECHNIQUE_INDEX_CONTENT);

// ─── 接口 ─────────────────────────────────────────────────────

/** buildSystemPromptV2 返回的结构化结果 */
export interface SystemPromptResult {
  /** L1 + L2 拼接后的完整 system prompt（可直接传给 LLM） */
  systemPrompt: string;
  /** 当前生效的 L2 模式（供调用方了解加载了哪些技能组） */
  l2Mode: L2Mode;
  /**
   * L3 检索注入函数。
   * 调用方在确定了活跃症候/聚焦技法后调用此函数，
   * 返回应追加到 system prompt 末尾的详细内容。
   *
   * 用法示例：
   *   const result = buildSystemPromptV2(ctx);
   *   const l3Content = result.injectL3({ activeSyndromeIds: ['P003', 'P005'] });
   *   const finalPrompt = result.systemPrompt + l3Content;
   */
  injectL3: (ctx: L3RetrievalContext) => string;
}

/** V3 编排版返回结果（含生命周期 + token 报告） */
export interface SystemPromptResultV3 {
  /** 拼接后的完整 system prompt */
  systemPrompt: string;
  /** 当前 L2 模式 */
  l2Mode: L2Mode;
  /** 会话引用 */
  session: SkillSession;
  /** L3 注入函数 */
  injectL3: (ctx: L3RetrievalContext) => string;
  /** Token 核算报告 */
  tokenReport: TokenReport;
  /** 预算验证结果 */
  budgetValidation: ValidationResult;
  /** 注入管线统计 */
  injectionStats: { injected: boolean; tokens: number }[];
}

// ─── V3 编排版：生命周期 + 注入 + 验证 ──────────────────────

/**
 * 构建编排版 system prompt（V3）。
 *
 * 相比 V2，V3 增加了：
 *   1. 会话生命周期管理 — 支持 skill 热加载/卸载
 *   2. 上下文注入管线 — 代码引擎结果自动注入
 *   3. Token 预算验证 — 超限告警 + 详细报告
 *   4. 依赖检查 — 必需 skill 是否全部加载
 *
 * @param sessionId 会话 ID（用于生命周期跟踪，自动创建或复用）
 * @param ctx 加载上下文（phase, attitude, subphase, isBeginner）
 * @param pipelineInput 可选注入管线输入（训练评估/确认状态/GAP分析数据）
 * @returns SystemPromptResultV3，含 prompt + 生命周期 + token 报告
 */
export function buildSystemPromptV3(
  sessionId: string,
  ctx: SkillLoadContext,
  pipelineInput?: PipelineInput,
): SystemPromptResultV3 {
  // 获取或创建会话
  const session = getOrCreateSession(sessionId, ctx.attitude, ctx.phase);

  // 加载/刷新 L1
  loadL1Skills(session, ctx.attitude);

  // 决议 + 加载 L2
  const l2Mode = resolveL2Mode(ctx);
  switchL2Mode(session, l2Mode);

  // 运行注入管线（代码引擎结果）
  if (pipelineInput) {
    runInjectionPipeline(session, pipelineInput);
  }

  // 拼装最终 prompt
  const assembled = assembleContent(session);
  const chunks: string[] = [];

  // L1
  for (const s of assembled.l1Skills) {
    chunks.push(s.content);
  }

  // before-l2 注入块
  const beforeInjections = getInjectionsByPosition(session, 'before-l2');
  for (const inj of beforeInjections) {
    chunks.push(inj.content);
  }

  // L2
  for (const s of assembled.l2Skills) {
    chunks.push(s.content);
  }

  // after-l2 + end 注入块
  const afterInjections = [
    ...getInjectionsByPosition(session, 'after-l2'),
    ...getInjectionsByPosition(session, 'end'),
  ];
  for (const inj of afterInjections) {
    chunks.push(inj.content);
  }

  // 位置判断引导语（始终注入）
  chunks.push(POSITION_GUIDANCE);

  const systemPrompt = chunks.join(SKILL_SEPARATOR);

  // ─── 验证 hooks ───
  const report = tokenReport(session, MAX_TOKEN_BUDGET);
  const budgetValidation = validateTokenBudget(session, MAX_TOKEN_BUDGET);

  if (__DEV__) {
    const estimatedTokens = Math.round(systemPrompt.length * TOKEN_ESTIMATE.CHAR_TO_TOKEN_RATIO);
    console.log(`[skill:V3] session=${sessionId}, mode=${l2Mode}, tokens=~${estimatedTokens}`);
    console.log(`[skill:V3] budget: ${report.budget.used}/${report.budget.max} (${report.budget.percentUsed}%)`);

    if (!budgetValidation.valid) {
      console.warn(`[skill:V3] ⚠️  Budget exceeded:`, budgetValidation.errors);
    }
    if (budgetValidation.warnings.length > 0) {
      console.warn(`[skill:V3] ⚠️  Budget warnings:`, budgetValidation.warnings);
    }
  }

  // ─── L3 检索函数 ───
  const injectL3 = (l3Ctx: L3RetrievalContext): string => {
    const parts: string[] = [];

    if (l3Ctx.activeSyndromeIds && l3Ctx.activeSyndromeIds.length > 0) {
      const syndromeDetail = getSyndromeContent(l3Ctx.activeSyndromeIds);
      if (syndromeDetail) {
        parts.push(syndromeDetail);
        if (__DEV__) console.log(`[skill:L3] syndromes: [${l3Ctx.activeSyndromeIds.join(', ')}]`);
      }
    }

    if (l3Ctx.focusedTechniqueIds && l3Ctx.focusedTechniqueIds.length > 0) {
      const techniqueDetail = getTechniqueContent(l3Ctx.focusedTechniqueIds);
      if (techniqueDetail) {
        parts.push(techniqueDetail);
        if (__DEV__) console.log(`[skill:L3] techniques: [${l3Ctx.focusedTechniqueIds.join(', ')}]`);
      }
    } else if (l3Ctx.activeSyndromeIds && l3Ctx.activeSyndromeIds.length > 0 && l2Mode === 'training') {
      const techniqueDetail = getTechniquesBySyndrome(l3Ctx.activeSyndromeIds);
      if (techniqueDetail) {
        parts.push(techniqueDetail);
        if (__DEV__) console.log(`[skill:L3] auto-derived techniques from syndromes: [${l3Ctx.activeSyndromeIds.join(', ')}]`);
      }
    }

    return parts.length > 0 ? '\n\n' + parts.join('\n\n---\n\n') : '';
  };

  const injectionStats = assembled.injections.map(inj => ({
    injected: true,
    tokens: inj.tokenEstimate,
  }));

  return {
    systemPrompt,
    l2Mode,
    session,
    injectL3,
    tokenReport: report,
    budgetValidation,
    injectionStats,
  };
}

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
  const l2SkillIds = L2_SKILL_MAP[l2Mode] ?? [];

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

  // 拼接
  const systemPrompt = chunks.join(SKILL_SEPARATOR);

  if (__DEV__) {
    const estimatedTokens = Math.round(systemPrompt.length * TOKEN_ESTIMATE.CHAR_TO_TOKEN_RATIO); // 中文约 0.4 token/char
    console.log(`[skill] total estimated tokens: ~${estimatedTokens}`);
  }

  // ═══════════════════════════════════════════════════════════
  // L3: 检索函数（返回后由调用方按需调用）
  // ═══════════════════════════════════════════════════════════
  const injectL3 = (l3Ctx: L3RetrievalContext): string => {
    const parts: string[] = [];

    // 症候详情（诊断/训练模式都需要）
    if (l3Ctx.activeSyndromeIds && l3Ctx.activeSyndromeIds.length > 0) {
      const syndromeDetail = getSyndromeContent(l3Ctx.activeSyndromeIds);
      if (syndromeDetail) {
        parts.push(syndromeDetail);
        if (__DEV__) {
          console.log(`[skill:L3] syndromes: [${l3Ctx.activeSyndromeIds.join(', ')}]`);
        }
      }
    }

    // 技法详情
    if (l3Ctx.focusedTechniqueIds && l3Ctx.focusedTechniqueIds.length > 0) {
      const techniqueDetail = getTechniqueContent(l3Ctx.focusedTechniqueIds);
      if (techniqueDetail) {
        parts.push(techniqueDetail);
        if (__DEV__) {
          console.log(`[skill:L3] techniques: [${l3Ctx.focusedTechniqueIds.join(', ')}]`);
        }
      }
    } else if (l3Ctx.activeSyndromeIds && l3Ctx.activeSyndromeIds.length > 0 && l2Mode === 'training') {
      // 训练模式下，如果没有指定技法，则根据症候自动检索对应技法
      const techniqueDetail = getTechniquesBySyndrome(l3Ctx.activeSyndromeIds);
      if (techniqueDetail) {
        parts.push(techniqueDetail);
        if (__DEV__) {
          console.log(`[skill:L3] auto-derived techniques from syndromes: [${l3Ctx.activeSyndromeIds.join(', ')}]`);
        }
      }
    }

    return parts.length > 0 ? '\n\n' + parts.join('\n\n---\n\n') : '';
  };

  return { systemPrompt, l2Mode, injectL3 };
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

/**
 * 动态切换态度档位（无需重建整个 prompt）。
 * 用于运行时 attitude 变化时仅替换态度 skill。
 *
 * @returns 新的 system prompt（仅当态度变化时），否则 null
 */
export function rebuildForAttitudeSwitch(
  sessionId: string,
  newAttitude: AttitudeLevel,
): string | null {
  const session = getSession(sessionId);
  if (!session) return null;

  if (session.attitude === newAttitude) return null;

  lifecycleSwitchAttitude(session, newAttitude);

  // 重新拼装（轻量，只改了态度 skill）
  const assembled = assembleContent(session);
  const chunks: string[] = [];

  for (const s of assembled.l1Skills) chunks.push(s.content);

  const beforeInjections = getInjectionsByPosition(session, 'before-l2');
  for (const inj of beforeInjections) chunks.push(inj.content);

  for (const s of assembled.l2Skills) chunks.push(s.content);

  const afterInjections = [
    ...getInjectionsByPosition(session, 'after-l2'),
    ...getInjectionsByPosition(session, 'end'),
  ];
  for (const inj of afterInjections) chunks.push(inj.content);

  chunks.push(POSITION_GUIDANCE);

  const prompt = chunks.join(SKILL_SEPARATOR);

  if (__DEV__) {
    console.log(`[skill] attitude switched: ${session.attitude}→${newAttitude}`);
  }

  return prompt;
}

/**
 * 清空指定会话的注入块（切换教学阶段时调用）。
 */
export function clearSessionInjections(sessionId: string, source?: 'training-evaluator' | 'confirmation-state' | 'gap-analyzer'): void {
  const session = getSession(sessionId);
  if (!session) return;
  clearInjections(session, source as import('./skill-lifecycle').InjectionSource);
}

/**
 * 注入代码引擎结果到已有会话（不重建 prompt）。
 * 调用方在数据到达时更新注入块，下次 build 时自动生效。
 */
export function injectEngineResults(
  sessionId: string,
  pipelineInput: PipelineInput,
): void {
  const session = getSession(sessionId);
  if (!session) return;
  runInjectionPipeline(session, pipelineInput);
}

/**
 * 验证当前会话的 system prompt。
 * 可在发送给 LLM 前调用以进行最终验证。
 */
export function validatePrompt(prompt: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!prompt || prompt.length === 0) {
    errors.push('system prompt 为空');
    return { valid: false, errors, warnings };
  }

  const tokenEstimate = Math.round(prompt.length * TOKEN_ESTIMATE.CHAR_TO_TOKEN_RATIO);
  if (tokenEstimate > MAX_TOKEN_BUDGET) {
    errors.push(`Token 估算超限: ~${tokenEstimate}/${MAX_TOKEN_BUDGET}`);
  } else if (tokenEstimate > MAX_TOKEN_BUDGET * TOKEN_ESTIMATE.WARNING_RATIO) {
    warnings.push(`Token 预算紧张: ~${tokenEstimate}/${MAX_TOKEN_BUDGET}`);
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

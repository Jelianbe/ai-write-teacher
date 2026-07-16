/**
 * 上下文注入管线
 *
 * 编排三个代码引擎的输出，将其转化为可注入 system prompt 的结构化块。
 *
 * 架构：
 *   调用方 (chat-service) 在构建 system prompt 前调用本模块。
 *   本模块依次运行三个引擎：
 *     1. training-evaluator  → 训练评估/趋势/恶化检测
 *     2. confirmation-state  → 诊断确认状态/话术指引
 *     3. gap-analyzer        → GAP 检测模式/校验上下文
 *   每个引擎产生一个 InjectionBlock，存入 session。
 *
 * 注入顺序：
 *   before-l2: GAP 分析上下文 (优先级 100)
 *   before-l2: 确认引擎状态 (优先级 200)
 *   after-l2:  训练评估摘要 (优先级 300)
 *
 * 使用方式：
 *   const session = getOrCreateSession(id);
 *   runInjectionPipeline(session, {
 *     trainingInput: { ... },
 *     confirmationInput: { ... },
 *     gapInput: { ... },
 *   });
 */

import type { SkillSession, InjectionBlock } from './skill-lifecycle';
import { addInjection, estimateTokens, getSession, createSession } from './skill-lifecycle';
import {
  buildEvaluationSummary,
  type SeverityTrendInput,
  type PassRateInput,
  type FsrsStabilityInput,
  type DeteriorationCheckInput,
  type MinDataCheckInput,
} from './training-evaluator';
import type { TeachingState } from '../types/profile';
import {
  getConfirmationPhrase,
  type ConfirmationEntry,
} from './confirmation-state';
import { buildGapContext } from './gap-analyzer';
import type { Syndrome } from '../types/db';

// ─── 类型 ────────────────────────────────────────────────────

/** 训练评估引擎的输入数据 */
export interface TrainingInjectionInput {
  syndromeId: string;
  severityInput: SeverityTrendInput;
  passRateInput: PassRateInput;
  fsrsStability: FsrsStabilityInput | null;
  deteriorationInput: DeteriorationCheckInput;
  teachingState: TeachingState;
  stateTransitionInput: {
    trainingStarted: boolean;
    consecutiveLowSeverity: number;
    consecutivePasses: number;
    fsrsIntervalDays: number;
    consolidationObservations: number;
    relapseDetected: boolean;
    studentAbandoned: boolean;
  };
  minDataInput: MinDataCheckInput;
}

/** 确认状态机的输入数据 */
export interface ConfirmationInjectionInput {
  /** 活跃的确认条目列表 */
  entries: ConfirmationEntry[];
  /** 学员水平 */
  level: string;
}

/** GAP 分析的输入数据 */
export interface GapInjectionInput {
  userMessage: string;
  currentSyndromes: Syndrome[];
}

/** 管线输入 */
export interface PipelineInput {
  training?: TrainingInjectionInput;
  confirmation?: ConfirmationInjectionInput;
  gap?: GapInjectionInput;
}

/** 管线输出 */
export interface PipelineOutput {
  /** 成功注入的块数量 */
  injectedCount: number;
  /** 注入的 token 总量 */
  totalTokens: number;
  /** 各引擎注入详情 */
  details: {
    training: { injected: boolean; tokens: number };
    confirmation: { injected: boolean; tokens: number };
    gap: { injected: boolean; tokens: number };
  };
}

// ─── 引擎执行函数 ────────────────────────────────────────────

/**
 * 运行训练评估引擎，生成注入块。
 */
function runTrainingEvaluator(
  input: TrainingInjectionInput,
): InjectionBlock | null {
  const summary = buildEvaluationSummary(
    input.syndromeId,
    {
      severityInput: input.severityInput,
      passRateInput: input.passRateInput,
      fsrsStability: input.fsrsStability,
      deteriorationInput: input.deteriorationInput,
      teachingState: input.teachingState,
      stateTransitionInput: input.stateTransitionInput,
      minDataInput: input.minDataInput,
    },
  );

  if (!summary.contextInjection) return null;

  return {
    source: 'training-evaluator',
    content: summary.contextInjection,
    tokenEstimate: estimateTokens(summary.contextInjection),
    position: 'after-l2',
    priority: 300,
  };
}

/**
 * 运行确认状态机，生成注入块。
 */
function runConfirmationState(
  input: ConfirmationInjectionInput,
): InjectionBlock | null {
  if (!input.entries || input.entries.length === 0) return null;

  const lines: string[] = [];

  for (const entry of input.entries) {
    const phrase = getConfirmationPhrase(entry.status, input.level);
    if (phrase) {
      lines.push(phrase);
    }
  }

  // 汇总状态
  const statusSummary = input.entries
    .map(e => `${e.syndromeId}: ${e.status}`)
    .join(', ');

  lines.unshift(`[确认引擎] 当前状态: ${statusSummary}`);

  const content = lines.join('\n');
  if (!content) return null;

  return {
    source: 'confirmation-state',
    content,
    tokenEstimate: estimateTokens(content),
    position: 'before-l2',
    priority: 200,
  };
}

/**
 * 运行 GAP 分析，生成注入块。
 */
function runGapAnalyzer(
  input: GapInjectionInput,
): InjectionBlock | null {
  const content = buildGapContext(input.userMessage, input.currentSyndromes);

  if (!content) return null;

  return {
    source: 'gap-analyzer',
    content,
    tokenEstimate: estimateTokens(content),
    position: 'before-l2',
    priority: 100,
  };
}

// ─── 主管线 ──────────────────────────────────────────────────

/**
 * 运行完整的注入管线。
 * 依次执行三个引擎，将产生的块注入到 session。
 *
 * @returns PipelineOutput 注入统计
 */
export function runInjectionPipeline(
  session: SkillSession,
  input: PipelineInput,
): PipelineOutput {
  const details: PipelineOutput['details'] = {
    training: { injected: false, tokens: 0 },
    confirmation: { injected: false, tokens: 0 },
    gap: { injected: false, tokens: 0 },
  };

  let totalTokens = 0;

  // 1. GAP 分析 (before-l2, priority 100)
  if (input.gap) {
    const block = runGapAnalyzer(input.gap);
    if (block) {
      addInjection(session, block);
      details.gap = { injected: true, tokens: block.tokenEstimate };
      totalTokens += block.tokenEstimate;
    }
  }

  // 2. 确认状态 (before-l2, priority 200)
  if (input.confirmation) {
    const block = runConfirmationState(input.confirmation);
    if (block) {
      addInjection(session, block);
      details.confirmation = { injected: true, tokens: block.tokenEstimate };
      totalTokens += block.tokenEstimate;
    }
  }

  // 3. 训练评估 (after-l2, priority 300)
  if (input.training) {
    const block = runTrainingEvaluator(input.training);
    if (block) {
      addInjection(session, block);
      details.training = { injected: true, tokens: block.tokenEstimate };
      totalTokens += block.tokenEstimate;
    }
  }

  return {
    injectedCount: [details.training, details.confirmation, details.gap]
      .filter(d => d.injected).length,
    totalTokens,
    details,
  };
}

/**
 * 轻量版 — 仅运行确认引擎 (不确定是否需要训练评估/GAP 时使用)。
 */
export function injectConfirmationOnly(
  session: SkillSession,
  entries: ConfirmationEntry[],
  level: string,
): number {
  const block = runConfirmationState({ entries, level });
  if (block) {
    addInjection(session, block);
    return block.tokenEstimate;
  }
  return 0;
}

/**
 * 轻量版 — 仅运行 GAP 分析。
 */
export function injectGapOnly(
  session: SkillSession,
  userMessage: string,
  currentSyndromes: Syndrome[],
): number {
  const block = runGapAnalyzer({ userMessage, currentSyndromes });
  if (block) {
    addInjection(session, block);
    return block.tokenEstimate;
  }
  return 0;
}

// ─── 便捷函数：单次构建完整 prompt ────────────────────────────

/**
 * 一站式构建：创建会话 → 加载 L1+L2 → 运行注入管线 → 拼接最终的 system prompt。
 *
 * 适用于 chat-service 每次对话轮不需要维护 session 的场景。
 */
export interface OneShotInput {
  /** 教学加载上下文 */
  loadContext: import('@/assets/skills/skill-layers').SkillLoadContext;
  /** 会话 ID */
  sessionId: string;
  /** 注入管线输入 */
  pipelineInput?: PipelineInput;
  /** L1 层 skill 内容提供者 (默认从 SKILL_REGISTRY 读取) */
  l1ContentProvider?: (skillId: string) => string;
  /** L2 层 skill 内容提供者 (需要处理虚拟 skill) */
  l2ContentProvider?: (skillId: string) => string;
  /** 位置判断引导语 */
  positionGuidance?: string;
}

export function buildPromptOneShot(input: OneShotInput): {
  systemPrompt: string;
  tokenEstimate: number;
} {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { loadL1Skills, autoResolveL2, assembleContent } = require('./skill-lifecycle');

  const session = getSession(input.sessionId) ?? createSession(
    input.sessionId,
    input.loadContext.attitude,
    input.loadContext.phase,
  );

  // 加载 L1
  loadL1Skills(session, input.loadContext.attitude);

  // 加载 L2
  autoResolveL2(session, input.loadContext);

  // 运行注入管线
  if (input.pipelineInput) {
    runInjectionPipeline(session, input.pipelineInput);
  }

  // 拼装
  const assembled = assembleContent(session);
  const SEPARATOR = '\n\n---\n\n';
  const chunks: string[] = [];

  // L1
  for (const s of assembled.l1Skills) {
    if (input.l1ContentProvider) {
      chunks.push(input.l1ContentProvider(s.id));
    } else {
      chunks.push(s.content);
    }
  }

  // before-l2 注入
  for (const inj of assembled.injections) {
    if (inj.position === 'before-l2') {
      chunks.push(inj.content);
    }
  }

  // L2
  for (const s of assembled.l2Skills) {
    if (input.l2ContentProvider) {
      chunks.push(input.l2ContentProvider(s.id));
    } else {
      chunks.push(s.content);
    }
  }

  // after-l2 + end 注入
  for (const inj of assembled.injections) {
    if (inj.position === 'after-l2' || inj.position === 'end') {
      chunks.push(inj.content);
    }
  }

  // 位置判断引导语
  if (input.positionGuidance) {
    chunks.push(input.positionGuidance);
  }

  const systemPrompt = chunks.join(SEPARATOR);
  const tokenEstimate = estimateTokens(systemPrompt);

  if (__DEV__) {
    console.log(`[injector] one-shot built: ~${tokenEstimate} tokens`);
  }

  return { systemPrompt, tokenEstimate };
}

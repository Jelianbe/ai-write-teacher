/**
 * Skill 生命周期管理器
 *
 * 负责：
 *   1. 会话级 skill 加载状态跟踪
 *   2. Skill 加载/卸载/替换操作
 *   3. L2 模式切换 + 差异加载
 *   4. Token 预算实时核算
 *   5. 注入块管理 (代码引擎输出)
 *   6. Skill 热重载支持
 *
 * 与 skill-dispatcher.ts 协作：
 *   - dispatcher 调用 lifecycle API 加载/切换 skill
 *   - lifecycle 返回最终 token 统计和注入上下文
 *
 * 使用方式：
 *   const session = createSession('session-123');
 *   loadL1Skills(session, ctx);
 *   switchL2Mode(session, 'training');
 *   addInjection(session, { source: 'training-evaluator', content: '...' });
 *   const report = tokenReport(session);
 */

import { SKILL_REGISTRY } from '@/assets/skills';
import {
  L1_SKILL_IDS,
  L2_SKILL_MAP,
  resolveL2Mode,
  type L2Mode,
  type SkillLoadContext,
} from '@/assets/skills/skill-layers';
import type { AttitudeLevel } from '@/types/db';
import { TOKEN_ESTIMATE } from '@/config/shared-constants';

// ─── 类型 ────────────────────────────────────────────────────

/** 注入块来源 */
export type InjectionSource = 'training-evaluator' | 'confirmation-state' | 'gap-analyzer' | 'manual';

/** 注入到 system prompt 的代码计算块 */
export interface InjectionBlock {
  /** 来源引擎 */
  source: InjectionSource;
  /** 注入的文本内容 */
  content: string;
  /** token 估算 */
  tokenEstimate: number;
  /** 注入位置：before-L2 | after-L2 | end */
  position: 'before-l2' | 'after-l2' | 'end';
  /** 优先级 (数字越小越靠前) */
  priority: number;
}

/** 单个 skill 加载记录 */
interface SkillLoadRecord {
  skillId: string;
  loadedAt: number;
  tokenEstimate: number;
  /** 是否来自虚拟 skill (症候/技法索引) */
  isVirtual: boolean;
}

/** 会话级别状态 */
export interface SkillSession {
  sessionId: string;
  /** 当前加载的 L1 skill 记录 */
  l1Skills: SkillLoadRecord[];
  /** 当前加载的 L2 skill 记录 */
  l2Skills: SkillLoadRecord[];
  /** 当前 L2 模式 */
  l2Mode: L2Mode;
  /** 当前态度档位 */
  attitude: AttitudeLevel;
  /** 当前教学阶段 */
  phase: string;
  /** 注入块列表 */
  injections: InjectionBlock[];
  /** 会话创建时间 */
  createdAt: number;
  /** 最后更新时间 */
  updatedAt: number;
  /** 元数据 */
  metadata: Record<string, unknown>;
}

/** Token 核算报告 */
export interface TokenReport {
  l1Tokens: number;
  l2Tokens: number;
  injectionTokens: number;
  totalTokens: number;
  l1SkillCount: number;
  l2SkillCount: number;
  injectionCount: number;
  budget: { max: number; used: number; remaining: number; percentUsed: number };
}

/** 验证结果 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

// ─── 常量 ────────────────────────────────────────────────────

const DEFAULT_MAX_TOKENS: number = TOKEN_ESTIMATE.MAX_BUDGET;
const TOKEN_RATIO = TOKEN_ESTIMATE.CHAR_TO_TOKEN_RATIO; // 中文约 0.4 token/char

// ─── 会话管理 ────────────────────────────────────────────────

/** 内存中的会话 Map (生产环境可替换为 Redis/持久化) */
const sessions = new Map<string, SkillSession>();

/**
 * 创建新的 skill 会话。
 */
export function createSession(
  sessionId: string,
  attitude: AttitudeLevel = 'yuesheng',
  phase = 'P0_ENGAGE',
): SkillSession {
  const session: SkillSession = {
    sessionId,
    l1Skills: [],
    l2Skills: [],
    l2Mode: 'none',
    attitude,
    phase,
    injections: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    metadata: {},
  };
  sessions.set(sessionId, session);
  return session;
}

/**
 * 获取已有会话。不存在返回 undefined。
 */
export function getSession(sessionId: string): SkillSession | undefined {
  return sessions.get(sessionId);
}

/**
 * 获取或创建会话。
 */
export function getOrCreateSession(
  sessionId: string,
  attitude?: AttitudeLevel,
  phase?: string,
): SkillSession {
  return getSession(sessionId) ?? createSession(sessionId, attitude, phase);
}

/**
 * 销毁会话。
 */
export function destroySession(sessionId: string): boolean {
  return sessions.delete(sessionId);
}

// ─── L1 常驻层加载 ───────────────────────────────────────────

/**
 * 加载 L1 层所有常驻 skill + 态度档位。
 * 通常在会话初始化时调用一次。
 */
export function loadL1Skills(session: SkillSession, attitude: AttitudeLevel): SkillLoadRecord[] {
  session.attitude = attitude;
  session.l1Skills = [];

  const records: SkillLoadRecord[] = [];

  for (const skillId of L1_SKILL_IDS) {
    const skill = SKILL_REGISTRY[skillId];
    if (skill) {
      const record: SkillLoadRecord = {
        skillId,
        loadedAt: Date.now(),
        tokenEstimate: skill.meta.estimatedTokens,
        isVirtual: false,
      };
      session.l1Skills.push(record);
      records.push(record);
    }
  }

  // 态度档位 skill
  const attitudeKey = `attitude-${attitude}`;
  const attitudeSkill = SKILL_REGISTRY[attitudeKey];
  if (attitudeSkill) {
    const record: SkillLoadRecord = {
      skillId: attitudeKey,
      loadedAt: Date.now(),
      tokenEstimate: attitudeSkill.meta.estimatedTokens,
      isVirtual: false,
    };
    session.l1Skills.push(record);
    records.push(record);
  }

  session.updatedAt = Date.now();
  return records;
}

/**
 * 热切换态度档位 (L1 中的态度 skill 替换)。
 * 只卸载旧态度 skill、加载新态度 skill，其余 L1 不变。
 */
export function switchAttitude(session: SkillSession, newAttitude: AttitudeLevel): SkillLoadRecord | null {
  if (session.attitude === newAttitude) return null;

  const oldKey = `attitude-${session.attitude}`;
  const newKey = `attitude-${newAttitude}`;

  // 卸载旧态度 skill
  session.l1Skills = session.l1Skills.filter(s => s.skillId !== oldKey);

  // 加载新态度 skill
  const newSkill = SKILL_REGISTRY[newKey];
  if (newSkill) {
    const record: SkillLoadRecord = {
      skillId: newKey,
      loadedAt: Date.now(),
      tokenEstimate: newSkill.meta.estimatedTokens,
      isVirtual: false,
    };
    session.l1Skills.push(record);
    session.attitude = newAttitude;
    session.updatedAt = Date.now();
    return record;
  }

  session.attitude = newAttitude;
  session.updatedAt = Date.now();
  return null;
}

// ─── L2 按需层 ───────────────────────────────────────────────

/**
 * 切换到新的 L2 模式。
 * 比较新旧模式的 skill 列表，只卸载不需要的、加载新增的。
 *
 * 返回：{ added, removed } 表示本次变更的 skill 列表。
 */
export function switchL2Mode(
  session: SkillSession,
  newMode: L2Mode,
): { added: SkillLoadRecord[]; removed: SkillLoadRecord[] } {
  if (session.l2Mode === newMode) {
    return { added: [], removed: [] };
  }

  const oldSkillIds = new Set(session.l2Skills.map(s => s.skillId));
  const newSkillIds = L2_SKILL_MAP[newMode] ?? [];

  const removed: SkillLoadRecord[] = [];
  const added: SkillLoadRecord[] = [];

  // 找出需要移除的
  const newSet = new Set(newSkillIds);
  for (const record of session.l2Skills) {
    if (!newSet.has(record.skillId)) {
      removed.push(record);
    }
  }

  // 找出需要新增的
  for (const skillId of newSkillIds) {
    if (!oldSkillIds.has(skillId)) {
      // 虚拟 skill
      if (skillId === 'syndrome-diagnosis-index' || skillId === 'technique-library-index') {
        added.push({
          skillId,
          loadedAt: Date.now(),
          tokenEstimate: skillId === 'syndrome-diagnosis-index' ? 1800 : 900,
          isVirtual: true,
        });
        continue;
      }

      const skill = SKILL_REGISTRY[skillId];
      if (skill) {
        added.push({
          skillId,
          loadedAt: Date.now(),
          tokenEstimate: skill.meta.estimatedTokens,
          isVirtual: false,
        });
      }
    }
  }

  // 更新会话状态
  session.l2Skills = newSkillIds.map((skillId: string) => {
    const existing = session.l2Skills.find(s => s.skillId === skillId);
    if (existing) return existing;
    return added.find(a => a.skillId === skillId)!;
  }).filter(Boolean);

  session.l2Mode = newMode;
  session.updatedAt = Date.now();

  if (__DEV__) {
    console.log(
      `[lifecycle] L2 switch: ${session.l2Mode}→${newMode} | +${added.length} -${removed.length}`,
    );
  }

  return { added, removed };
}

/**
 * 基于 SkillLoadContext 自动决议并切换 L2 模式。
 */
export function autoResolveL2(
  session: SkillSession,
  ctx: SkillLoadContext,
): { added: SkillLoadRecord[]; removed: SkillLoadRecord[]; mode: L2Mode } {
  const newMode = resolveL2Mode(ctx);
  session.phase = ctx.phase;
  const diff = switchL2Mode(session, newMode);
  return { ...diff, mode: newMode };
}

// ─── 注入块管理 ───────────────────────────────────────────────

/**
 * 添加代码引擎注入块到会话。
 * 同 source 的旧注入块会被替换。
 */
export function addInjection(session: SkillSession, block: InjectionBlock): void {
  // 替换同 source 的旧块
  session.injections = session.injections.filter(i => i.source !== block.source);
  session.injections.push(block);
  // 按优先级排序
  session.injections.sort((a, b) => a.priority - b.priority);
  session.updatedAt = Date.now();
}

/**
 * 批量添加注入块。
 */
export function addInjections(session: SkillSession, blocks: InjectionBlock[]): void {
  for (const block of blocks) {
    addInjection(session, block);
  }
}

/**
 * 清除指定来源的注入块。
 */
export function clearInjections(session: SkillSession, source?: InjectionSource): void {
  if (source) {
    session.injections = session.injections.filter(i => i.source !== source);
  } else {
    session.injections = [];
  }
  session.updatedAt = Date.now();
}

/**
 * 按位置获取注入块。
 */
export function getInjectionsByPosition(
  session: SkillSession,
  position: InjectionBlock['position'],
): InjectionBlock[] {
  return session.injections.filter(i => i.position === position);
}

// ─── Token 核算 ──────────────────────────────────────────────

/**
 * 计算会话当前总 token 估算。
 */
export function tokenReport(session: SkillSession, maxTokens = DEFAULT_MAX_TOKENS): TokenReport {
  const l1Tokens = session.l1Skills.reduce((sum, s) => sum + s.tokenEstimate, 0);
  const l2Tokens = session.l2Skills.reduce((sum, s) => sum + s.tokenEstimate, 0);
  const injectionTokens = session.injections.reduce((sum, i) => sum + i.tokenEstimate, 0);
  const totalTokens = l1Tokens + l2Tokens + injectionTokens;

  return {
    l1Tokens,
    l2Tokens,
    injectionTokens,
    totalTokens,
    l1SkillCount: session.l1Skills.length,
    l2SkillCount: session.l2Skills.length,
    injectionCount: session.injections.length,
    budget: {
      max: maxTokens,
      used: totalTokens,
      remaining: Math.max(0, maxTokens - totalTokens),
      percentUsed: Math.round((totalTokens / maxTokens) * 100),
    },
  };
}

/**
 * 检查 token 预算是否超限。
 */
export function validateTokenBudget(
  session: SkillSession,
  maxTokens = DEFAULT_MAX_TOKENS,
  warnThreshold = 0.8,
): ValidationResult {
  const report = tokenReport(session, maxTokens);
  const errors: string[] = [];
  const warnings: string[] = [];

  if (report.totalTokens > maxTokens) {
    errors.push(
      `Token 超限: ${report.totalTokens}/${maxTokens} (${report.budget.percentUsed}%)`,
    );
  } else if (report.totalTokens > maxTokens * warnThreshold) {
    warnings.push(
      `Token 预算紧张: ${report.totalTokens}/${maxTokens} (${report.budget.percentUsed}%)`,
    );
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * 估算一段文本的 token 数。
 */
export function estimateTokens(text: string): number {
  return Math.round(text.length * TOKEN_RATIO);
}

// ─── Skill 热重载 ────────────────────────────────────────────

/**
 * 检查指定 skill 是否有更新 (比较 estimatedTokens，实际重载由调用方处理)。
 * 返回 true 表示需要重新加载。
 */
export function needsReload(
  session: SkillSession,
  skillId: string,
): boolean {
  const skill = SKILL_REGISTRY[skillId];
  if (!skill) return false;

  // 在 L1 或 L2 中查找
  const record =
    session.l1Skills.find(s => s.skillId === skillId) ??
    session.l2Skills.find(s => s.skillId === skillId);

  if (!record) return false;

  return record.tokenEstimate !== skill.meta.estimatedTokens;
}

/**
 * 强制重载单个 skill (更新 token 估算)。
 */
export function reloadSkill(
  session: SkillSession,
  skillId: string,
): boolean {
  const skill = SKILL_REGISTRY[skillId];
  if (!skill) return false;

  let found = false;

  // 更新 L1
  const l1Idx = session.l1Skills.findIndex(s => s.skillId === skillId);
  if (l1Idx >= 0) {
    session.l1Skills[l1Idx].tokenEstimate = skill.meta.estimatedTokens;
    session.l1Skills[l1Idx].loadedAt = Date.now();
    found = true;
  }

  // 更新 L2
  const l2Idx = session.l2Skills.findIndex(s => s.skillId === skillId);
  if (l2Idx >= 0) {
    session.l2Skills[l2Idx].tokenEstimate = skill.meta.estimatedTokens;
    session.l2Skills[l2Idx].loadedAt = Date.now();
    found = true;
  }

  if (found) {
    session.updatedAt = Date.now();
  }

  return found;
}

// ─── 依赖检查 ────────────────────────────────────────────────

/**
 * 检查当前加载的 skill 列表中是否包含所有必需项。
 */
export function validateRequiredSkills(
  session: SkillSession,
  requiredSkillIds: string[],
): ValidationResult {
  const loadedIds = new Set([
    ...session.l1Skills.map(s => s.skillId),
    ...session.l2Skills.map(s => s.skillId),
  ]);

  const missing = requiredSkillIds.filter(id => !loadedIds.has(id));

  return {
    valid: missing.length === 0,
    errors: missing.map(id => `必需 skill 未加载: ${id}`),
    warnings: [],
  };
}

// ─── 获取拼装后的全部内容 ────────────────────────────────────

/**
 * 从会话中获取所有 skill 正文 + 注入块的完整列表。
 * 返回 { l1Content, l2Content, injectionBlocks }，供 dispatcher 拼接。
 */
export interface AssembledContent {
  l1Skills: Array<{ id: string; content: string; isVirtual: boolean }>;
  l2Skills: Array<{ id: string; content: string; isVirtual: boolean }>;
  injections: InjectionBlock[];
}

const VIRTUAL_CONTENT_CACHE: Record<string, string> = {};

export function setVirtualContent(skillId: string, content: string): void {
  VIRTUAL_CONTENT_CACHE[skillId] = content;
}

export function assembleContent(session: SkillSession): AssembledContent {
  const l1Skills = session.l1Skills.map(record => {
    const skill = SKILL_REGISTRY[record.skillId];
    return {
      id: record.skillId,
      content: skill?.content ?? VIRTUAL_CONTENT_CACHE[record.skillId] ?? '',
      isVirtual: record.isVirtual,
    };
  }).filter(s => s.content); // 过滤空内容

  const l2Skills = session.l2Skills.map(record => {
    if (record.isVirtual) {
      return {
        id: record.skillId,
        content: VIRTUAL_CONTENT_CACHE[record.skillId] ?? `[虚拟 skill: ${record.skillId}]`,
        isVirtual: true,
      };
    }
    const skill = SKILL_REGISTRY[record.skillId];
    return {
      id: record.skillId,
      content: skill?.content ?? '',
      isVirtual: false,
    };
  }).filter(s => s.content);

  return {
    l1Skills,
    l2Skills,
    injections: session.injections,
  };
}

// ─── 调试 ────────────────────────────────────────────────────

/**
 * 打印当前会话加载状态 (仅 dev 环境)。
 */
export function debugSession(session: SkillSession): string {
  const report = tokenReport(session);
  const lines = [
    `[SkillSession] ${session.sessionId}`,
    `  Mode: ${session.l2Mode} | Attitude: ${session.attitude} | Phase: ${session.phase}`,
    `  L1 (${report.l1SkillCount}): ${session.l1Skills.map(s => s.skillId).join(', ')}`,
    `  L2 (${report.l2SkillCount}): ${session.l2Skills.map(s => s.skillId).join(', ')}`,
    `  Injections: ${report.injectionCount}`,
    `  Tokens: ${report.totalTokens} / ${report.budget.max} (${report.budget.percentUsed}%)`,
  ];
  return lines.join('\n');
}

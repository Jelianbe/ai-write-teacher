/**
 * Skill 三级加载分层配置（V3 编排版）
 *
 * 架构：
 *   L1 常驻（~12000 tokens）— 核心规则 + 态度档位，所有场景必加载
 *   L2 按需注入（~8000-11000 tokens/组）— 按教学语境切换，每次只加载一组
 *   L3 检索触发（~600 tokens/条）— 代码按需检索特定条目后注入
 *   注入管线（~200-800 tokens）— 代码引擎计算结果注入 prompt
 *
 * Token 优化效果（以 P2_PRACTICE_LOOP + yuesheng 为例）：
 *   改前 V0：~117000 tokens（全部 skill 一次性拼接）
 *   V2 三级加载：~26000 tokens（L1 + 一组 L2），节省 ~78%
 *   V3 编排版：~28000 tokens（L1 + L2 + 注入管线），比 V0 节省 ~76%
 *
 * 编排层新增：
 *   - skill-lifecycle.ts：会话管理 / L2 热切换 / Token 预算实时核算
 *   - context-injector.ts：代码引擎 → prompt 注入管线
 *   - skill-dispatcher.ts V3：buildSystemPromptV3（生命周期 + 注入 + 验证 hooks）
 */

import type { AttitudeLevel, TeachingPhase, TeachingSubphase } from '@/types/db';

// ─── L1 常驻层 ───────────────────────────────────────────────

/** L1 层：所有场景均加载的核心 skill（~12000 tokens 总计） */
export const L1_SKILL_IDS = [
  'core-iron-triangle',       // ~650 tokens
  'core-product-identity',    // ~500 tokens
  'teaching-strategy',        // ~3000 tokens
  'phase-mapper',             // ~1200 tokens
  'scenario-rules',           // ~2500 tokens
  'validation-rules',         // ~1500 tokens
  'teaching-modes',           // ~2200 tokens
  // + attitude-* (+~500 tokens) → 总计 ~12000
] as const;

export type L1SkillId = (typeof L1_SKILL_IDS)[number];

// ─── L2 按需层 ───────────────────────────────────────────────

/** L2 加载模式：决定注入哪组 skill */
export type L2Mode = 'beginner' | 'diagnosis' | 'training' | 'advanced' | 'outline' | 'none';

/** L2 各组 skill ID 映射 */
export const L2_SKILL_MAP: Record<L2Mode, string[]> = {
  none: [],
  beginner: [
    'beginner-path',
    'gap-detector',
    'coaching-rhythm',            // ~3500 tokens (P0会话节奏 + 从零构建引导)
    'narrative-design',           // ~3800 tokens (世界观 + 角色构建方法论)
    'plot-design',                // ~3400 tokens (情节与结构设计方法论)
    'writer-psychology',          // ~3200 tokens (新手心理支持：完美主义瘫痪、空白页恐惧)
  ],
  diagnosis: [
    'syndrome-diagnosis-index',   // 仅症候索引+通用规则 (~1800 tokens)
    'coaching-actions',           // ~2200 tokens
    'coaching-rhythm',            // ~3500 tokens (P1暴露问题 + Layer 2认知桥接)
    'narrative-design',           // ~3800 tokens (P1世界/角色构建深化)
    'plot-design',                // ~3400 tokens (P1情节/结构设计深化)
    'reader-awareness',           // ~2200 tokens (读者意识/受众视角)
    'genre-guide',                // ~3500 tokens (体裁感知诊断调整)
    'writing-style',              // ~2800 tokens (正向风格识别，与症候诊断互补)
    'diagnosis-confirmation',     // ~700 tokens (↓ from 1800, FSM code-fied)
    'feedback-cognition',         // ~900 tokens
    'reference-drawer',           // ~800 tokens
  ],
  training: [
    'technique-library-index',    // 仅技法索引+映射表 (~900 tokens)
    'training-loop',              // ~3500 tokens
    'training-templates',         // ~1500 tokens
    'training-evaluation',        // ~1800 tokens
    'text-surgery',               // ~1600 tokens (← 新增：用户文本手术规则)
    'effect-tags',                // ~1200 tokens (← 新增：效果标签→技法)
    'demonstration',              // ~2400 tokens
    'comparison',                 // ~2600 tokens
    'reference-drawer',           // ~800 tokens
    'revision-methodology',       // ~2600 tokens (章级修改/修订方法论)
    'reader-awareness',           // ~2200 tokens (训练中的读者视角)
    'writer-psychology',          // ~3200 tokens (训练疲劳、比较焦虑、反馈恐惧)
  ],
  advanced: [
    'advanced-phases',           // ~4200 tokens (P3/P4/P5 完整指引)
    'training-loop',             // ~3500 tokens (训练执行框架)
    'coaching-actions',          // ~3900 tokens (教学动作 → P3 专项训练)
    'revision-methodology',      // ~2600 tokens (深度修订)
    'reader-awareness',          // ~2200 tokens (P4复盘/P5共读中的读者视角)
    'writing-style',             // ~2800 tokens (P3/P4 风格深化)
    'genre-guide',               // ~3500 tokens (P3 体裁专项突破)
    'reference-drawer',          // ~800 tokens
  ],
  outline: [
    'plot-design',               // ~3400 tokens (情节与结构设计方法论)
    'narrative-design',          // ~3800 tokens (世界观 + 角色构建方法论)
    'outline-diagnosis',         // ~4200 tokens (大纲结构诊断)
    'coaching-actions',          // ~2200 tokens (A005阶段拆分 / A001缩小范围)
    'reader-awareness',          // ~2200 tokens (读者视角)
  ],
};

// ─── L2 决议逻辑 ─────────────────────────────────────────────

export interface SkillLoadContext {
  phase: TeachingPhase;
  attitude: AttitudeLevel;
  subphase?: TeachingSubphase;
  isBeginner?: boolean;
  /** 是否为大纲规划语境（从 apps.tsx 跳转或关键词检测触发） */
  isOutlineContext?: boolean;
}

/**
 * 根据教学语境决议应加载的 L2 组。
 *
 * 规则优先级：
 *   1. P0/P1 + 零基础学员 → beginner
 *   2. P2+ DIAGNOSIS 子阶段 → diagnosis
 *   3. P2+ PRACTICE/FEEDBACK 子阶段 → training
 *   4. P3/P4 进阶阶段 → advanced（如果非零基础）
 *   5. 无法决议 → none（不加载 L2）
 */
export function resolveL2Mode(ctx: SkillLoadContext): L2Mode {
  const { phase, subphase, isBeginner, isOutlineContext } = ctx;

  // 规则0：大纲语境优先（在任何阶段都可触发）
  if (isOutlineContext) return 'outline';

  // 规则1：零基础优先（P0-P2 均可加载 beginner path）
  if (isBeginner && (phase === 'P0_ENGAGE' || phase === 'P1_WORLD' || phase === 'P2_PRACTICE_LOOP')) {
    return 'beginner';
  }

  // 规则2-3：P2 按子阶段拆分（核心优化点）
  if (phase === 'P2_PRACTICE_LOOP') {
    if (!subphase || subphase === 'DIAGNOSIS') {
      return 'diagnosis';
    }
    if (subphase === 'PRACTICE' || subphase === 'FEEDBACK') {
      return 'training';
    }
  }

  // P1 无子阶段概念，按诊断模式加载
  if (phase === 'P1_WORLD') {
    return 'diagnosis';
  }

  // 规则4：进阶阶段
  if (phase === 'P3_TRAINING' || phase === 'P4_REVIEW') {
    if (isBeginner) return 'beginner';
    return 'advanced';
  }

  // P0：不加载 L2
  return 'none';
}

// ─── L3 检索层 ───────────────────────────────────────────────

/** 症候 ID 列表（P003-P021，H001/H002 已合并至 P013） */
export const SYNDROME_IDS = [
  'P003', 'P004', 'P005', 'P006', 'P007',
  'P008', 'P009', 'P010', 'P011', 'P012', 'P013',
  'P014', 'P015', 'P016', 'P017', 'P018', 'P019', 'P020', 'P021',
] as const;

export type SyndromeId = (typeof SYNDROME_IDS)[number];

/** 技法 ID 列表（T001-T031） */
export const TECHNIQUE_IDS = [
  'T001', 'T002', 'T003', 'T004', 'T005',
  'T006', 'T007', 'T008', 'T009', 'T010',
  'T011', 'T012', 'T013', 'T014', 'T015',
  'T016', 'T017', 'T018', 'T019', 'T020',
  'T021', 'T022', 'T023', 'T024', 'T025',
  'T026', 'T027', 'T028', 'T029', 'T030', 'T031',
] as const;

export type TechniqueId = (typeof TECHNIQUE_IDS)[number];

/** L3 检索上下文：驱动按需检索特定症候/技法详细内容 */
export interface L3RetrievalContext {
  /** 当前活跃/锁定的症候 ID 列表（用于检索对应技法） */
  activeSyndromeIds?: SyndromeId[];
  /** 当前训练聚焦的技法 ID（用于检索完整技法内容） */
  focusedTechniqueIds?: TechniqueId[];
}

/** L3 检索结果 */
export interface L3RetrievalResult {
  /** 症候详情文本（用于追加到 system prompt） */
  syndromeDetails?: string;
  /** 技法详情文本 */
  techniqueDetails?: string;
}

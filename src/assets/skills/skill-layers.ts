/**
 * Skill 三级加载分层配置
 *
 * 架构：
 *   L1 常驻（~10000 tokens 实测）— 核心规则 + 态度档位，所有场景必加载
 *   L2 按需注入（~8000-11000 tokens/组）— 按教学语境切换，每次只加载一组
 *   L3 检索触发（~600 tokens/条）— 代码按需检索特定条目后注入
 *   注入管线（~200-800 tokens）— 代码引擎计算结果注入 prompt
 *
 * Token 优化效果（以 P2_PRACTICE_LOOP + yuesheng 为例）：
 *   改前 V0：~117000 tokens（全部 skill 一次性拼接）
 *   V2 三级加载：~26000 tokens（L1 + 一组 L2），节省 ~78%
 *   V3（本版）：L2 症候知识按 index+L3 拆分后进一步下降（training 组 ~10K）
 *
 * 编排层组件：
 *   - skill-lifecycle.ts：会话管理 / L2 热切换 / Token 预算实时核算
 *   - context-injector.ts：代码引擎 → prompt 注入管线
 *   - skill-dispatcher.ts：V2 三级加载（生产路径）+ V1 旧版兼容（仅测试用）
 *   T-010: V3 buildSystemPromptV3 已移除（零调用方死代码）
 */

import type { AttitudeLevel, TeachingPhase, TeachingSubphase } from '@/types/db';

// ─── L1 常驻层 ───────────────────────────────────────────────

/** L1 层：所有场景均加载的核心 skill（~10000 tokens 实测总计） */
export const L1_SKILL_IDS = [
  'core-iron-triangle',       // ~400 tokens
  'core-product-identity',    // ~630 tokens
  'writing-anchors',          // ~410 tokens (P4 批 5 新增)
  'teaching-strategy',        // ~4400 tokens
  'phase-mapper',             // ~100 tokens
  'scenario-rules',           // ~560 tokens
  'validation-rules',         // ~780 tokens
  'teaching-modes',           // ~1600 tokens
  // + attitude-* (+~1100 tokens) → 总计 ~9980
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
    'narrative-design',           // ~4200 tokens (世界观 + 角色构建方法论 + 卡片系统连接)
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
  ],
  training: [
    'technique-library-index',    // 仅技法索引+映射表 (~900 tokens)
    'training-loop',              // ~180 tokens
    'training-templates',         // V2 时替换为 training-templates-index（~1500 tokens 索引，完整知识走 L3）
    'training-evaluation',        // ~80 tokens
    'text-surgery',               // ~1250 tokens
    'coaching-actions',           // ~1400 tokens (V2: 教学动作方法目录，诊断侧 suggested_actions 的执行指引)
    'demonstration',              // ~470 tokens
    'comparison',                 // ~540 tokens
    'revision-methodology',       // ~1970 tokens (章级修改/修订方法论)
    'reader-awareness',           // ~1930 tokens (训练中的读者视角)
    'writer-psychology',          // ~2690 tokens (训练疲劳、比较焦虑、反馈恐惧)
  ],
  advanced: [
    'advanced-phases',           // ~4200 tokens (P3/P4/P5 完整指引)
    'training-loop',             // ~3500 tokens (训练执行框架)
    'coaching-actions',          // ~3900 tokens (教学动作 → P3 专项训练)
    'revision-methodology',      // ~2600 tokens (深度修订)
    'reader-awareness',          // ~2200 tokens (P4复盘/P5共读中的读者视角)
    'writing-style',             // ~2800 tokens (P3/P4 风格深化)
    'genre-guide',               // ~3500 tokens (P3 体裁专项突破)
  ],
  outline: [
    'plot-design',               // ~3400 tokens (情节与结构设计方法论)
    'narrative-design',          // ~3800 tokens (世界观 + 角色构建方法论)
    'outline-diagnosis',         // ~4200 tokens (大纲结构诊断)
    'coaching-actions',          // ~2200 tokens (A005阶段拆分 / A001缩小范围)
    'reader-awareness',          // ~2200 tokens (读者视角)
  ],
};

// ─── V2 试点开关 ─────────────────────────────────────────────

/**
 * 训练系统 V2 试点开关。
 *
 * 当为 true 时，training/diagnosis 模式下与训练相关的 v1 skill 会被替换为 v2 版本：
 *   - training-loop        → training-loop-v2
 *   - training-templates   → training-templates-index（索引；完整知识由 L3 按焦点检索）
 *   - training-evaluation  → training-evaluation-v2
 *   - text-surgery         → text-surgery-v2
 *   - coaching-actions     → coaching-actions-v2（diagnosis 模式也会替换）
 *
 * V2 设计理念：用领域知识和教学原则替代固定话术与流水线脚本，解放 AI 自主判断能力。
 * 试点范围：先验证 P001（情绪标签化），通过后逐条迁移其他症候。
 *
 * 切换方式：修改此常量即可。无需改动其他文件——getL2SkillIds() 会自动应用。
 */
export const USE_TRAINING_V2_PILOT = true;

/** V1 → V2 skill ID 映射表 */
const V2_SKILL_REPLACEMENTS: Record<string, string> = {
  'training-loop': 'training-loop-v2',
  'training-templates': 'training-templates-index',
  'training-evaluation': 'training-evaluation-v2',
  'text-surgery': 'text-surgery-v2',
  'coaching-actions': 'coaching-actions-v2',
};

/**
 * 获取指定 L2 模式下的 skill ID 列表。
 *
 * 当 USE_TRAINING_V2_PILOT 为 true 时，将 v1 训练相关 skill 替换为 v2 版本。
 * 这是 skill-dispatcher 和 skill-lifecycle 获取 L2 skill 列表的唯一入口。
 */
export function getL2SkillIds(mode: L2Mode): string[] {
  const baseIds = L2_SKILL_MAP[mode] ?? [];
  if (!USE_TRAINING_V2_PILOT) {
    return baseIds;
  }
  return baseIds.map(id => V2_SKILL_REPLACEMENTS[id] ?? id);
}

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

/** 症候 ID 列表（P001-P019，A1 编号重排后；H001/H002 已合并至 P011） */
export const SYNDROME_IDS = [
  'P001', 'P002', 'P003', 'P004', 'P005',
  'P006', 'P007', 'P008', 'P009', 'P010', 'P011',
  'P012', 'P013', 'P014', 'P015', 'P016', 'P017', 'P018', 'P019',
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

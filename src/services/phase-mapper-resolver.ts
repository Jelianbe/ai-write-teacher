/**
 * DESIGN-002 B3a: phase-mapper 决策矩阵代码侧落地
 *
 * 真源：src/assets/skills/phase-mapper.ts L40-62（4 条决策规则）
 *
 * 职责：在 chat-service 调用 updatePhase / updateBeginnerLevel 落库前，
 * 对 AI 输出的迁移信号进行互斥校验，防止冲突信号被同时写入
 * （如 N0_ENGAGE + P2_PRACTICE_LOOP 同时写入违反规则1）。
 *
 * 4 条规则（与 skill 真源对齐）：
 * - 规则1（N0-N2 P 系虚拟挂起）：effectivePhase=null，忽略 suggested_phase
 * - 规则2（N3-N4 切换到 P 系）：effectivePhase=suggestedPhase
 * - 规则3（系统 phase 降级特例）：N3+P1→P2；N2+P3→拒绝 P3，锁 N2
 * - 规则4（默认回退）：currentBeginnerLevel=null 时按 N3 处理（仅用于分支选择）
 *
 * 关键解释（解决 spec 歧义，保留现有测试）：
 * 规则3 的 N3/N2 检查使用 resolverBeginnerLevel（即 currentBeginnerLevel
 * 或经 Step 1 处理后的值），**不**使用规则4 默认的 N3。
 * 这保证 "currentBeginnerLevel=null + suggestedPhase=P1" 走规则2 而非规则3
 * （N3 是规则4 的"软"默认，仅用于分支选择；规则3 是"强"变换，要求显式 N3）。
 *
 * 与 skill 真源对齐：
 * - phase-mapper.ts L42-46（规则1）→ Step 2 N0/N1/N2 分支
 * - phase-mapper.ts L48-53（规则2）→ Step 2 N3/N4 分支
 * - phase-mapper.ts L55-58（规则3）→ Step 2 规则3 特例
 * - phase-mapper.ts L60-62（规则4）→ Step 1 currentBeginnerLevel=null 处理
 */
import type { TeachingPhase, BeginnerLevel } from '../types/db';

/** resolver 输入 */
export interface PhaseMapperInput {
  /**
   * 当前 teaching_state.current_phase（NULL 视为未知）。
   * 当前实现未参与决策（仅 N 系决定 phase 处理），预留扩展位。
   */
  currentPhase: TeachingPhase | null;
  /**
   * 当前 teaching_state.beginner_level。
   * NULL 视为未知，规则4 默认按 N3 处理仅用于分支选择（不写 DB）。
   */
  currentBeginnerLevel: BeginnerLevel | null;
  /** AI 本轮输出的 suggested_phase（可能为 undefined） */
  suggestedPhase?: TeachingPhase;
  /** AI 本轮输出的 suggested_beginner_level（可能为 undefined） */
  suggestedBeginnerLevel?: BeginnerLevel;
  /**
   * B3c-2：连续训练失败次数（从 teaching_history TrainingRecord 计算）。
   * 当 currentBeginnerLevel=N3 且此值 >= 3 时，允许 N3→N2 降级。
   * 默认 0（未传入或无训练数据时）。
   */
  consecutiveFailedTrainings?: number;
}

/** resolver 输出 */
export interface PhaseMapperOutput {
  /** 实际应写入的 phase（null 表示不更新） */
  effectivePhase: TeachingPhase | null;
  /** 实际应写入的 beginner_level（null 表示不更新） */
  effectiveBeginnerLevel: BeginnerLevel | null;
  /** 被 resolver 忽略的 AI 输出字段（用于 log 审计） */
  ignoredFields: Array<'suggested_phase' | 'suggested_beginner_level'>;
  /** 决策原因（用于 log） */
  reason: string;
  /** 命中的规则编号（1/2/3/4） */
  appliedRule: 1 | 2 | 3 | 4;
}

/** N 系单向递进顺序（N0→N1→N2→N3→N4） */
const BEGINNER_ORDER: BeginnerLevel[] = [
  'N0_ENGAGE',
  'N1_ELEMENTS',
  'N2_SCENE',
  'N3_DIAGNOSE',
  'N4_INDEPENDENT',
];

/**
 * 校验 N 系单向递进。
 *
 * 单向递进矩阵（§3.4）：
 * - 同级（B5: N1→N1）合法
 * - 前进 1 步（B1: N0→N1, B4: N3→N4）合法
 * - 跳跃（B2: N0→N3）非法
 * - 降级（B3: N2→N1）非法（N3→N2 降级属 3c 范畴，本批次一律拒绝）
 *
 * @param from 当前 beginner_level（非 null）
 * @param to AI 建议的 beginner_level
 * @returns true=合法推进, false=跳跃或降级
 */
function isValidProgression(from: BeginnerLevel, to: BeginnerLevel): boolean {
  const fromIdx = BEGINNER_ORDER.indexOf(from);
  const toIdx = BEGINNER_ORDER.indexOf(to);
  return toIdx === fromIdx || toIdx === fromIdx + 1;
}

/**
 * 按 phase-mapper.ts skill 的 4 条决策规则，对 AI 输出的迁移信号进行代码侧校验。
 *
 * 规则真源：src/assets/skills/phase-mapper.ts L40-62
 *
 * 决策流程（§3.3）：
 * - Step 1: 确定 resolverBeginnerLevel（用于规则3 检查）+
 *           outputBeginnerLevel（用于 DB 写入）+ decisionBeginnerLevel（用于分支选择，应用规则4 默认）
 * - Step 2: 按规则3 特例 → 规则1/2 分支 决定 effectivePhase
 * - Step 3: 无迁移信号时返回规则4 默认（appliedRule=4）
 */
export function resolvePhaseMapper(input: PhaseMapperInput): PhaseMapperOutput {
  const {
    currentBeginnerLevel,
    suggestedPhase,
    suggestedBeginnerLevel,
    consecutiveFailedTrainings = 0,
  } = input;

  const ignoredFields: Array<'suggested_phase' | 'suggested_beginner_level'> = [];

  // ============ Step 1: 确定生效的 beginner_level ============

  // resolverBeginnerLevel: 用于规则3 特例检查（不应用规则4 默认）
  // outputBeginnerLevel: 实际写入 DB 的值（null = 不写）
  let resolverBeginnerLevel: BeginnerLevel | null;
  let outputBeginnerLevel: BeginnerLevel | null;

  if (suggestedBeginnerLevel !== undefined) {
    if (currentBeginnerLevel === null) {
      // B6: 首次激活（currentBeginnerLevel=null + suggested 提供），接受任意 suggested
      resolverBeginnerLevel = suggestedBeginnerLevel;
      outputBeginnerLevel = suggestedBeginnerLevel;
    } else {
      const valid = isValidProgression(currentBeginnerLevel, suggestedBeginnerLevel);
      if (valid) {
        // 合法推进（含同级 B5）
        resolverBeginnerLevel = suggestedBeginnerLevel;
        outputBeginnerLevel = suggestedBeginnerLevel;
      } else {
        // 跳跃（B2）或降级（B3）：拒绝，保持 current（写 current 以锁定）
        resolverBeginnerLevel = currentBeginnerLevel;
        outputBeginnerLevel = currentBeginnerLevel;
        ignoredFields.push('suggested_beginner_level');
      }
    }
  } else {
    // 未提供 suggested：resolverBeginnerLevel 取 current（可能为 null）
    // outputBeginnerLevel 默认 null（不写 DB），除非规则3 N2+P3 锁定 N2
    resolverBeginnerLevel = currentBeginnerLevel;
    outputBeginnerLevel = null;
  }

  // decisionBeginnerLevel: 用于规则1/2 分支选择（应用规则4 默认 N3）
  const decisionBeginnerLevel: BeginnerLevel =
    resolverBeginnerLevel ?? 'N3_DIAGNOSE';

  // B3c-2: N3 降级触发检查
  // 当 currentBeginnerLevel=N3 + consecutiveFailedTrainings >= 3 + AI 未输出 suggestedBeginnerLevel 时，
  // 自动降级到 N2（系统主动降级，不依赖 AI 输出）
  const N3_DOWNGRADE_THRESHOLD = 3;
  if (
    currentBeginnerLevel === 'N3_DIAGNOSE' &&
    consecutiveFailedTrainings >= N3_DOWNGRADE_THRESHOLD &&
    suggestedBeginnerLevel === undefined
  ) {
    return {
      effectivePhase: null,
      effectiveBeginnerLevel: 'N2_SCENE',
      ignoredFields: [],
      reason: `B3c-2：N3 连续 ${consecutiveFailedTrainings} 次训练失败，自动降级到 N2`,
      appliedRule: 4,
    };
  }

  // ============ Step 2: 决定 phase ============

  // 规则4: 无任何迁移信号（suggestedPhase 和 suggestedBeginnerLevel 都未提供）
  if (suggestedPhase === undefined && suggestedBeginnerLevel === undefined) {
    return {
      effectivePhase: null,
      effectiveBeginnerLevel: null,
      ignoredFields: [],
      reason: '无迁移信号',
      appliedRule: 4,
    };
  }

  // 规则3 特例：检查 resolverBeginnerLevel（不应用规则4 默认）
  // 关键解释：当 currentBeginnerLevel=null 且未提供 suggested 时，
  // resolverBeginnerLevel=null，规则3 不触发
  // （规则4 默认 N3 仅用于分支选择，不触发"强"变换）
  if (resolverBeginnerLevel === 'N3_DIAGNOSE' && suggestedPhase === 'P1_WORLD') {
    // phase-mapper.ts L57: N3 + P1 → 使用 P（按 P2 处理）
    return {
      effectivePhase: 'P2_PRACTICE_LOOP',
      effectiveBeginnerLevel: outputBeginnerLevel,
      ignoredFields,
      reason: '规则3：N3+P1 降级到 P2（P1 世界观对 N3 学员太浅）',
      appliedRule: 3,
    };
  }
  if (resolverBeginnerLevel === 'N2_SCENE' && suggestedPhase === 'P3_TRAINING') {
    // phase-mapper.ts L58: N2 + P3 → 使用 N（拒绝 P3 落库，降级到 N2 生成式练习）
    return {
      effectivePhase: null,
      effectiveBeginnerLevel: 'N2_SCENE', // 锁定 N2（拒绝 P3 落库）
      ignoredFields: ['suggested_phase', ...ignoredFields],
      reason: '规则3：N2+P3 拒绝 P3 落库（N2 学员还不会自己练）',
      appliedRule: 3,
    };
  }

  // 规则1: N0/N1/N2 P 系虚拟挂起
  if (
    decisionBeginnerLevel === 'N0_ENGAGE' ||
    decisionBeginnerLevel === 'N1_ELEMENTS' ||
    decisionBeginnerLevel === 'N2_SCENE'
  ) {
    if (suggestedPhase !== undefined) {
      ignoredFields.push('suggested_phase');
    }
    return {
      effectivePhase: null,
      effectiveBeginnerLevel: outputBeginnerLevel,
      ignoredFields,
      reason: `规则1：${decisionBeginnerLevel} 阶段 P 系虚拟挂起`,
      appliedRule: 1,
    };
  }

  // 规则2: N3/N4 切换到 P 系
  if (suggestedPhase !== undefined) {
    return {
      effectivePhase: suggestedPhase,
      effectiveBeginnerLevel: outputBeginnerLevel,
      ignoredFields,
      reason: `规则2：${decisionBeginnerLevel} 接受 suggested_phase=${suggestedPhase}`,
      appliedRule: 2,
    };
  }
  return {
    effectivePhase: null,
    effectiveBeginnerLevel: outputBeginnerLevel,
    ignoredFields,
    reason: `规则2：${decisionBeginnerLevel} 维持当前 phase`,
    appliedRule: 2,
  };
}

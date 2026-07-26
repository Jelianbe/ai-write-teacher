/**
 * P2-v3 B4: 教学焦点激活的状态校验门控
 *
 * 设计文档参考：
 * - 5.4.2 Fallback 优先级表
 * - 5.7 6 项状态校验门控
 * - 5.7.2 训练中冲突解决规则
 * - 5.7.3 频繁切换检测
 * - 5.7.6 "训练中"判定标准（复用 skill-layers.ts:135 逻辑）
 *
 * 职责：AI 建议 focus ≠ 自动生效，需通过 6 项校验后激活；
 * 校验失败时按 5.4.2 优先级表选 fallback。
 */
import type { TeachingSubphase, ConfirmationStatus, Severity } from '../types/db';

/** 频繁切换检测阈值（5.7.3：连续 N 轮换不同 ID） */
export const FOCUS_SWITCH_THRESHOLD = 3;

export interface ResolveFocusInput {
  problems: Array<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    confirmation_status: ConfirmationStatus;
    status: 'active' | 'resolved';
    confirmed_at?: number | null;
  }>;
  /** AI 上一轮诊断输出的 current_teaching_focus_id */
  aiSuggestedFocusId: string | null;
  /** 从当前轮用户消息解析的 focus 切换意图（匹配的症候 ID） */
  userFocusOverride: string | null;
  /** teaching_state.current_subphase，用于训练中判定 */
  subphase: TeachingSubphase | undefined;
  /** 最近 N 条诊断的 focus 历史（按 timestamp DESC，[0] 为最近一轮） */
  focusHistory: Array<{ focus_id: string; timestamp: number }>;
}

export interface ResolveFocusOutput {
  activatedFocusId: string | null;
  source: 'ai_suggested' | 'user_override' | 'fallback' | 'none';
  reason: string;
  /** 拒绝/降级理由，注入提示给 AI（非空时 chat-service 会追加 system message） */
  rejectReason?: string;
}

/**
 * 判定是否处于训练中（5.7.6）。
 * 复用 skill-layers.ts:135 的逻辑：subphase === 'PRACTICE' || 'FEEDBACK'。
 */
export function isInTraining(subphase: TeachingSubphase | undefined): boolean {
  return subphase === 'PRACTICE' || subphase === 'FEEDBACK';
}

const SEVERITY_RANK: Record<Severity, number> = { L3: 3, L2: 2, L1: 1 };

/**
 * Fallback 优先级表（5.4.2）。
 * rejected / ignored / resolved 症候永远不进入候选池。
 *
 * @returns { id, reason } id 为 null 表示无可用候选
 */
function selectFallback(
  problems: ResolveFocusInput['problems'],
): { id: string | null; reason: string } {
  if (problems.length === 0) {
    return { id: null, reason: '活跃症候列表为空，不注入 L3' };
  }

  // 候选池：排除 rejected / ignored / resolved
  const candidates = problems.filter(
    (p) =>
      p.status === 'active' &&
      p.confirmation_status !== 'rejected' &&
      p.confirmation_status !== 'ignored',
  );
  if (candidates.length === 0) {
    return { id: null, reason: '无可用 active 症候（全部 rejected/ignored/resolved），不注入 L3' };
  }

  // 优先级 1：confirmed + active，按 severity DESC, confirmed_at DESC
  const confirmed = candidates.filter((p) => p.confirmation_status === 'confirmed');
  if (confirmed.length > 0) {
    confirmed.sort((a, b) => {
      const sv = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      if (sv !== 0) return sv;
      return (b.confirmed_at ?? 0) - (a.confirmed_at ?? 0);
    });
    const picked = confirmed[0];
    return {
      id: picked.syndrome_id,
      reason: `fallback 优先级 1（confirmed + active）：选 ${picked.syndrome_id}（severity=${picked.severity}）`,
    };
  }

  // 优先级 2：suspected + active，按 severity DESC
  // 注：listActiveProblems 不返回 created_at，同 severity 时维持 DB 返回顺序
  const suspected = candidates.filter((p) => p.confirmation_status === 'suspected');
  if (suspected.length > 0) {
    suspected.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
    const picked = suspected[0];
    return {
      id: picked.syndrome_id,
      reason: `fallback 优先级 2（suspected + active）：选 ${picked.syndrome_id}（severity=${picked.severity}）`,
    };
  }

  // 优先级 3：任意 active（排除 rejected/ignored），按 severity DESC
  candidates.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  const picked = candidates[0];
  return {
    id: picked.syndrome_id,
    reason: `fallback 优先级 3（active）：选 ${picked.syndrome_id}（severity=${picked.severity}）`,
  };
}

/**
 * 频繁切换检测（5.7.3）。
 * 若最近 N 轮 focus_id 互不相同（且都有值），且 candidate 与最近一轮不同，判定为频繁切换。
 */
function isFrequentSwitching(
  candidateFocusId: string,
  focusHistory: Array<{ focus_id: string }>,
): boolean {
  if (focusHistory.length < FOCUS_SWITCH_THRESHOLD) return false;

  const recent = focusHistory.slice(0, FOCUS_SWITCH_THRESHOLD);

  // candidate 与最近一轮相同 → 不是切换，不触发
  if (candidateFocusId === recent[0].focus_id) return false;

  // 最近 N 轮 focus_id 互不相同
  const ids = recent.map((h) => h.focus_id);
  const uniqueIds = new Set(ids);
  return ids.length === uniqueIds.size;
}

/**
 * 6 项状态校验门控 + fallback 优先级表。
 *
 * 校验顺序（5.7.1）：
 * 1. 在池中
 * 2. 非 rejected
 * 3. 非 resolved
 * 4. 用户切换（5.7.2 冲突解决）
 * 5. 训练中（5.7.2 冲突解决）
 * 6. 频繁切换（5.7.3 降级）
 */
export function resolveTeachingFocus(input: ResolveFocusInput): ResolveFocusOutput {
  const { problems, aiSuggestedFocusId, userFocusOverride, subphase, focusHistory } = input;

  const training = isInTraining(subphase);
  const previousFocusId = focusHistory[0]?.focus_id ?? null;
  const hasUserOverride = userFocusOverride !== null;

  // 确定候选 focus：用户切换优先（5.7.2）
  const candidateFocusId = hasUserOverride ? userFocusOverride : aiSuggestedFocusId;

  // 无候选 → fallback
  if (!candidateFocusId) {
    const fb = selectFallback(problems);
    return {
      activatedFocusId: fb.id,
      source: fb.id ? 'fallback' : 'none',
      reason: fb.reason,
    };
  }

  const candidateProblem = problems.find((p) => p.syndrome_id === candidateFocusId);

  // 校验 1：在池中
  if (!candidateProblem) {
    // 训练中 + 用户切换 + 不在池中 → 拒绝，维持原 focus（5.7.2 第 2 行）
    if (training && hasUserOverride && previousFocusId) {
      const prev = problems.find((p) => p.syndrome_id === previousFocusId);
      if (prev && prev.confirmation_status !== 'rejected' && prev.status !== 'resolved') {
        return {
          activatedFocusId: previousFocusId,
          source: 'ai_suggested',
          reason: `训练中用户切换 ${candidateFocusId} 不在池中，维持原 focus ${previousFocusId}`,
          rejectReason: `学员想切换到 ${candidateFocusId}，但该问题不在当前症候池。建议告知学员当前可用的症候。`,
        };
      }
    }
    const fb = selectFallback(problems);
    return {
      activatedFocusId: fb.id,
      source: fb.id ? 'fallback' : 'none',
      reason: `候选 focus ${candidateFocusId} 不在 active_problem 池中。${fb.reason}`,
    };
  }

  // 校验 2：非 rejected
  if (candidateProblem.confirmation_status === 'rejected') {
    const fb = selectFallback(problems);
    return {
      activatedFocusId: fb.id,
      source: fb.id ? 'fallback' : 'none',
      reason: `候选 focus ${candidateFocusId} 已被 rejected。${fb.reason}`,
    };
  }

  // 校验 3：非 resolved
  if (candidateProblem.status === 'resolved') {
    // 训练中 + 用户切换 + 已 resolved → 拒绝，维持原 focus（5.7.2 第 2 行）
    if (training && hasUserOverride && previousFocusId) {
      const prev = problems.find((p) => p.syndrome_id === previousFocusId);
      if (prev && prev.confirmation_status !== 'rejected' && prev.status !== 'resolved') {
        return {
          activatedFocusId: previousFocusId,
          source: 'ai_suggested',
          reason: `训练中用户切换 ${candidateFocusId} 已 resolved，维持原 focus ${previousFocusId}`,
          rejectReason: `学员想切换到 ${candidateProblem.syndrome_name}（${candidateFocusId}），但该问题已解决。建议告知学员。`,
        };
      }
    }
    const fb = selectFallback(problems);
    return {
      activatedFocusId: fb.id,
      source: fb.id ? 'fallback' : 'none',
      reason: `候选 focus ${candidateFocusId} 已 resolved。${fb.reason}`,
    };
  }

  // 校验 1-3 通过，candidate 有效

  // 校验 4 + 5：训练中冲突解决（5.7.2）
  if (training) {
    if (hasUserOverride) {
      // 训练中 + 用户主动切换 + focus 有效 → 允许切换，注入提示（5.7.2 第 1 行）
      return {
        activatedFocusId: candidateFocusId,
        source: 'user_override',
        reason: `训练中用户主动切换到 ${candidateFocusId}（有效），允许切换`,
        rejectReason: `学员主动要求切换到 ${candidateProblem.syndrome_name}（${candidateFocusId}）。请先温和确认：我们正在练习${previousFocusId ? ` ${previousFocusId}` : ''}，是否要先完成当前练习再切换？`,
      };
    }
    // 训练中 + AI 自主切换 → 拒绝切换，维持原 focus（5.7.2 第 3 行）
    if (previousFocusId) {
      const prev = problems.find((p) => p.syndrome_id === previousFocusId);
      if (prev && prev.confirmation_status !== 'rejected' && prev.status !== 'resolved') {
        return {
          activatedFocusId: previousFocusId,
          source: 'ai_suggested',
          reason: `训练中拒绝 AI 自主切换，维持原 focus ${previousFocusId}`,
          rejectReason: `当前正在训练 ${prev.syndrome_name}（${previousFocusId}），本轮维持原 focus，下一轮再考虑切换。`,
        };
      }
    }
    // 原 focus 无效 → fallback
    const fb = selectFallback(problems);
    return {
      activatedFocusId: fb.id,
      source: fb.id ? 'fallback' : 'none',
      reason: `训练中原 focus ${previousFocusId ?? '无'} 无效。${fb.reason}`,
    };
  }

  // 非训练中

  // 校验 6：频繁切换检测（5.7.3）
  if (isFrequentSwitching(candidateFocusId, focusHistory)) {
    // 降级：维持上一轮 focus
    if (previousFocusId) {
      const prev = problems.find((p) => p.syndrome_id === previousFocusId);
      if (prev && prev.confirmation_status !== 'rejected' && prev.status !== 'resolved') {
        return {
          activatedFocusId: previousFocusId,
          source: 'ai_suggested',
          reason: `频繁切换检测，维持原 focus ${previousFocusId}`,
          rejectReason: `检测到连续 ${FOCUS_SWITCH_THRESHOLD} 轮切换不同 focus，本轮维持原 focus。如确需切换，请在 teaching_plan.focus_reason 中说明切换的必要性（如：学员进步明显 / 原焦点已解决 / 用户主动要求）。`,
        };
      }
    }
    // 原 focus 无效，仍采用 candidate（降级失败回退）
    return {
      activatedFocusId: candidateFocusId,
      source: hasUserOverride ? 'user_override' : 'ai_suggested',
      reason: `频繁切换检测但原 focus 无效，采用候选 focus ${candidateFocusId}`,
    };
  }

  // 全部校验通过
  return {
    activatedFocusId: candidateFocusId,
    source: hasUserOverride ? 'user_override' : 'ai_suggested',
    reason: `${hasUserOverride ? '用户' : 'AI'}建议 focus ${candidateFocusId} 通过 6 项校验`,
  };
}

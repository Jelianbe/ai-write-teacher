/**
 * focus-resolver.ts 测试
 * 覆盖：isInTraining / resolveTeachingFocus / fallback 优先级表 / 6 项校验门控
 *
 * 设计文档参考：
 * - 5.4.2 Fallback 优先级表
 * - 5.7 6 项状态校验门控
 * - 5.7.2 训练中冲突解决
 * - 5.7.3 频繁切换检测
 */
import {
  resolveTeachingFocus,
  isInTraining,
  FOCUS_SWITCH_THRESHOLD,
  type ResolveFocusInput,
} from './focus-resolver';
import type { Severity, ConfirmationStatus } from '../types/db';

// ---------- 工具函数 ----------
const makeProblem = (
  overrides: Partial<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    confirmation_status: ConfirmationStatus;
    status: 'active' | 'resolved';
    confirmed_at: number | null;
  }> = {},
) => ({
  syndrome_id: 'P001',
  syndrome_name: '开篇平淡',
  severity: 'L2' as Severity,
  confirmation_status: 'suspected' as ConfirmationStatus,
  status: 'active' as 'active' | 'resolved',
  confirmed_at: null,
  ...overrides,
});

const makeInput = (
  overrides: Partial<ResolveFocusInput> = {},
): ResolveFocusInput => ({
  problems: [makeProblem()],
  aiSuggestedFocusId: null,
  userFocusOverride: null,
  subphase: undefined,
  focusHistory: [],
  ...overrides,
});

// ============================================================
// isInTraining
// ============================================================
describe('isInTraining', () => {
  it('PRACTICE 子阶段返回 true', () => {
    expect(isInTraining('PRACTICE')).toBe(true);
  });

  it('FEEDBACK 子阶段返回 true', () => {
    expect(isInTraining('FEEDBACK')).toBe(true);
  });

  it('DIAGNOSIS 子阶段返回 false', () => {
    expect(isInTraining('DIAGNOSIS')).toBe(false);
  });

  it('undefined 返回 false', () => {
    expect(isInTraining(undefined)).toBe(false);
  });
});

// ============================================================
// Fallback 优先级表（5.4.2）
// ============================================================
describe('Fallback 优先级表', () => {
  it('无候选 focus 时返回 null', () => {
    const result = resolveTeachingFocus(makeInput({ problems: [] }));
    expect(result.activatedFocusId).toBeNull();
    expect(result.source).toBe('none');
  });

  it('优先级 1：confirmed + active，按 severity DESC', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', severity: 'L2', confirmation_status: 'confirmed' }),
          makeProblem({ syndrome_id: 'P002', severity: 'L3', confirmation_status: 'confirmed' }),
          makeProblem({ syndrome_id: 'P003', severity: 'L1', confirmation_status: 'confirmed' }),
        ],
      }),
    );
    expect(result.activatedFocusId).toBe('P002'); // L3 最高
    expect(result.source).toBe('fallback');
  });

  it('优先级 1：同 severity 时按 confirmed_at DESC', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', severity: 'L2', confirmation_status: 'confirmed', confirmed_at: 100 }),
          makeProblem({ syndrome_id: 'P002', severity: 'L2', confirmation_status: 'confirmed', confirmed_at: 200 }),
        ],
      }),
    );
    expect(result.activatedFocusId).toBe('P002'); // confirmed_at 更大
  });

  it('优先级 2：无 confirmed 时取 suspected + active，按 severity DESC', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', severity: 'L2', confirmation_status: 'suspected' }),
          makeProblem({ syndrome_id: 'P002', severity: 'L3', confirmation_status: 'suspected' }),
        ],
      }),
    );
    expect(result.activatedFocusId).toBe('P002');
    expect(result.source).toBe('fallback');
  });

  it('优先级 3：rejected/ignored 不进入候选池', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', severity: 'L3', confirmation_status: 'rejected' }),
          makeProblem({ syndrome_id: 'P002', severity: 'L2', confirmation_status: 'ignored' }),
          makeProblem({ syndrome_id: 'P003', severity: 'L1', confirmation_status: 'suspected' }),
        ],
      }),
    );
    expect(result.activatedFocusId).toBe('P003');
  });

  it('全部 rejected/ignored/resolved 时返回 null', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', confirmation_status: 'rejected' }),
          makeProblem({ syndrome_id: 'P002', confirmation_status: 'ignored' }),
          makeProblem({ syndrome_id: 'P003', status: 'resolved' }),
        ],
      }),
    );
    expect(result.activatedFocusId).toBeNull();
    expect(result.source).toBe('none');
  });
});

// ============================================================
// 6 项状态校验门控（5.7）
// ============================================================
describe('6 项状态校验门控', () => {
  // 校验 1：在池中
  it('校验 1：候选 focus 不在 active_problem 池中 → fallback', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' })],
        aiSuggestedFocusId: 'P999', // 不在池中
      }),
    );
    expect(result.activatedFocusId).toBe('P001'); // fallback
    expect(result.source).toBe('fallback');
  });

  // 校验 2：非 rejected
  it('校验 2：候选 focus 已被 rejected → fallback', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', confirmation_status: 'rejected' }),
          makeProblem({ syndrome_id: 'P002', severity: 'L1', confirmation_status: 'suspected' }),
        ],
        aiSuggestedFocusId: 'P001',
      }),
    );
    expect(result.activatedFocusId).toBe('P002'); // fallback
    expect(result.source).toBe('fallback');
  });

  // 校验 3：非 resolved
  it('校验 3：候选 focus 已 resolved → fallback', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001', status: 'resolved' }),
          makeProblem({ syndrome_id: 'P002', severity: 'L1', confirmation_status: 'suspected' }),
        ],
        aiSuggestedFocusId: 'P001',
      }),
    );
    expect(result.activatedFocusId).toBe('P002');
    expect(result.source).toBe('fallback');
  });

  // 校验 4：用户切换（非训练中）
  it('校验 4：非训练中用户主动切换 + focus 有效 → 允许切换', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' }), makeProblem({ syndrome_id: 'P002' })],
        userFocusOverride: 'P002',
        subphase: 'DIAGNOSIS',
      }),
    );
    expect(result.activatedFocusId).toBe('P002');
    expect(result.source).toBe('user_override');
  });

  // 校验 5：训练中 AI 自主切换被拒绝
  it('校验 5：训练中 AI 自主切换 → 拒绝，维持原 focus', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' }), makeProblem({ syndrome_id: 'P002' })],
        aiSuggestedFocusId: 'P002',
        subphase: 'PRACTICE',
        focusHistory: [{ focus_id: 'P001', timestamp: 100 }],
      }),
    );
    expect(result.activatedFocusId).toBe('P001'); // 维持原 focus
    expect(result.source).toBe('ai_suggested');
    expect(result.rejectReason).toBeDefined();
  });

  it('校验 5：训练中用户主动切换 + focus 有效 → 允许切换并注入提示', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' }), makeProblem({ syndrome_id: 'P002' })],
        userFocusOverride: 'P002',
        subphase: 'PRACTICE',
        focusHistory: [{ focus_id: 'P001', timestamp: 100 }],
      }),
    );
    expect(result.activatedFocusId).toBe('P002');
    expect(result.source).toBe('user_override');
    expect(result.rejectReason).toBeDefined(); // 注入提示
  });

  it('校验 5：训练中用户切换 + 不在池中 → 维持原 focus', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' })],
        userFocusOverride: 'P999', // 不在池中
        subphase: 'PRACTICE',
        focusHistory: [{ focus_id: 'P001', timestamp: 100 }],
      }),
    );
    expect(result.activatedFocusId).toBe('P001'); // 维持原 focus
    expect(result.rejectReason).toBeDefined();
  });

  // 校验 6：频繁切换检测（5.7.3）
  it('校验 6：连续 3 轮切换不同 focus → 降级维持原 focus', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001' }),
          makeProblem({ syndrome_id: 'P002' }),
          makeProblem({ syndrome_id: 'P003' }),
          makeProblem({ syndrome_id: 'P004' }),
        ],
        aiSuggestedFocusId: 'P004', // 与最近一轮不同
        subphase: 'DIAGNOSIS', // 非训练中
        focusHistory: [
          { focus_id: 'P003', timestamp: 300 }, // 最近
          { focus_id: 'P002', timestamp: 200 },
          { focus_id: 'P001', timestamp: 100 },
        ],
      }),
    );
    expect(result.activatedFocusId).toBe('P003'); // 维持最近一轮
    expect(result.source).toBe('ai_suggested');
    expect(result.rejectReason).toBeDefined();
  });

  it('校验 6：candidate 与最近一轮相同 → 不触发频繁切换', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [
          makeProblem({ syndrome_id: 'P001' }),
          makeProblem({ syndrome_id: 'P002' }),
          makeProblem({ syndrome_id: 'P003' }),
        ],
        aiSuggestedFocusId: 'P003', // 与最近一轮相同
        subphase: 'DIAGNOSIS',
        focusHistory: [
          { focus_id: 'P003', timestamp: 300 },
          { focus_id: 'P002', timestamp: 200 },
          { focus_id: 'P001', timestamp: 100 },
        ],
      }),
    );
    expect(result.activatedFocusId).toBe('P003');
    expect(result.rejectReason).toBeUndefined();
  });

  it('校验 6：focusHistory 不足 3 条 → 不触发频繁切换', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' }), makeProblem({ syndrome_id: 'P002' })],
        aiSuggestedFocusId: 'P002',
        subphase: 'DIAGNOSIS',
        focusHistory: [{ focus_id: 'P001', timestamp: 100 }], // 只有 1 条
      }),
    );
    expect(result.activatedFocusId).toBe('P002');
    expect(result.rejectReason).toBeUndefined();
  });

  // 全部校验通过
  it('全部校验通过：AI 建议 focus + 非训练中 + 无频繁切换', () => {
    const result = resolveTeachingFocus(
      makeInput({
        problems: [makeProblem({ syndrome_id: 'P001' })],
        aiSuggestedFocusId: 'P001',
        subphase: 'DIAGNOSIS',
        focusHistory: [],
      }),
    );
    expect(result.activatedFocusId).toBe('P001');
    expect(result.source).toBe('ai_suggested');
    expect(result.rejectReason).toBeUndefined();
  });
});

// ============================================================
// FOCUS_SWITCH_THRESHOLD 常量
// ============================================================
describe('FOCUS_SWITCH_THRESHOLD', () => {
  it('值为 3', () => {
    expect(FOCUS_SWITCH_THRESHOLD).toBe(3);
  });
});

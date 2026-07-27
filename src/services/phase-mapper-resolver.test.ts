/**
 * phase-mapper-resolver.ts 测试
 *
 * 覆盖（与交接文档 §4.2 清单一致，共 27 用例）：
 * - A. 15 格决策矩阵逐格测试（#1-#15）
 * - B. 单向递进校验（B1-B6）
 * - C. 规则3 特例（C1-C3）
 * - D. 边界与默认（D1-D3）
 *
 * 真源：src/assets/skills/phase-mapper.ts L40-62（4 条决策规则）
 */
import {
  resolvePhaseMapper,
  type PhaseMapperInput,
} from './phase-mapper-resolver';

// ---------- 工具函数 ----------

const makeInput = (
  overrides: Partial<PhaseMapperInput> = {},
): PhaseMapperInput => ({
  currentPhase: null,
  currentBeginnerLevel: null,
  ...overrides,
});

// ============================================================
// A. 15 格决策矩阵逐格测试（§4.2 A）
// ============================================================
describe('phase-mapper-resolver - 15 格决策矩阵', () => {
  // 矩阵行：currentBeginner（N0/N1/N2/N3/N4）× 列：currentPhase（P0/P1/P2/P3/P4）
  // 每格至少 1 个用例，验证 effectivePhase + effectiveBeginnerLevel 输出
  // 注：suggestedBeginner 列除 #6 外均为 "—"（未提供）

  it('#1: N0+P0, 无 suggested → 规则4 默认', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P0_ENGAGE',
        currentBeginnerLevel: 'N0_ENGAGE',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(4);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#2: N0+P1, suggestedPhase=P2 → 规则1 P 系虚拟挂起', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P1_WORLD',
        currentBeginnerLevel: 'N0_ENGAGE',
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual(['suggested_phase']);
  });

  it('#3: N0+P2, suggestedPhase=P3 → 规则1', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P2_PRACTICE_LOOP',
        currentBeginnerLevel: 'N0_ENGAGE',
        suggestedPhase: 'P3_TRAINING',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual(['suggested_phase']);
  });

  it('#4: N0+P3, suggestedPhase=P4 → 规则1', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P3_TRAINING',
        currentBeginnerLevel: 'N0_ENGAGE',
        suggestedPhase: 'P4_REVIEW',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual(['suggested_phase']);
  });

  it('#5: N0+P4, suggestedPhase=P0 → 规则1', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P4_REVIEW',
        currentBeginnerLevel: 'N0_ENGAGE',
        suggestedPhase: 'P0_ENGAGE',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual(['suggested_phase']);
  });

  it('#6: N1+P1, suggestedBeginner=N2 → 规则1, 接受 N2 推进', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P1_WORLD',
        currentBeginnerLevel: 'N1_ELEMENTS',
        suggestedBeginnerLevel: 'N2_SCENE',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBe('N2_SCENE');
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#7: N1+P2, suggestedPhase=P3 → 规则1', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P2_PRACTICE_LOOP',
        currentBeginnerLevel: 'N1_ELEMENTS',
        suggestedPhase: 'P3_TRAINING',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual(['suggested_phase']);
  });

  it('#8: N2+P2, 无 suggested → 规则4 默认', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P2_PRACTICE_LOOP',
        currentBeginnerLevel: 'N2_SCENE',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(4);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#9: N2+P3, suggestedPhase=P2 → 规则1', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P3_TRAINING',
        currentBeginnerLevel: 'N2_SCENE',
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(1);
    expect(r.ignoredFields).toEqual(['suggested_phase']);
  });

  it('#10: N3+P0, suggestedPhase=P2 → 规则2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P0_ENGAGE',
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#11: N3+P1, suggestedPhase=P1 → 规则3 降级到 P2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P1_WORLD',
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P1_WORLD',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(3);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#12: N3+P2, suggestedPhase=P3 → 规则2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P2_PRACTICE_LOOP',
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P3_TRAINING',
      }),
    );
    expect(r.effectivePhase).toBe('P3_TRAINING');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#13: N3+P3, suggestedPhase=P4 → 规则2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P3_TRAINING',
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P4_REVIEW',
      }),
    );
    expect(r.effectivePhase).toBe('P4_REVIEW');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#14: N4+P3, suggestedPhase=P4 → 规则2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P3_TRAINING',
        currentBeginnerLevel: 'N4_INDEPENDENT',
        suggestedPhase: 'P4_REVIEW',
      }),
    );
    expect(r.effectivePhase).toBe('P4_REVIEW');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
    expect(r.ignoredFields).toEqual([]);
  });

  it('#15: N4+P4, suggestedPhase=P2 → 规则2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: 'P4_REVIEW',
        currentBeginnerLevel: 'N4_INDEPENDENT',
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
    expect(r.ignoredFields).toEqual([]);
  });
});

// ============================================================
// B. 单向递进校验（§4.2 B）
// ============================================================
describe('phase-mapper-resolver - 单向递进校验', () => {
  it('B1: current=N0, suggested=N1 → 接受 N1', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N0_ENGAGE',
        suggestedBeginnerLevel: 'N1_ELEMENTS',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N1_ELEMENTS');
    expect(r.ignoredFields).toEqual([]);
  });

  it('B2: current=N0, suggested=N3 → 拒绝（跳跃），保持 N0', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N0_ENGAGE',
        suggestedBeginnerLevel: 'N3_DIAGNOSE',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N0_ENGAGE');
    expect(r.ignoredFields).toEqual(['suggested_beginner_level']);
  });

  it('B3: current=N2, suggested=N1 → 拒绝（降级），保持 N2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N2_SCENE',
        suggestedBeginnerLevel: 'N1_ELEMENTS',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N2_SCENE');
    expect(r.ignoredFields).toEqual(['suggested_beginner_level']);
  });

  it('B4: current=N3, suggested=N4 → 接受 N4', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedBeginnerLevel: 'N4_INDEPENDENT',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N4_INDEPENDENT');
    expect(r.ignoredFields).toEqual([]);
  });

  it('B5: current=N1, suggested=N1 → 接受 N1（同级）', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N1_ELEMENTS',
        suggestedBeginnerLevel: 'N1_ELEMENTS',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N1_ELEMENTS');
    expect(r.ignoredFields).toEqual([]);
  });

  it('B6: current=null, suggested=N2 → 接受 N2（首次激活）', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: null,
        suggestedBeginnerLevel: 'N2_SCENE',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N2_SCENE');
    expect(r.ignoredFields).toEqual([]);
  });
});

// ============================================================
// C. 规则3 特例（§4.2 C）
// ============================================================
describe('phase-mapper-resolver - 规则3 特例', () => {
  it('C1: N3 + suggestedPhase=P1 → effectivePhase=P2（降级到 P2）', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P1_WORLD',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(3);
  });

  it('C2: N2 + suggestedPhase=P3 → effectivePhase=null, effectiveBeginner=N2（保持，拒绝 P3）', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N2_SCENE',
        suggestedPhase: 'P3_TRAINING',
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBe('N2_SCENE');
    expect(r.appliedRule).toBe(3);
    expect(r.ignoredFields).toContain('suggested_phase');
  });

  it('C3: N3 + suggestedPhase=P2 → effectivePhase=P2（正常，不触发规则3）', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
  });
});

// ============================================================
// D. 边界与默认（§4.2 D）
// ============================================================
describe('phase-mapper-resolver - 边界与默认', () => {
  it('D1: 所有输入为 null/undefined → effectivePhase=null, effectiveBeginner=null, appliedRule=4', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentPhase: null,
        currentBeginnerLevel: null,
        // suggestedPhase 和 suggestedBeginnerLevel 均未提供
      }),
    );
    expect(r.effectivePhase).toBeNull();
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(4);
    expect(r.ignoredFields).toEqual([]);
  });

  it('D2: currentBeginnerLevel=null + suggestedPhase=P2 → 按规则4 视为 N3，effectivePhase=P2, appliedRule=2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: null,
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(2);
  });

  it('D3: 同时输出 suggested_phase + suggested_beginner_level（N3+P2）→ 两者都接受', () => {
    // 场景：currentBeginner=N2，AI 输出 suggestedBeginner=N3（合法推进）+ suggestedPhase=P2
    // 期望：effectiveBeginner=N3, effectivePhase=P2，两者均写入
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N2_SCENE',
        suggestedBeginnerLevel: 'N3_DIAGNOSE',
        suggestedPhase: 'P2_PRACTICE_LOOP',
      }),
    );
    expect(r.effectivePhase).toBe('P2_PRACTICE_LOOP');
    expect(r.effectiveBeginnerLevel).toBe('N3_DIAGNOSE');
    expect(r.appliedRule).toBe(2);
    expect(r.ignoredFields).toEqual([]);
  });
});

// ============================================================
// E. B3c-2 降级测试（§4.2 A）
// ============================================================
describe('phase-mapper-resolver - B3c-2 N3→N2 降级', () => {
  it('E1: N3 + consecutiveFailedTrainings=3 + 无 suggestedBeginnerLevel → 降级到 N2', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N3_DIAGNOSE',
        consecutiveFailedTrainings: 3,
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N2_SCENE');
    expect(r.effectivePhase).toBeNull();
    expect(r.appliedRule).toBe(4);
    expect(r.reason).toContain('B3c-2');
    expect(r.reason).toContain('连续 3 次');
    expect(r.ignoredFields).toEqual([]);
  });

  it('E2: N3 + consecutiveFailedTrainings=2 + 无 suggestedBeginnerLevel → 不降级', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N3_DIAGNOSE',
        consecutiveFailedTrainings: 2,
      }),
    );
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(4);
  });

  it('E3: N3 + consecutiveFailedTrainings=5 + suggestedBeginnerLevel=N4 → AI 显式输出优先，不触发降级', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N3_DIAGNOSE',
        consecutiveFailedTrainings: 5,
        suggestedBeginnerLevel: 'N4_INDEPENDENT',
      }),
    );
    expect(r.effectiveBeginnerLevel).toBe('N4_INDEPENDENT');
    expect(r.appliedRule).not.toBe(4);
  });

  it('E4: N2 + consecutiveFailedTrainings=3 → 不触发降级（仅 N3→N2）', () => {
    const r = resolvePhaseMapper(
      makeInput({
        currentBeginnerLevel: 'N2_SCENE',
        consecutiveFailedTrainings: 3,
      }),
    );
    expect(r.effectiveBeginnerLevel).toBeNull();
    expect(r.appliedRule).toBe(4);
  });
});

// 注：PhaseMapperInput 类型通过 makeInput 参数标注使用，已满足类型导出检查

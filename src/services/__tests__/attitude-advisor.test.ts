import { suggestAttitudeAdjustment, getAttitudeLabel } from '../attitude-advisor.service';
import type { DiagnosisResult, AttitudeLevel, TeachingPhase } from '../../types/db';

function makeDiagnosis(overrides: Partial<DiagnosisResult> = {}): DiagnosisResult {
  return {
    session_id: '',
    message_id: '',
    syndromes: [
      { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L2', evidence: ['证据1'], explanation: '' },
      { syndrome_id: 'P002', name: '论证不足', severity: 'L2', evidence: ['证据2'], explanation: '' },
    ],
    confidence: 0.8,
    suggested_actions: ['加强逻辑训练'],
    ...overrides,
  };
}

const baseAdvisor = {
  currentAttitude: 'doubao' as AttitudeLevel,
  currentPhase: 'P0_ENGAGE' as TeachingPhase,
  messageCount: 10,
};

// --------------- suggestAttitudeAdjustment ---------------

describe('suggestAttitudeAdjustment', () => {
  describe('边界条件返回 null', () => {
    test('消息数不足 5', () => {
      const result = suggestAttitudeAdjustment({ ...baseAdvisor, messageCount: 4 });
      expect(result).toBeNull();
    });

    test('冷却期内不触发', () => {
      const now = Date.now();
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        lastSuggestionTime: now - 5 * 60 * 1000, // 5 分钟前
        now,
      });
      expect(result).toBeNull();
    });

    test('冷却期过后可触发（condition 3: ≥15 消息 + 高阶段 + avg≥1.8）', () => {
      const now = Date.now();
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        lastSuggestionTime: now - 11 * 60 * 1000, // 11 分钟前，超出冷却期
        messageCount: 15,
        currentPhase: 'P2_PRACTICE_LOOP',
        diagnosis: makeDiagnosis({ syndromes: [{ syndrome_id:'P001', name:'A', severity:'L2', evidence:[], explanation: '' }] }),
        now,
      });
      // 仅 1 个症候不满足 condition 1（需 ≥2），但 condition 3 要求 avg≥1.8
      // L2 = 2.0 ≥ 1.8, 且 15 消息 ≥ 15, P2 高阶段 → 触发 upgrade
      expect(result).not.toBeNull();
      expect(result!.direction).toBe('upgrade');
    });

    test('冷却期刚过但条件不足时返回 null', () => {
      const now = Date.now();
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        lastSuggestionTime: now - 11 * 60 * 1000,
        messageCount: 8,
        currentPhase: 'P0_ENGAGE',
        now,
      });
      // 低阶段 + 仅 8 条消息 + 无诊断 → 无建议
      expect(result).toBeNull();
    });

    test('无诊断数据可返回 null', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        messageCount: 20,
      });
      expect(result).toBeNull();
    });
  });

  // --------------- Upgrade 路径 ---------------
  describe('升级建议', () => {
    test('高阶段 + 高严重度 + ≥2症候 → upgrade', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentPhase: 'P2_PRACTICE_LOOP',
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L3', evidence: [], explanation: '' },
            { syndrome_id: 'P002', name: '论证不足', severity: 'L2', evidence: [], explanation: '' },
          ],
        }),
      });
      // avgSeverity = (3+2)/2 = 2.5 >= 2.2, syndromes.length=2 >= 2 → upgrade
      expect(result).not.toBeNull();
      expect(result!.direction).toBe('upgrade');
      expect(result!.targetLevel).toBe('yuesheng'); // doubao → yuesheng
    });

    test('连续负反馈 3 次 → upgrade', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        consecutiveNegativeFeedback: 3,
      });
      expect(result!.direction).toBe('upgrade');
    });

    test('≥15 消息 + 高阶段 + avgSeverity≥1.8 → upgrade', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentPhase: 'P3_TRAINING',
        messageCount: 20,
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L2', evidence: [], explanation: '' },
            { syndrome_id: 'P002', name: '论证不足', severity: 'L2', evidence: [], explanation: '' },
          ],
        }),
      });
      // avg=2.0 >= 1.8, msg=20 >= 15, high phase → upgrade
      expect(result!.direction).toBe('upgrade');
    });

    test('从 yuesheng 升级到 sensei', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentAttitude: 'yuesheng',
        currentPhase: 'P2_PRACTICE_LOOP',
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L3', evidence: [], explanation: '' },
            { syndrome_id: 'P002', name: '论证不足', severity: 'L2', evidence: [], explanation: '' },
          ],
        }),
      });
      expect(result!.targetLevel).toBe('sensei');
    });

    test('sensei 不再升级', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentAttitude: 'sensei',
        currentPhase: 'P2_PRACTICE_LOOP',
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L3', evidence: [], explanation: '' },
            { syndrome_id: 'P002', name: '论证不足', severity: 'L3', evidence: [], explanation: '' },
          ],
        }),
      });
      // sensei 没得升了
      expect(result).toBeNull();
    });
  });

  // --------------- Downgrade 路径 ---------------
  describe('降级建议', () => {
    test('连续正反馈 4 次 → downgrade', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentAttitude: 'yuesheng',
        consecutivePositiveFeedback: 4,
      });
      expect(result!.direction).toBe('downgrade');
      expect(result!.targetLevel).toBe('doubao');
    });

    test('低严重度 + ≤1症候 + ≥10消息 → downgrade', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentAttitude: 'sensei',
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L1', evidence: [], explanation: '' },
          ],
        }),
        messageCount: 12,
      });
      // avgSeverity = 1 <= 1.2, 1 syndrome <= 1, msg>=10 → downgrade
      expect(result!.direction).toBe('downgrade');
      expect(result!.targetLevel).toBe('yuesheng');
    });

    test('doubao 不再降级', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentAttitude: 'doubao',
        consecutivePositiveFeedback: 5,
      });
      expect(result).toBeNull();
    });
  });

  // --------------- reason 内容 ---------------
  describe('reason 文本', () => {
    test('升级 reason 包含信息', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentPhase: 'P2_PRACTICE_LOOP',
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L3', evidence: [], explanation: '' },
            { syndrome_id: 'P002', name: '论证不足', severity: 'L3', evidence: [], explanation: '' },
          ],
        }),
      });
      expect(result!.reason).toContain('写作问题');
      expect(result!.reason).toContain('月笙');
    });

    test('降级 reason 包含信息', () => {
      const result = suggestAttitudeAdjustment({
        ...baseAdvisor,
        currentAttitude: 'yuesheng',
        consecutivePositiveFeedback: 4,
        diagnosis: makeDiagnosis({
          syndromes: [
            { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L1', evidence: [], explanation: '' },
          ],
        }),
      });
      expect(result!.reason).toContain('豆包');
      expect(result!.reason).toContain('轻松');
    });
  });

  // --------------- 优先级：升级优先于降级 ---------------
  test('同时满足升降条件时优先升级', () => {
    // doubao + P2 + 高严重度 + 连续负反馈 3 = 升级条件
    // 同时连续正反馈 4 也可能触发降级（但 doubao 是最低级，降不了）
    const result = suggestAttitudeAdjustment({
      currentAttitude: 'doubao',
      currentPhase: 'P2_PRACTICE_LOOP',
      messageCount: 10,
      consecutivePositiveFeedback: 4, // 降级条件
      consecutiveNegativeFeedback: 3, // 升级条件
      diagnosis: makeDiagnosis({
        syndromes: [
          { syndrome_id: 'P001', name: '逻辑跳跃', severity: 'L3', evidence: [], explanation: '' },
          { syndrome_id: 'P002', name: '论证不足', severity: 'L2', evidence: [], explanation: '' },
        ],
      }),
    });
    // 同时满足升降 → 升级优先（代码中先判断升级）
    expect(result!.direction).toBe('upgrade');
  });
});

// --------------- getAttitudeLabel ---------------

describe('getAttitudeLabel', () => {
  test('doubao → 豆包', () => {
    expect(getAttitudeLabel('doubao')).toBe('豆包');
  });

  test('yuesheng → 月笙', () => {
    expect(getAttitudeLabel('yuesheng')).toBe('月笙');
  });

  test('sensei → 老师', () => {
    expect(getAttitudeLabel('sensei')).toBe('老师');
  });
});

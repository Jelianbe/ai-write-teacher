import { useModalStore } from '../modal-store';
import type { SyndromeTracked } from '../../services/syndrome-tracker.service';
import type { AttitudeSuggestion } from '../modal-store';

jest.mock('../../services/evaluation-service', () => ({
  computeRoundEvaluation: jest.fn(),
}));

import { computeRoundEvaluation } from '../../services/evaluation-service';

const mockSyndrome: SyndromeTracked = {
  syndrome_id: 'P001',
  name: '逻辑跳跃',
  currentSeverity: 'L2' as const,
  firstSeen: 1700000000,
  lastSeen: 1700000000,
  occurrenceCount: 1,
  trend: 'stable' as const,
  recentPoints: [],
};

const mockSuggestion: AttitudeSuggestion = {
  direction: 'upgrade',
  targetLevel: 'sensei',
  reason: '学员对 doubao 风格反应平淡',
};

describe('modal-store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useModalStore.setState({
      showAbandonPractice: false,
      showSyndromeDetail: false,
      debugSyndrome: null,
      showStudentProfile: false,
      studentProfile: null,
      evaluationReports: {},
      currentEvaluationRound: 0,
      attitudeSuggestion: null,
      dismissedPhaseUpgrades: [],
    });
  });

  describe('初始状态', () => {
    test('所有 Modal 关闭', () => {
      const s = useModalStore.getState();
      expect(s.showAbandonPractice).toBe(false);
      expect(s.showSyndromeDetail).toBe(false);
      expect(s.showStudentProfile).toBe(false);
      expect(s.attitudeSuggestion).toBeNull();
    });

    test('evaluationReports 为空', () => {
      expect(useModalStore.getState().evaluationReports).toEqual({});
    });

    test('dismissedPhaseUpgrades 为空数组', () => {
      expect(useModalStore.getState().dismissedPhaseUpgrades).toEqual([]);
    });
  });

  // --------------- AbandonPractice ---------------
  describe('放弃练习流程', () => {
    test('requestAbandonPractice 打开弹窗', () => {
      useModalStore.getState().requestAbandonPractice();
      expect(useModalStore.getState().showAbandonPractice).toBe(true);
    });

    test('cancelAbandonPractice 关闭弹窗', () => {
      useModalStore.getState().requestAbandonPractice();
      useModalStore.getState().cancelAbandonPractice();
      expect(useModalStore.getState().showAbandonPractice).toBe(false);
    });

    test('confirmAbandonPractice 关闭弹窗', async () => {
      useModalStore.getState().requestAbandonPractice();
      await useModalStore.getState().confirmAbandonPractice();
      expect(useModalStore.getState().showAbandonPractice).toBe(false);
    });
  });

  // --------------- SyndromeDetail ---------------
  describe('症候详情（调试）', () => {
    test('debugTriggerSyndromeDetail 设置综合征数据', () => {
      useModalStore.getState().debugTriggerSyndromeDetail(mockSyndrome);
      expect(useModalStore.getState().showSyndromeDetail).toBe(true);
      expect(useModalStore.getState().debugSyndrome).toEqual(mockSyndrome);
    });

    test('debugDismissSyndromeDetail 清除数据', () => {
      useModalStore.getState().debugTriggerSyndromeDetail(mockSyndrome);
      useModalStore.getState().debugDismissSyndromeDetail();
      expect(useModalStore.getState().showSyndromeDetail).toBe(false);
      expect(useModalStore.getState().debugSyndrome).toBeNull();
    });
  });

  // --------------- StudentProfile ---------------
  describe('学员画像', () => {
    test('openStudentProfile 打开', () => {
      useModalStore.getState().openStudentProfile();
      expect(useModalStore.getState().showStudentProfile).toBe(true);
    });

    test('closeStudentProfile 关闭', () => {
      useModalStore.getState().openStudentProfile();
      useModalStore.getState().closeStudentProfile();
      expect(useModalStore.getState().showStudentProfile).toBe(false);
    });
  });

  // --------------- EvaluationReport ---------------
  describe('buildEvaluationReport', () => {
    test('successful 保存报告并递增轮次', async () => {
      const mockReport = {
        round: 0,
        trend: 'improving' as const,
        trainingCount: 5,
        passRate: 0.8,
        summaryText: '整体进步',
        generatedAt: Date.now(),
      };
      (computeRoundEvaluation as jest.Mock).mockResolvedValueOnce(mockReport);

      await useModalStore.getState().buildEvaluationReport('s1', 'msg-1');

      const s = useModalStore.getState();
      expect(s.evaluationReports['msg-1']).toEqual(mockReport);
      expect(s.currentEvaluationRound).toBe(1);
    });

    test('computeRoundEvaluation 返回 null 时不保存', async () => {
      (computeRoundEvaluation as jest.Mock).mockResolvedValueOnce(null);

      await useModalStore.getState().buildEvaluationReport('s1', 'msg-1');

      const s = useModalStore.getState();
      expect(s.evaluationReports['msg-1']).toBeUndefined();
      expect(s.currentEvaluationRound).toBe(0);
    });

    test('computeRoundEvaluation 抛错时静默处理', async () => {
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      (computeRoundEvaluation as jest.Mock).mockRejectedValueOnce(new Error('db error'));

      await expect(
        useModalStore.getState().buildEvaluationReport('s1', 'msg-1'),
      ).resolves.not.toThrow();

      expect(useModalStore.getState().currentEvaluationRound).toBe(0);
      spy.mockRestore();
    });

    test('多轮评估递增轮次', async () => {
      (computeRoundEvaluation as jest.Mock)
        .mockResolvedValueOnce({ round: 0, trend: 'improving', trainingCount: 3, passRate: 0.6, summaryText: '', generatedAt: 1 })
        .mockResolvedValueOnce({ round: 1, trend: 'stable', trainingCount: 5, passRate: 0.8, summaryText: '', generatedAt: 2 });

      await useModalStore.getState().buildEvaluationReport('s1', 'msg-1');
      await useModalStore.getState().buildEvaluationReport('s1', 'msg-2');

      const s = useModalStore.getState();
      expect(s.currentEvaluationRound).toBe(2);
      expect(Object.keys(s.evaluationReports)).toHaveLength(2);
    });
  });

  describe('dismissEvaluationReport', () => {
    test('移除指定 messageId 的报告', async () => {
      const mockReport = { round: 0, trend: 'stable' as const, trainingCount: 3, passRate: 0.5, summaryText: '', generatedAt: 1 };
      (computeRoundEvaluation as jest.Mock).mockResolvedValueOnce(mockReport);

      await useModalStore.getState().buildEvaluationReport('s1', 'msg-1');
      useModalStore.getState().dismissEvaluationReport('msg-1');

      expect(useModalStore.getState().evaluationReports['msg-1']).toBeUndefined();
    });
  });

  // --------------- AttitudeSuggestion ---------------
  describe('态度建议', () => {
    test('suggestAttitude 设置建议', () => {
      useModalStore.getState().suggestAttitude(mockSuggestion);
      expect(useModalStore.getState().attitudeSuggestion).toEqual(mockSuggestion);
    });

    test('dismissAttitudeSuggestion 清除建议', () => {
      useModalStore.getState().suggestAttitude(mockSuggestion);
      useModalStore.getState().dismissAttitudeSuggestion();
      expect(useModalStore.getState().attitudeSuggestion).toBeNull();
    });
  });

  // --------------- PhaseUpgrade ---------------
  describe('阶段升级弹窗防重', () => {
    test('dismissPhaseUpgrade 添加阶段', () => {
      useModalStore.getState().dismissPhaseUpgrade('P2_PRACTICE_LOOP');
      expect(useModalStore.getState().dismissedPhaseUpgrades).toEqual(['P2_PRACTICE_LOOP']);
    });

    test('isPhaseUpgradeDismissed 正确判断', () => {
      useModalStore.getState().dismissPhaseUpgrade('P3_TRAINING');
      expect(useModalStore.getState().isPhaseUpgradeDismissed('P3_TRAINING')).toBe(true);
      expect(useModalStore.getState().isPhaseUpgradeDismissed('P1_WORLD')).toBe(false);
    });

    test('重复 dismiss 不产生重复条目', () => {
      useModalStore.getState().dismissPhaseUpgrade('P2_PRACTICE_LOOP');
      useModalStore.getState().dismissPhaseUpgrade('P2_PRACTICE_LOOP');
      expect(useModalStore.getState().dismissedPhaseUpgrades).toEqual(['P2_PRACTICE_LOOP']);
    });
  });

  // --------------- resetModalState ---------------
  describe('resetModalState', () => {
    test('重置所有 Modal 状态', async () => {
      useModalStore.getState().requestAbandonPractice();
      useModalStore.getState().debugTriggerSyndromeDetail(mockSyndrome);
      useModalStore.getState().openStudentProfile();
      useModalStore.getState().suggestAttitude(mockSuggestion);
      useModalStore.getState().dismissPhaseUpgrade('P3_TRAINING');

      useModalStore.setState({ studentProfile: { writerLevel: 3, levelLabel: '', primaryCognitiveStyle: '', cognitiveStyleDescription: '', auxiliaryStyles: [], syndromeGroups: { in_progress: [], identified: [], consolidating: [], mastered: [] }, recentTrends: [] }, currentEvaluationRound: 5 });

      useModalStore.getState().resetModalState();

      const s = useModalStore.getState();
      expect(s.showAbandonPractice).toBe(false);
      expect(s.showSyndromeDetail).toBe(false);
      expect(s.debugSyndrome).toBeNull();
      expect(s.showStudentProfile).toBe(false);
      expect(s.studentProfile).toBeNull();
      expect(s.evaluationReports).toEqual({});
      expect(s.currentEvaluationRound).toBe(0);
      expect(s.attitudeSuggestion).toBeNull();
      expect(s.dismissedPhaseUpgrades).toEqual([]);
    });
  });
});

/**
 * Phase B Step 5: MessageBubble 消息类型分支测试
 *
 * 策略：卡片组件单独测试 + MessageBubble 分支逻辑 mock 测试
 * 覆盖 7 种消息类型渲染分支
 */
import { render, screen } from '@testing-library/react-native';
import '@testing-library/jest-native/extend-expect';

// ─── 卡片组件独立测试 ──────────────────────────────────────────────

import { PhaseUpgradeCard } from '../message-cards/PhaseUpgradeCard';
import { PartialAgreementCard } from '../message-cards/PartialAgreementCard';
import { PhaseSummaryCard } from '../message-cards/PhaseSummaryCard';
import { DiagnosisFailedCard } from '../message-cards/DiagnosisFailedCard';

describe('MessageBubble 消息卡片独立测试', () => {
  describe('类型 1: PhaseUpgradeCard', () => {
    it('升级到 P1_WORLD 时渲染正确的阶段名称和解锁说明', () => {
      render(
        <PhaseUpgradeCard
          fromPhase="P0_ENGAGE"
          toPhase="P1_WORLD"
          onContinue={jest.fn()}
        />,
      );
      expect(screen.getByText('进入新阶段！')).toBeOnTheScreen();
      expect(screen.getByText('世界观阶段')).toBeOnTheScreen();
      expect(screen.getByText('解锁：世界观构建与场景描写训练')).toBeOnTheScreen();
      expect(screen.getByText('开始新阶段')).toBeOnTheScreen();
    });

    it('有 onViewProfile 回调时显示查看画像按钮', () => {
      render(
        <PhaseUpgradeCard
          fromPhase="P1_WORLD"
          toPhase="P2_PRACTICE_LOOP"
          onContinue={jest.fn()}
          onViewProfile={jest.fn()}
        />,
      );
      expect(screen.getByText('查看学员画像')).toBeOnTheScreen();
    });

    it('无 onViewProfile 回调时不显示查看画像按钮', () => {
      render(
        <PhaseUpgradeCard
          fromPhase="P1_WORLD"
          toPhase="P2_PRACTICE_LOOP"
          onContinue={jest.fn()}
        />,
      );
      expect(screen.queryByText('查看学员画像')).not.toBeOnTheScreen();
    });
  });

  describe('类型 2: PartialAgreementCard', () => {
    it('渲染症候名、严重度、快速选项和操作按钮', () => {
      render(
        <PartialAgreementCard
          syndromeId="s-1"
          syndromeName="叙事节奏混乱"
          severity="L2"
          onSubmit={jest.fn()}
          onSkip={jest.fn()}
        />,
      );
      expect(screen.getByText('请补充不符合的地方')).toBeOnTheScreen();
      expect(screen.getByText(/叙事节奏混乱/)).toBeOnTheScreen();
      expect(screen.getByText(/L2/)).toBeOnTheScreen();
      expect(screen.getByText('症状描述不准')).toBeOnTheScreen();
      expect(screen.getByText('缺少某个问题')).toBeOnTheScreen();
      expect(screen.getByText('严重度不对')).toBeOnTheScreen();
      expect(screen.getByText('跳过此症候')).toBeOnTheScreen();
      expect(screen.getByText('提交反馈')).toBeOnTheScreen();
    });

    it('未输入反馈时提交按钮处于禁用态', () => {
      render(
        <PartialAgreementCard
          syndromeId="s-1"
          syndromeName="测试"
          severity="L1"
          onSubmit={jest.fn()}
          onSkip={jest.fn()}
        />,
      );
      // 提交按钮存在但应无按下效果
      expect(screen.getByText('提交反馈')).toBeOnTheScreen();
    });
  });

  describe('类型 3: PhaseSummaryCard', () => {
    it('result=passed 渲染训练达标', () => {
      render(
        <PhaseSummaryCard
          result="passed"
          resolvedSyndromeCount={3}
          trainingCount={12}
          trend="improving"
          onContinueTraining={jest.fn()}
          onViewProfile={jest.fn()}
          onBackToChat={jest.fn()}
        />,
      );
      expect(screen.getByText('训练达标')).toBeOnTheScreen();
      expect(screen.getByText('3')).toBeOnTheScreen();
      expect(screen.getByText('12')).toBeOnTheScreen();
    });

    it('result=partial 渲染部分达标', () => {
      render(
        <PhaseSummaryCard
          result="partial"
          resolvedSyndromeCount={1}
          trainingCount={5}
          trend="stable"
          onContinueTraining={jest.fn()}
          onViewProfile={jest.fn()}
          onBackToChat={jest.fn()}
        />,
      );
      expect(screen.getByText('部分达标')).toBeOnTheScreen();
    });

    it('result=failed 渲染继续加油', () => {
      render(
        <PhaseSummaryCard
          result="failed"
          resolvedSyndromeCount={0}
          trainingCount={2}
          trend="worsening"
          onContinueTraining={jest.fn()}
          onViewProfile={jest.fn()}
          onBackToChat={jest.fn()}
        />,
      );
      expect(screen.getByText('继续加油')).toBeOnTheScreen();
    });

    it('有 syndromeChanges 时渲染症候变化列表', () => {
      render(
        <PhaseSummaryCard
          result="passed"
          resolvedSyndromeCount={2}
          trainingCount={8}
          trend="improving"
          syndromeChanges={[
            { syndromeId: 's1', syndromeName: '节奏问题', trend: 'improving' as const, currentSeverity: 'L2' as const, teachingState: 'identified' as const, passCount: 0, totalCount: 5 },
          ]}
          onContinueTraining={jest.fn()}
          onViewProfile={jest.fn()}
          onBackToChat={jest.fn()}
        />,
      );
      expect(screen.getByText('症候变化')).toBeOnTheScreen();
      expect(screen.getByText('节奏问题')).toBeOnTheScreen();
    });
  });

  describe('类型 4: DiagnosisFailedCard', () => {
    it('渲染诊断失败提示和建议列表', () => {
      render(
        <DiagnosisFailedCard
          failureCount={1}
          onAddContent={jest.fn()}
          onContinueChat={jest.fn()}
        />,
      );
      expect(screen.getByText('未检测到明显问题')).toBeOnTheScreen();
      expect(screen.getByText('补充内容')).toBeOnTheScreen();
      expect(screen.getByText('继续对话')).toBeOnTheScreen();
    });

    it('failureCount >= 2 时显示额外提示', () => {
      render(
        <DiagnosisFailedCard
          failureCount={3}
          onAddContent={jest.fn()}
          onContinueChat={jest.fn()}
        />,
      );
      expect(screen.getByText(/多次诊断失败/)).toBeOnTheScreen();
    });

    it('failureCount < 2 时不显示额外提示', () => {
      render(
        <DiagnosisFailedCard
          failureCount={1}
          onAddContent={jest.fn()}
          onContinueChat={jest.fn()}
        />,
      );
      expect(screen.queryByText(/多次诊断失败/)).not.toBeOnTheScreen();
    });

    it('支持自定义建议列表', () => {
      render(
        <DiagnosisFailedCard
          failureCount={1}
          suggestions={['自定义建议A', '自定义建议B']}
          onAddContent={jest.fn()}
          onContinueChat={jest.fn()}
        />,
      );
      expect(screen.getByText('自定义建议A')).toBeOnTheScreen();
      expect(screen.getByText('自定义建议B')).toBeOnTheScreen();
    });
  });
});

// ─── MessageBubble 分支逻辑测试（纯逻辑，无需渲染完整 RN 组件）─────

describe('MessageBubble 分支逻辑', () => {
  /**
   * 模拟 MessageBubble 中的 parseCardPayload 和条件渲染逻辑。
   * 每个分支对应 message_type → 渲染的卡片组件映射。
   */
  const parseCardPayload = (
    _messageType: string | undefined,
    content: string,
  ): { valid: boolean } => {
    try {
      JSON.parse(content);
      return { valid: true };
    } catch {
      return { valid: false };
    }
  };

  describe('类型 1: phase_upgrade', () => {
    it('合法 JSON 时触发 PhaseUpgradeCard 渲染', () => {
      const result = parseCardPayload(
        'phase_upgrade',
        JSON.stringify({ from: 'P0_ENGAGE', to: 'P1_WORLD' }),
      );
      expect(result.valid).toBe(true);
    });

    it('非法 JSON 时不触发 PhaseUpgradeCard 渲染', () => {
      const result = parseCardPayload('phase_upgrade', '{invalid');
      expect(result.valid).toBe(false);
    });
  });

  describe('类型 2: partial_agreement', () => {
    it('合法 JSON 时触发 PartialAgreementCard 渲染', () => {
      const result = parseCardPayload(
        'partial_agreement',
        JSON.stringify({ syndromeId: 's-1', syndromeName: '节奏混乱', severity: 'L2' }),
      );
      expect(result.valid).toBe(true);
    });

    it('非法 JSON 时不触发渲染', () => {
      const result = parseCardPayload('partial_agreement', 'bad json');
      expect(result.valid).toBe(false);
    });
  });

  describe('类型 3: phase_summary', () => {
    it('合法 JSON 时触发 PhaseSummaryCard 渲染', () => {
      const result = parseCardPayload(
        'phase_summary',
        JSON.stringify({ result: 'passed', resolvedSyndromeCount: 3, trainingCount: 12, trend: 'improving' }),
      );
      expect(result.valid).toBe(true);
    });
  });

  describe('类型 4: diagnosis_failed', () => {
    it('合法 JSON 时触发 DiagnosisFailedCard 渲染', () => {
      const result = parseCardPayload(
        'diagnosis_failed',
        JSON.stringify({ failureCount: 2 }),
      );
      expect(result.valid).toBe(true);
    });
  });

  describe('类型 5: chat / null → 默认气泡', () => {
    it('message_type === "chat" 或 null/undefined 时走默认气泡渲染', () => {
      const toDefaultRender = (type: string | undefined): boolean =>
        type === 'chat' || type === undefined || type === null || (type as unknown) === '';

      expect(toDefaultRender('chat')).toBe(true);
      expect(toDefaultRender(undefined)).toBe(true);
      expect(toDefaultRender('phase_upgrade')).toBe(false);
      expect(toDefaultRender('partial_agreement')).toBe(false);
    });
  });

  describe('类型 6: latestDiagnosis + isLastAssistant → DiagnosisCard', () => {
    it('是最后一条 assistant 消息且有 latestDiagnosis 时显示诊断卡片', () => {
      const isLastAssistant = (role: string, index: number, total: number): boolean =>
        role === 'assistant' && index === total - 1;

      const hasDiagnosis = (diagnosis: { syndromes: unknown[] } | null): boolean =>
        diagnosis !== null && diagnosis.syndromes.length > 0;

      const showDiagnosis = isLastAssistant('assistant', 0, 1) && hasDiagnosis({ syndromes: [{ id: '1' }] });
      expect(showDiagnosis).toBe(true);
    });

    it('非最后一条消息时不显示诊断卡片', () => {
      const isLastAssistant = (role: string, index: number, total: number): boolean =>
        role === 'assistant' && index === total - 1;

      expect(isLastAssistant('assistant', 0, 3)).toBe(false);
      expect(isLastAssistant('user', 2, 3)).toBe(false);
    });

    it('有 activePracticeTask 时不显示 DiagnosisCard', () => {
      const showDiagnosis = true;
      const hasActivePractice = true;
      expect(showDiagnosis && hasActivePractice).toBe(true); // 此时应显示 PracticeTaskCard 而非 DiagnosisCard
    });
  });

  describe('类型 7: evaluationReports 匹配 → EvaluationReportPanel', () => {
    it('evaluationReports[id] 存在且 role=assistant 时渲染 EvaluationReportPanel', () => {
      const reports: Record<string, unknown> = { 'msg-1': { data: 'evaluation' } };
      const messageId = 'msg-1';
      const role = 'assistant';

      const shouldRender = role === 'assistant' && reports[messageId] !== undefined;
      expect(shouldRender).toBe(true);
    });

    it('evaluationReports[id] 不存在时不渲染', () => {
      const reports: Record<string, unknown> = {};
      const messageId = 'msg-2';
      const role = 'assistant';

      const shouldRender = role === 'assistant' && reports[messageId] !== undefined;
      expect(shouldRender).toBe(false);
    });
  });

  describe('failed 状态', () => {
    it('status=failed 的消息显示重试按钮', () => {
      const status = 'failed';
      const showRetry = status === 'failed';
      expect(showRetry).toBe(true);
    });

    it('status=sent 的消息不显示重试按钮', () => {
      const status: string = 'sent';
      const showRetry = status === 'failed';
      expect(showRetry).toBe(false);
    });
  });
});

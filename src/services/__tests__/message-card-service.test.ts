import {
  insertPhaseUpgradeCard,
  insertPartialAgreementCard,
  insertPhaseSummaryCard,
  insertDiagnosisFailedCard,
  insertImplicitUserMessage,
} from '../message-card-service';

jest.mock('@/db/dao/basic-dao', () => ({
  addMessage: jest.fn(),
}));

import { addMessage } from '@/db/dao/basic-dao';

describe('message-card-service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // --------------- insertPhaseUpgradeCard ---------------
  describe('insertPhaseUpgradeCard', () => {
    test('正确序列化并调用 addMessage', async () => {
      (addMessage as jest.Mock).mockResolvedValueOnce('msg-id-1');
      const id = await insertPhaseUpgradeCard('s1', { from: 'P0_ENGAGE', to: 'P1_WORLD' });
      expect(addMessage).toHaveBeenCalledWith(
        's1', 'system', JSON.stringify({ from: 'P0_ENGAGE', to: 'P1_WORLD' }), 'phase_upgrade',
      );
      expect(id).toBe('msg-id-1');
    });

    test('addMessage 失败时 rethrow', async () => {
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
      (addMessage as jest.Mock).mockRejectedValueOnce(new Error('db error'));
      await expect(insertPhaseUpgradeCard('s1', { from: 'P1_WORLD', to: 'P2_PRACTICE_LOOP' }))
        .rejects.toThrow('db error');
      spy.mockRestore();
    });
  });

  // --------------- insertPartialAgreementCard ---------------
  describe('insertPartialAgreementCard', () => {
    test('正确序列化', async () => {
      (addMessage as jest.Mock).mockResolvedValueOnce('msg-2');
      await insertPartialAgreementCard('s1', 'P001', '逻辑跳跃', 'L2');
      expect(addMessage).toHaveBeenCalledWith(
        's1', 'assistant',
        JSON.stringify({ syndromeId: 'P001', syndromeName: '逻辑跳跃', severity: 'L2' }),
        'partial_agreement',
      );
    });
  });

  // --------------- insertPhaseSummaryCard ---------------
  describe('insertPhaseSummaryCard', () => {
    test('正确序列化阶段总结', async () => {
      (addMessage as jest.Mock).mockResolvedValueOnce('msg-3');
      const data = {
        result: 'passed' as const,
        resolvedSyndromeCount: 2,
        trainingCount: 8,
        trend: 'improving' as const,
        syndromeChanges: [],
      };
      await insertPhaseSummaryCard('s1', data);
      const callArg = (addMessage as jest.Mock).mock.calls[0][2];
      const parsed = JSON.parse(callArg);
      expect(parsed.result).toBe('passed');
      expect(parsed.resolvedSyndromeCount).toBe(2);
      expect(parsed.trainingCount).toBe(8);
      expect(parsed.trend).toBe('improving');
      expect((addMessage as jest.Mock).mock.calls[0][3]).toBe('phase_summary');
    });
  });

  // --------------- insertDiagnosisFailedCard ---------------
  describe('insertDiagnosisFailedCard', () => {
    test('正确序列化', async () => {
      (addMessage as jest.Mock).mockResolvedValueOnce('msg-4');
      await insertDiagnosisFailedCard('s1', 3);
      expect(addMessage).toHaveBeenCalledWith(
        's1', 'assistant', JSON.stringify({ failureCount: 3 }), 'diagnosis_failed',
      );
    });
  });

  // --------------- insertImplicitUserMessage ---------------
  describe('insertImplicitUserMessage', () => {
    test('插入隐式用户消息', async () => {
      (addMessage as jest.Mock).mockResolvedValueOnce('msg-5');
      await insertImplicitUserMessage('s1', '已确认诊断');
      expect(addMessage).toHaveBeenCalledWith(
        's1', 'user', '（已确认诊断）', 'chat',
      );
    });
  });
});

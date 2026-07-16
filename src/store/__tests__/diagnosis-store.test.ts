import { useDiagnosisStore } from '../diagnosis-store';

jest.mock('../../services/diagnosis-service', () => ({
  confirmDiagnosis: jest.fn(),
  disputeDiagnosis: jest.fn(),
  loadSyndromeTeachingStates: jest.fn(),
}));

jest.mock('../../db/dao/diagnosis-dao', () => ({
  listActiveProblems: jest.fn(),
}));

import { confirmDiagnosis, disputeDiagnosis, loadSyndromeTeachingStates } from '../../services/diagnosis-service';
import { listActiveProblems } from '../../db/dao/diagnosis-dao';

const mockProblems = [
  { syndrome_id: 'P001', syndrome_name: '逻辑跳跃', severity: 'L2' as const },
  { syndrome_id: 'P002', syndrome_name: '论证不足', severity: 'L1' as const },
];

describe('diagnosis-store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDiagnosisStore.setState({
      diagnosisConfirmationStatus: {},
      syndromeTeachingStates: {},
    });
  });

  describe('初始状态', () => {
    test('diagnosisConfirmationStatus 为空', () => {
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus).toEqual({});
    });

    test('syndromeTeachingStates 为空', () => {
      expect(useDiagnosisStore.getState().syndromeTeachingStates).toEqual({});
    });
  });

  // --------------- confirmDiagnosis ---------------
  describe('confirmDiagnosis', () => {
    test('confirmed 级别确认', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (confirmDiagnosis as jest.Mock).mockResolvedValueOnce(undefined);

      await useDiagnosisStore.getState().confirmDiagnosis('s1', 'P001', 'confirmed');

      expect(confirmDiagnosis).toHaveBeenCalledWith('s1', 'P001', '逻辑跳跃', 'L2', 'confirmed');
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus['P001']).toBe('confirmed');
    });

    test('partial 级别确认', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (confirmDiagnosis as jest.Mock).mockResolvedValueOnce(undefined);

      await useDiagnosisStore.getState().confirmDiagnosis('s1', 'P002', 'partial');

      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus['P002']).toBe('partial');
    });

    test('syndrome 不存在时无操作', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);

      await useDiagnosisStore.getState().confirmDiagnosis('s1', 'P999', 'confirmed');

      expect(confirmDiagnosis).not.toHaveBeenCalled();
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus).toEqual({});
    });

    test('service 报错时抛出', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (confirmDiagnosis as jest.Mock).mockRejectedValueOnce(new Error('确认失败'));

      await expect(
        useDiagnosisStore.getState().confirmDiagnosis('s1', 'P001', 'confirmed'),
      ).rejects.toThrow('确认失败');
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus['P001']).toBeUndefined();
    });

    test('service 报 Error 对象抛出原始错误', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (confirmDiagnosis as jest.Mock).mockRejectedValueOnce(new Error('db locked'));

      await expect(
        useDiagnosisStore.getState().confirmDiagnosis('s1', 'P001', 'confirmed'),
      ).rejects.toThrow('db locked');
    });

    test('service 报非 Error 对象时重新抛出通用错误', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (confirmDiagnosis as jest.Mock).mockRejectedValueOnce('non-standard error');

      await expect(
        useDiagnosisStore.getState().confirmDiagnosis('s1', 'P001', 'confirmed'),
      ).rejects.toThrow('确认失败');
    });
  });

  // --------------- disputeDiagnosis ---------------
  describe('disputeDiagnosis', () => {
    test('质疑成功后设为 disputed', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (disputeDiagnosis as jest.Mock).mockResolvedValueOnce(undefined);

      await useDiagnosisStore.getState().disputeDiagnosis('s1', 'P001');

      expect(disputeDiagnosis).toHaveBeenCalledWith('s1', 'P001', '逻辑跳跃');
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus['P001']).toBe('disputed');
    });

    test('syndrome 不存在时无操作', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);

      await useDiagnosisStore.getState().disputeDiagnosis('s1', 'P999');

      expect(disputeDiagnosis).not.toHaveBeenCalled();
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus).toEqual({});
    });

    test('service 报错时抛出', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (disputeDiagnosis as jest.Mock).mockRejectedValueOnce(new Error('质疑失败'));

      await expect(
        useDiagnosisStore.getState().disputeDiagnosis('s1', 'P001'),
      ).rejects.toThrow('质疑失败');
      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus['P001']).toBeUndefined();
    });
  });

  // --------------- loadSyndromeTeachingStates ---------------
  describe('loadSyndromeTeachingStates', () => {
    test('成功加载教学状态', async () => {
      const states = { P001: 'in_progress' as const, P002: 'identified' as const };
      (loadSyndromeTeachingStates as jest.Mock).mockResolvedValueOnce(states);

      await useDiagnosisStore.getState().loadSyndromeTeachingStates('s1');

      expect(useDiagnosisStore.getState().syndromeTeachingStates).toEqual(states);
    });

    test('加载失败时静默处理', async () => {
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      (loadSyndromeTeachingStates as jest.Mock).mockRejectedValueOnce(new Error('db error'));

      await expect(
        useDiagnosisStore.getState().loadSyndromeTeachingStates('s1'),
      ).resolves.not.toThrow();

      expect(useDiagnosisStore.getState().syndromeTeachingStates).toEqual({});
      spy.mockRestore();
    });
  });

  // --------------- resetDiagnosisState ---------------
  describe('resetDiagnosisState', () => {
    test('重置所有诊断状态', async () => {
      (listActiveProblems as jest.Mock).mockResolvedValueOnce(mockProblems);
      (confirmDiagnosis as jest.Mock).mockResolvedValueOnce(undefined);
      (loadSyndromeTeachingStates as jest.Mock).mockResolvedValueOnce({ P001: 'in_progress' as const });

      await useDiagnosisStore.getState().confirmDiagnosis('s1', 'P001', 'confirmed');
      await useDiagnosisStore.getState().loadSyndromeTeachingStates('s1');
      useDiagnosisStore.getState().resetDiagnosisState();

      expect(useDiagnosisStore.getState().diagnosisConfirmationStatus).toEqual({});
      expect(useDiagnosisStore.getState().syndromeTeachingStates).toEqual({});
    });
  });
});

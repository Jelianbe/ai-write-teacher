import { renderHook, act } from '@testing-library/react-native';
import { useDiagnosis } from '../useDiagnosis';
import * as diagnosisDao from '@/db/dao/diagnosis-dao';
import * as attitudeAdvisor from '@/services/attitude-advisor.service';
import { useModalStore } from '@/store/modal-store';

jest.mock('@/db/dao/diagnosis-dao', () => ({
  listActiveProblems: jest.fn(),
  getLatestDiagnosis: jest.fn(),
  resolveProblem: jest.fn(),
}));

jest.mock('@/services/attitude-advisor.service', () => ({
  suggestAttitudeAdjustment: jest.fn().mockReturnValue(null),
}));

describe('useDiagnosis', () => {
  const mockSetLastSuggestionTime = jest.fn();

  const defaultParams = {
    currentSessionId: 's1',
    currentAttitude: 'yuesheng' as const,
    currentPhase: 'P1_WORLD' as const,
    messages: [] as any[],
    lastSuggestionTime: null,
    setLastSuggestionTime: mockSetLastSuggestionTime,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    useModalStore.setState({
      attitudeSuggestion: null,
      suggestAttitude: jest.fn(),
    });

    (diagnosisDao.listActiveProblems as jest.Mock).mockResolvedValue([]);
    (diagnosisDao.getLatestDiagnosis as jest.Mock).mockResolvedValue(null);
    (diagnosisDao.resolveProblem as jest.Mock).mockResolvedValue(undefined);
  });

  describe('loadActiveProblems', () => {
    test('sessionId 为空时不调用 DAO', async () => {
      const { result } = renderHook(() =>
        useDiagnosis({ ...defaultParams, currentSessionId: null }),
      );

      await act(async () => {
        await result.current.loadActiveProblems();
      });

      expect(diagnosisDao.listActiveProblems).not.toHaveBeenCalled();
    });

    test('加载活跃症候', async () => {
      (diagnosisDao.listActiveProblems as jest.Mock).mockResolvedValue([
        { syndrome_id: 'P001', syndrome_name: '句式单调', severity: 'L2' },
      ]);

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      await act(async () => {
        await result.current.loadActiveProblems();
      });

      expect(diagnosisDao.listActiveProblems).toHaveBeenCalledWith('s1');
      expect(result.current.activeProblems).toEqual([
        { syndrome_id: 'P001', syndrome_name: '句式单调', severity: 'L2' },
      ]);
    });
  });

  describe('loadLatestDiagnosis', () => {
    test('sessionId 为空时设为 null', async () => {
      const { result } = renderHook(() =>
        useDiagnosis({ ...defaultParams, currentSessionId: null }),
      );

      await act(async () => {
        await result.current.loadLatestDiagnosis();
      });

      expect(result.current.latestDiagnosis).toBeNull();
    });

    test('加载并解析最新诊断', async () => {
      (diagnosisDao.getLatestDiagnosis as jest.Mock).mockResolvedValue({
        session_id: 's1',
        message_id: 'msg1',
        syndromes: JSON.stringify([
          { syndrome_id: 'P001', name: '句式单调', severity: 'L2', evidence: [] },
        ]),
        suggested_actions: JSON.stringify(['多练习']),
        root_cause_analysis: '基础薄弱',
        next_focus: '句式多样性',
        confidence: 0.85,
      });

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      await act(async () => {
        await result.current.loadLatestDiagnosis();
      });

      expect(result.current.latestDiagnosis).not.toBeNull();
      expect(result.current.latestDiagnosis!.syndromes).toHaveLength(1);
      expect(result.current.latestDiagnosis!.syndromes[0].syndrome_id).toBe('P001');
    });

    test('加载失败时 catch 返回 null', async () => {
      (diagnosisDao.getLatestDiagnosis as jest.Mock).mockRejectedValue(new Error('db error'));

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      await act(async () => {
        await result.current.loadLatestDiagnosis();
      });

      expect(result.current.latestDiagnosis).toBeNull();
    });

    test('返回空行时设为 null', async () => {
      (diagnosisDao.getLatestDiagnosis as jest.Mock).mockResolvedValue(null);

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      await act(async () => {
        await result.current.loadLatestDiagnosis();
      });

      expect(result.current.latestDiagnosis).toBeNull();
    });
  });

  describe('handleMarkComplete', () => {
    test('标记症候完成并重新加载列表', async () => {
      (diagnosisDao.listActiveProblems as jest.Mock).mockResolvedValue([]);

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      await act(async () => {
        await result.current.handleMarkComplete('P001');
      });

      expect(diagnosisDao.resolveProblem).toHaveBeenCalledWith('s1', 'P001');
      expect(diagnosisDao.listActiveProblems).toHaveBeenCalledWith('s1');
    });

    test('sessionId 为空时不执行', async () => {
      const { result } = renderHook(() =>
        useDiagnosis({ ...defaultParams, currentSessionId: null }),
      );

      await act(async () => {
        await result.current.handleMarkComplete('P001');
      });

      expect(diagnosisDao.resolveProblem).not.toHaveBeenCalled();
    });
  });

  describe('checkAttitudeSuggestion', () => {
    test('已有 suggestion 时跳过', () => {
      useModalStore.setState({
        attitudeSuggestion: { direction: 'upgrade' as const, reason: 'test', targetLevel: 'yuesheng' as const },
        suggestAttitude: jest.fn(),
      });

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      act(() => {
        result.current.checkAttitudeSuggestion();
      });

      expect(attitudeAdvisor.suggestAttitudeAdjustment).not.toHaveBeenCalled();
    });

    test('计算出建议时调用 suggestAttitude', () => {
      const mockSuggestion = { direction: 'upgrade' as const, reason: 'needs upgrade', targetLevel: 'yuesheng' as const };
      (attitudeAdvisor.suggestAttitudeAdjustment as jest.Mock).mockReturnValue(mockSuggestion);

      const mockSuggestAttitude = jest.fn();
      useModalStore.setState({
        attitudeSuggestion: null,
        suggestAttitude: mockSuggestAttitude,
      });

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      act(() => {
        result.current.checkAttitudeSuggestion();
      });

      expect(mockSuggestAttitude).toHaveBeenCalledWith(mockSuggestion);
      expect(mockSetLastSuggestionTime).toHaveBeenCalled();
    });

    test('无建议时什么都不做', () => {
      (attitudeAdvisor.suggestAttitudeAdjustment as jest.Mock).mockReturnValue(null);

      const mockSuggestAttitude = jest.fn();
      useModalStore.setState({
        attitudeSuggestion: null,
        suggestAttitude: mockSuggestAttitude,
      });

      const { result } = renderHook(() => useDiagnosis(defaultParams));

      act(() => {
        result.current.checkAttitudeSuggestion();
      });

      expect(mockSuggestAttitude).not.toHaveBeenCalled();
    });
  });
});

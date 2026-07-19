import { renderHook, act } from '@testing-library/react-native';
import { usePractice } from '../usePractice';
import { useChatStore } from '@/store/chat-store';
import { usePracticeStore } from '@/store/practice-store';
import type { DiagnosisResult, ReferencedItem, TeachingSubphase } from '@/types/db';

// Mock useRouter
jest.mock('expo-router', () => ({
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  })),
}));

import { useRouter } from 'expo-router';

describe('usePractice', () => {
  const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };

  const baseDiagnosis: DiagnosisResult = {
    session_id: 's1',
    message_id: 'msg1',
    syndromes: [
      { syndrome_id: 'P001', name: '句式单调', severity: 'L2', evidence: [], explanation: '' },
    ],
    suggested_actions: ['多练习'],
    confidence: 0.8,
  };

  const baseRef: ReferencedItem = {
    ref_id: 'c1',
    ref_type: 'chapter',
    is_primary: 1,
    title: '第一章',
    manuscript_id: 'm1',
  };

  const subphaseOptions: TeachingSubphase[] = ['DIAGNOSIS', 'PRACTICE', 'FEEDBACK'];

  const defaultParams = {
    latestDiagnosis: baseDiagnosis,
    primaryRef: baseRef,
    currentSubphase: 'DIAGNOSIS' as TeachingSubphase,
    subphaseOptions,
    currentSessionId: 's1',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue(mockRouter);

    useChatStore.setState({
      currentSessionId: 's1',
      currentSubphase: 'DIAGNOSIS',
      setSubphase: jest.fn(),
    });

    usePracticeStore.setState({
      activePracticeTask: null,
      startPractice: jest.fn(),
    });
  });

  describe('handleStartPractice', () => {
    test('正常启动练习', () => {
      const startPractice = jest.fn();
      const setSubphase = jest.fn();
      usePracticeStore.setState({ startPractice });
      useChatStore.setState({ setSubphase });

      const { result } = renderHook(() => usePractice(defaultParams));

      act(() => {
        result.current.handleStartPractice();
      });

      expect(startPractice).toHaveBeenCalledWith(
        's1',
        expect.objectContaining({
          syndromeId: 'P001',
          syndromeName: '句式单调',
          severity: 'L2',
        }),
      );
      expect(setSubphase).toHaveBeenCalledWith('PRACTICE');
    });

    test('无 sessionId 时不执行', () => {
      const startPractice = jest.fn();
      usePracticeStore.setState({ startPractice });

      const { result } = renderHook(() =>
        usePractice({ ...defaultParams, currentSessionId: null }),
      );

      act(() => {
        result.current.handleStartPractice();
      });

      expect(startPractice).not.toHaveBeenCalled();
    });

    test('无诊断结果时不执行', () => {
      const startPractice = jest.fn();
      usePracticeStore.setState({ startPractice });

      const { result } = renderHook(() =>
        usePractice({ ...defaultParams, latestDiagnosis: null }),
      );

      act(() => {
        result.current.handleStartPractice();
      });

      expect(startPractice).not.toHaveBeenCalled();
    });

    test('症候列表为空时不执行', () => {
      const startPractice = jest.fn();
      usePracticeStore.setState({ startPractice });

      const { result } = renderHook(() =>
        usePractice({
          ...defaultParams,
          latestDiagnosis: { ...baseDiagnosis, syndromes: [] },
        }),
      );

      act(() => {
        result.current.handleStartPractice();
      });

      expect(startPractice).not.toHaveBeenCalled();
    });
  });

  describe('handleJumpToChapter', () => {
    test('跳转到章节编辑器', () => {
      const { result } = renderHook(() => usePractice(defaultParams));

      act(() => {
        result.current.handleJumpToChapter();
      });

      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/chapter-editor',
        params: {
          chapterId: 'c1',
          title: '第一章',
          manuscriptId: 'm1',
        },
      });
    });

    test('非章节引用时不跳转', () => {
      const { result } = renderHook(() =>
        usePractice({
          ...defaultParams,
          primaryRef: { ...baseRef, ref_type: 'manuscript', manuscript_id: null },
        }),
      );

      act(() => {
        result.current.handleJumpToChapter();
      });

      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    test('无主引用时不跳转', () => {
      const { result } = renderHook(() =>
        usePractice({ ...defaultParams, primaryRef: null }),
      );

      act(() => {
        result.current.handleJumpToChapter();
      });

      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    test('无 manuscript_id 时仍可跳转（仅传 chapterId 和 title）', () => {
      const { result } = renderHook(() =>
        usePractice({
          ...defaultParams,
          primaryRef: { ...baseRef, manuscript_id: null },
        }),
      );

      act(() => {
        result.current.handleJumpToChapter();
      });

      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/chapter-editor',
        params: {
          chapterId: 'c1',
          title: '第一章',
          manuscriptId: undefined,
        },
      });
    });
  });

  describe('handleNextSubphase', () => {
    test('无当前子阶段时设为 DIAGNOSIS', () => {
      const setSubphase = jest.fn();
      useChatStore.setState({ setSubphase });

      const { result } = renderHook(() =>
        usePractice({ ...defaultParams, currentSubphase: null }),
      );

      act(() => {
        result.current.handleNextSubphase();
      });

      expect(setSubphase).toHaveBeenCalledWith('DIAGNOSIS');
    });

    test('循环到下一个子阶段', () => {
      const setSubphase = jest.fn();
      useChatStore.setState({ setSubphase });

      const { result } = renderHook(() =>
        usePractice({ ...defaultParams, currentSubphase: 'DIAGNOSIS' }),
      );

      act(() => {
        result.current.handleNextSubphase();
      });

      expect(setSubphase).toHaveBeenCalledWith('PRACTICE');
    });

    test('最后一个子阶段循环到第一个', () => {
      const setSubphase = jest.fn();
      useChatStore.setState({ setSubphase });

      const { result } = renderHook(() =>
        usePractice({ ...defaultParams, currentSubphase: 'FEEDBACK' }),
      );

      act(() => {
        result.current.handleNextSubphase();
      });

      expect(setSubphase).toHaveBeenCalledWith('DIAGNOSIS');
    });
  });
});

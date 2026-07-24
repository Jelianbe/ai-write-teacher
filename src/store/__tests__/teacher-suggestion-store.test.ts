import { useTeacherSuggestionStore } from '../teacher-suggestion-store';
import type { TeacherSuggestion } from '../../types/db';

jest.mock('../../db/dao/teacher-suggestion-dao', () => ({
  getActiveSuggestions: jest.fn(),
  resolveSuggestion: jest.fn(),
}));

import { getActiveSuggestions, resolveSuggestion } from '../../db/dao/teacher-suggestion-dao';

const baseSuggestion = (overrides: Partial<TeacherSuggestion> = {}): TeacherSuggestion => ({
  id: 'sug-1',
  session_id: 's1',
  message_id: 'msg-1',
  source: 'diagnosis',
  teaching_decision: 'guide',
  target_syndrome_id: 'P001',
  target_dimension: null,
  task_type: 'rewrite',
  task_description: '请将这段话重写得更紧凑',
  difficulty: 'medium',
  evaluation_criteria: ['逻辑连贯', '用词准确'],
  status: 'active',
  created_at: 1700000000,
  resolved_at: null,
  ...overrides,
});

describe('teacher-suggestion-store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useTeacherSuggestionStore.setState({
      activeSuggestions: [],
      isLoading: false,
    });
  });

  describe('初始状态', () => {
    test('activeSuggestions 为空数组', () => {
      expect(useTeacherSuggestionStore.getState().activeSuggestions).toEqual([]);
    });

    test('isLoading 为 false', () => {
      expect(useTeacherSuggestionStore.getState().isLoading).toBe(false);
    });
  });

  describe('loadSuggestions', () => {
    test('成功后更新 activeSuggestions', async () => {
      const list = [baseSuggestion(), baseSuggestion({ id: 'sug-2' })];
      (getActiveSuggestions as jest.Mock).mockResolvedValueOnce(list);

      await useTeacherSuggestionStore.getState().loadSuggestions('s1');

      expect(getActiveSuggestions).toHaveBeenCalledWith('s1');
      expect(useTeacherSuggestionStore.getState().activeSuggestions).toEqual(list);
    });

    test('失败时降级（不 crash，保持空列表）', async () => {
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      (getActiveSuggestions as jest.Mock).mockRejectedValueOnce(new Error('db locked'));

      await expect(
        useTeacherSuggestionStore.getState().loadSuggestions('s1'),
      ).resolves.not.toThrow();

      expect(useTeacherSuggestionStore.getState().activeSuggestions).toEqual([]);
      spy.mockRestore();
    });

    test('isLoading 在加载完成后恢复 false', async () => {
      (getActiveSuggestions as jest.Mock).mockResolvedValueOnce([]);

      await useTeacherSuggestionStore.getState().loadSuggestions('s1');

      expect(useTeacherSuggestionStore.getState().isLoading).toBe(false);
    });

    test('失败时 isLoading 也恢复 false', async () => {
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      (getActiveSuggestions as jest.Mock).mockRejectedValueOnce(new Error('db error'));

      await useTeacherSuggestionStore.getState().loadSuggestions('s1');

      expect(useTeacherSuggestionStore.getState().isLoading).toBe(false);
      spy.mockRestore();
    });
  });

  describe('skipSuggestion', () => {
    test('成功后 activeSuggestions 过滤掉该条', async () => {
      const list = [
        baseSuggestion({ id: 'sug-1' }),
        baseSuggestion({ id: 'sug-2' }),
      ];
      useTeacherSuggestionStore.setState({ activeSuggestions: list });
      (resolveSuggestion as jest.Mock).mockResolvedValueOnce(undefined);

      await useTeacherSuggestionStore.getState().skipSuggestion('sug-1');

      expect(resolveSuggestion).toHaveBeenCalledWith('sug-1');
      const remaining = useTeacherSuggestionStore.getState().activeSuggestions;
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe('sug-2');
    });

    test('失败时降级（不 crash，列表保持现状）', async () => {
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const list = [baseSuggestion({ id: 'sug-1' })];
      useTeacherSuggestionStore.setState({ activeSuggestions: list });
      (resolveSuggestion as jest.Mock).mockRejectedValueOnce(new Error('resolve failed'));

      await expect(
        useTeacherSuggestionStore.getState().skipSuggestion('sug-1'),
      ).resolves.not.toThrow();

      // 列表保持现状（未过滤）
      expect(useTeacherSuggestionStore.getState().activeSuggestions).toEqual(list);
      spy.mockRestore();
    });
  });

  describe('clearSuggestions', () => {
    test('清空 activeSuggestions 列表', () => {
      useTeacherSuggestionStore.setState({
        activeSuggestions: [baseSuggestion(), baseSuggestion({ id: 'sug-2' })],
      });

      useTeacherSuggestionStore.getState().clearSuggestions();

      expect(useTeacherSuggestionStore.getState().activeSuggestions).toEqual([]);
    });
  });
});

/**
 * Teacher Suggestion Store
 *
 * 教学建议展示层状态管理。批 6b 仅做"最小接入展示层"：
 *  - 读取 active teacher_suggestions 并暴露给 TaskPanel 展示
 *  - 用户可手动"跳过"（resolve）
 *  - 不驱动训练执行（用户看到建议后手动决定是否练习）
 *  - 不改 subphase 状态机、不改 practice-store
 *
 * 降级策略：loadSuggestions / skipSuggestion 失败不 crash，保持空列表或当前列表。
 *
 * 来源: P4-008 批 6b —— Teacher Suggestion 展示层接入
 */

import { create } from 'zustand';
import type { TeacherSuggestion } from '../types/db';
import { getActiveSuggestions, resolveSuggestion } from '../db/dao/teacher-suggestion-dao';

interface TeacherSuggestionState {
  /** 当前 session 的 active 教学建议列表（按 created_at DESC） */
  activeSuggestions: TeacherSuggestion[];
  /** 是否正在加载（loadSuggestions 期间为 true） */
  isLoading: boolean;
}

interface TeacherSuggestionActions {
  /** 加载指定 session 的 active suggestions（覆盖式更新） */
  loadSuggestions: (sessionId: string) => Promise<void>;
  /** 跳过某条建议（resolve 后从 activeSuggestions 过滤掉） */
  skipSuggestion: (suggestionId: string) => Promise<void>;
  /** 清空当前列表（切换 session 时使用） */
  clearSuggestions: () => void;
}

export const useTeacherSuggestionStore = create<TeacherSuggestionState & TeacherSuggestionActions>(
  (set) => ({
    activeSuggestions: [],
    isLoading: false,

    loadSuggestions: async (sessionId: string) => {
      set({ isLoading: true });
      try {
        const suggestions = await getActiveSuggestions(sessionId);
        set({ activeSuggestions: suggestions, isLoading: false });
      } catch (e) {
        // 降级：加载失败不 crash，保持空列表（避免脏数据残留）
        // R8：包裹 __DEV__，生产环境静默降级（与 teacher-service/editor-service 一致）
        if (__DEV__) {
          console.warn('[teacher-suggestion-store] loadSuggestions 失败', e);
        }
        set({ activeSuggestions: [], isLoading: false });
      }
    },

    skipSuggestion: async (suggestionId: string) => {
      try {
        await resolveSuggestion(suggestionId);
        set((state) => ({
          activeSuggestions: state.activeSuggestions.filter((s) => s.id !== suggestionId),
        }));
      } catch (e) {
        // 降级：resolve 失败不影响 UI，列表保持现状
        // R8：包裹 __DEV__，生产环境静默降级
        if (__DEV__) {
          console.warn('[teacher-suggestion-store] skipSuggestion 失败', e);
        }
      }
    },

    clearSuggestions: () => {
      set({ activeSuggestions: [] });
    },
  }),
);

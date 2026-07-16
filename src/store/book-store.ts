import { create } from 'zustand';
import type { Manuscript, Chapter } from '../types/db';
import { listManuscripts, getManuscript, listChapters, getChapter } from '../db/dao/basic-dao';
import { getLatestDiagnosis } from '../db/dao/diagnosis-dao';

/**
 * 章节诊断快照，用于在 manuscript-detail 页展示每章的诊断状态
 */
export interface ChapterDiagnosisSnapshot {
  chapterId: string;
  diagnosedAt: number | null;
  syndromeCount: number;
  severityCount: { L1: number; L2: number; L3: number };
  topSyndrome: string | null;
}

/**
 * 作品/书架共享状态
 *
 * 各页面通过 subscribe 该 store 实现跨页数据联动：
 * - bookshelf.tsx: 读取 manuscripts 列表，focus 时调用 loadManuscripts()
 * - manuscript-detail.tsx: 读取 chaptersCache[msId]，focus 时调用 loadChapters(msId)
 * - chapter-editor.tsx: 诊断完成后调用 updateChapterDiagnosis() 更新缓存
 * - chat/index.tsx: 诊断完成后调用 refreshChapterDiagnosis() 通知其他页面
 * - project-settings.tsx: 保存后调用 updateManuscriptInfo() 更新缓存
 */
interface BookState {
  /** 稿件列表（bookshelf 使用） */
  manuscripts: Manuscript[];
  /** 按 manuscriptId 索引的章节缓存 */
  chaptersCache: Record<string, Chapter[]>;
  /** 按 chapterId 索引的诊断快照 */
  chapterDiagnoses: Record<string, ChapterDiagnosisSnapshot>;
  /** 全局版本号，每次数据变更 +1，用于触发依赖方刷新 */
  version: number;

  // ---------- 稿件操作 ----------
  /** 加载全部稿件列表 */
  loadManuscripts: () => Promise<void>;
  /** 增量添加稿件（创建后直接推入缓存，无需重新拉取全量） */
  addManuscript: (manuscript: Manuscript) => void;
  /** 更新单个稿件信息（项目设置保存后） */
  updateManuscriptInfo: (id: string, partial: Partial<Pick<Manuscript, 'title' | 'description' | 'genre'>>) => void;
  /** 移除稿件（删除后） */
  removeManuscript: (id: string) => void;

  // ---------- 章节操作 ----------
  /** 加载某稿件的全部章节 */
  loadChapters: (manuscriptId: string) => Promise<void>;
  /** 增量添加章节 */
  addChapter: (manuscriptId: string, chapter: Chapter) => void;
  /** 更新单个章节（编辑器保存后） */
  updateChapterInfo: (manuscriptId: string, chapterId: string, partial: Partial<Pick<Chapter, 'title' | 'word_count' | 'status' | 'last_diagnosed_at'>>) => void;
  /** 刷新单个章节的诊断快照 */
  refreshChapterDiagnosis: (chapterId: string) => Promise<void>;
  /** 直接设置章节诊断快照 */
  updateChapterDiagnosis: (chapterId: string, snapshot: Partial<ChapterDiagnosisSnapshot>) => void;
  /** 版本号+1（用于触发其他页面的 useEffect 刷新） */
  bumpVersion: () => void;
}

export const useBookStore = create<BookState>((set, get) => ({
  manuscripts: [],
  chaptersCache: {},
  chapterDiagnoses: {},
  version: 0,

  loadManuscripts: async () => {
    try {
      const manuscripts = await listManuscripts();
      set({ manuscripts });
    } catch (e) {
      console.warn('[book-store] 加载稿件列表失败', e);
    }
  },

  addManuscript: (manuscript: Manuscript) => {
    set((state) => ({
      manuscripts: [manuscript, ...state.manuscripts],
      version: state.version + 1,
    }));
  },

  updateManuscriptInfo: (id: string, partial) => {
    set((state) => ({
      manuscripts: state.manuscripts.map((m) =>
        m.id === id ? { ...m, ...partial } : m,
      ),
      version: state.version + 1,
    }));
  },

  removeManuscript: (id: string) => {
    set((state) => ({
      manuscripts: state.manuscripts.filter((m) => m.id !== id),
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      chaptersCache: (() => {
        const { [id]: _, ...rest } = state.chaptersCache;
        return rest;
      })(),
      version: state.version + 1,
    }));
  },

  loadChapters: async (manuscriptId: string) => {
    try {
      const chapters = await listChapters(manuscriptId);
      set((state) => ({
        chaptersCache: { ...state.chaptersCache, [manuscriptId]: chapters },
      }));
    } catch (e) {
      console.warn('[book-store] 加载章节列表失败', e);
    }
  },

  addChapter: (manuscriptId: string, chapter: Chapter) => {
    set((state) => {
      const existing = state.chaptersCache[manuscriptId] || [];
      return {
        chaptersCache: {
          ...state.chaptersCache,
          [manuscriptId]: [...existing, chapter],
        },
        version: state.version + 1,
      };
    });
  },

  updateChapterInfo: (manuscriptId, chapterId, partial) => {
    set((state) => {
      const existing = state.chaptersCache[manuscriptId] || [];
      return {
        chaptersCache: {
          ...state.chaptersCache,
          [manuscriptId]: existing.map((ch) =>
            ch.id === chapterId ? { ...ch, ...partial } : ch,
          ),
        },
        version: state.version + 1,
      };
    });
  },

  refreshChapterDiagnosis: async (chapterId: string) => {
    try {
      const chapter = await getChapter(chapterId);
      if (!chapter) return;

      // 找到该章节对应的 session_id
      const { getOrCreateSessionForManuscript } = await import('../db/dao/basic-dao');
      const sessionId = await getOrCreateSessionForManuscript(chapter.manuscript_id, chapterId);
      const diagnosis = await getLatestDiagnosis(sessionId);

      const snapshot: ChapterDiagnosisSnapshot = {
        chapterId,
        diagnosedAt: chapter.last_diagnosed_at,
        syndromeCount: diagnosis?.syndromes
          ? (typeof diagnosis.syndromes === 'string'
              ? JSON.parse(diagnosis.syndromes).length
              : (diagnosis.syndromes as unknown[]).length)
          : 0,
        severityCount: { L1: 0, L2: 0, L3: 0 },
        topSyndrome: null,
      };

      if (diagnosis?.syndromes) {
        const syndromes = typeof diagnosis.syndromes === 'string'
          ? JSON.parse(diagnosis.syndromes)
          : diagnosis.syndromes;
        for (const s of syndromes) {
          const sev = s.severity as 'L1' | 'L2' | 'L3';
          if (sev === 'L1' || sev === 'L2' || sev === 'L3') {
            snapshot.severityCount[sev]++;
          }
        }
        if (syndromes.length > 0) {
          snapshot.topSyndrome = syndromes[0].name;
        }
      }

      set((state) => ({
        chapterDiagnoses: {
          ...state.chapterDiagnoses,
          [chapterId]: snapshot,
        },
        // 同时更新章节缓存中的 last_diagnosed_at
        chaptersCache: Object.fromEntries(
          Object.entries(state.chaptersCache).map(([msId, chs]) => [
            msId,
            chs.map((ch) =>
              ch.id === chapterId
                ? { ...ch, last_diagnosed_at: chapter.last_diagnosed_at }
                : ch,
            ),
          ]),
        ),
        version: state.version + 1,
      }));
    } catch (e) {
      console.warn('[book-store] 刷新章节诊断失败', e);
    }
  },

  updateChapterDiagnosis: (chapterId, partial) => {
    set((state) => ({
      chapterDiagnoses: {
        ...state.chapterDiagnoses,
        [chapterId]: {
          ...(state.chapterDiagnoses[chapterId] || {
            chapterId,
            diagnosedAt: null,
            syndromeCount: 0,
            severityCount: { L1: 0, L2: 0, L3: 0 },
            topSyndrome: null,
          }),
          ...partial,
        },
      },
      version: state.version + 1,
    }));
  },

  bumpVersion: () => {
    set((state) => ({ version: state.version + 1 }));
  },
}));

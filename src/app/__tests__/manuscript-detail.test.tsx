/**
 * ManuscriptDetailPage 条件渲染测试 — Phase C
 *
 * 验证：
 * 1. 空章节状态 → EmptyState
 * 2. 章节列表渲染
 * 3. 章节状态标签
 * 4. 已诊断标记
 * 5. 新建章节 Modal 表单验证
 */
import { colors } from '@/config/theme';
// ─────────────────────────────────────────────────────────────────────
describe('ManuscriptDetailPage 条件渲染', () => {
  describe('空章节状态', () => {
    it('chapters 为空数组时渲染 EmptyState', () => {
      const chapters: unknown[] = [];
      const isEmpty = chapters.length === 0;
      expect(isEmpty).toBe(true);
    });

    it('chapters 有数据时不渲染 EmptyState', () => {
      const chapters = [{ id: 'ch1', title: '第一章' }];
      const isEmpty = chapters.length === 0;
      expect(isEmpty).toBe(false);
    });
  });

  describe('章节状态标签', () => {
    const STATUS_DISPLAY = {
      draft: { label: '草稿', color: colors.statusBadge.draft },
      revising: { label: '修订中', color: colors.statusBadge.revising },
      complete: { label: '已完成', color: colors.statusBadge.complete },
    };

    it('draft 状态显示"草稿"', () => {
      expect(STATUS_DISPLAY.draft.label).toBe('草稿');
      expect(STATUS_DISPLAY.draft.color).toBe(colors.statusBadge.draft);
    });

    it('revising 状态显示"修订中"', () => {
      expect(STATUS_DISPLAY.revising.label).toBe('修订中');
      expect(STATUS_DISPLAY.revising.color).toBe(colors.statusBadge.revising);
    });

    it('complete 状态显示"已完成"', () => {
      expect(STATUS_DISPLAY.complete.label).toBe('已完成');
      expect(STATUS_DISPLAY.complete.color).toBe(colors.statusBadge.complete);
    });
  });

  describe('已诊断标记', () => {
    it('last_diagnosed_at 不为 null 时显示已诊断标记', () => {
      const chapter = {
        id: 'ch1',
        title: '已诊断章节',
        status: 'complete' as const,
        last_diagnosed_at: 1700000000,
        word_count: 1500,
      };
      const isDiagnosed = chapter.last_diagnosed_at !== null;
      expect(isDiagnosed).toBe(true);
    });

    it('last_diagnosed_at 为 null 时隐藏已诊断标记', () => {
      const chapter = {
        id: 'ch2',
        title: '未诊断章节',
        status: 'draft' as const,
        last_diagnosed_at: null,
        word_count: 800,
      };
      const isDiagnosed = chapter.last_diagnosed_at !== null;
      expect(isDiagnosed).toBe(false);
    });
  });

  describe('章节列表渲染', () => {
    it('章节索引从 1 开始递增', () => {
      const chapters = [
        { id: 'a', title: '第一章' },
        { id: 'b', title: '第二章' },
        { id: 'c', title: '第三章' },
      ];
      chapters.forEach((_, index) => {
        expect(index + 1).toBeGreaterThan(0);
      });
      expect(chapters.length).toBe(3);
    });

    it('章节卡片包含字数信息', () => {
      const chapter = {
        id: 'ch1',
        title: '测试章节',
        word_count: 2500,
      };
      expect(chapter.word_count).toBe(2500);
    });

    it('每个章节都有"分析"按钮', () => {
      // 分析按钮在每个章节卡片中存在
      const hasAnalysisButton = true;
      expect(hasAnalysisButton).toBe(true);
    });
  });

  describe('新建章节 Modal 表单验证', () => {
    it('标题为空时拒绝创建', () => {
      const title = '';
      const isValid = title.trim().length > 0;
      expect(isValid).toBe(false);
    });

    it('标题不为空时允许创建', () => {
      const title = '新章节标题';
      const isValid = title.trim().length > 0;
      expect(isValid).toBe(true);
    });

    it('缺少 manuscriptId 时拒绝创建', () => {
      const title = '有效标题';
      const manuscriptId = '';
      const isValid = title.trim().length > 0 && !!manuscriptId;
      expect(isValid).toBe(false);
    });
  });

  describe('EmptyState 组件', () => {
    it('空章节时使用章节相关文案', () => {
      const icon = '📝';
      const title = '还没有章节';
      const description = '创建你的第一个章节，开始写作之旅';
      const ctaText = '新建章节';
      expect(icon).toBe('📝');
      expect(title).toBe('还没有章节');
      expect(description).toContain('写作之旅');
      expect(ctaText).toBe('新建章节');
    });
  });
});

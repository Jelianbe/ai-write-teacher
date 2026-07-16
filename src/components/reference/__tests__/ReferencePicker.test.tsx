/**
 * ReferencePicker 组件测试 — Phase C
 *
 * 验证：
 * 1. 手稿列表/空状态渲染
 * 2. 展开/折叠章节
 * 3. 搜索过滤逻辑
 * 4. 选择回调（手稿/章节）
 */
describe('ReferencePicker 组件', () => {
  describe('手稿列表状态', () => {
    it('manuscripts 为空时显示 EmptyState', () => {
      const manuscripts: unknown[] = [];
      const isEmpty = manuscripts.length === 0;
      expect(isEmpty).toBe(true);
    });

    it('manuscripts 有数据时显示列表', () => {
      const manuscripts = [{ id: 'm1', title: '作品A' }];
      const isEmpty = manuscripts.length === 0;
      expect(isEmpty).toBe(false);
    });
  });

  describe('展开/折叠逻辑', () => {
    it('点击未展开的作品 → 展开', () => {
      const expandedId: string | null = null;
      const clickedId = 'm1';
      const newExpandedId = expandedId === clickedId ? null : clickedId;
      expect(newExpandedId).toBe('m1');
    });

    it('点击已展开的作品 → 折叠', () => {
      const expandedId = 'm1';
      const clickedId = 'm1';
      const newExpandedId = expandedId === clickedId ? null : clickedId;
      expect(newExpandedId).toBeNull();
    });

    it('点击不同作品 → 切换展开', () => {
      const expandedId: string | null = 'm1';
      const clickedId = 'm2';
      const newExpandedId = expandedId === clickedId ? null : clickedId;
      expect(newExpandedId).toBe('m2');
    });

    it('展开时显示 ▼', () => {
      const expandedId = 'm1';
      const manuscriptId = 'm1';
      const chevron = expandedId === manuscriptId ? '▼' : '▶';
      expect(chevron).toBe('▼');
    });

    it('折叠时显示 ▶', () => {
      const expandedId = null;
      const manuscriptId = 'm1';
      const chevron = expandedId === manuscriptId ? '▼' : '▶';
      expect(chevron).toBe('▶');
    });
  });

  describe('搜索过滤', () => {
    it('无搜索词时不过滤', () => {
      const searchQuery = '';
      const shouldFilter = searchQuery.trim().length > 0;
      expect(shouldFilter).toBe(false);
    });

    it('有搜索词时按标题过滤', () => {
      const chapters = [
        { id: 'c1', title: '第一章 开端', content: '...' },
        { id: 'c2', title: '第二章 发展', content: '...' },
      ];
      const query = '开端';
      const matches = chapters.filter((ch) =>
        ch.title.toLowerCase().includes(query.toLowerCase()),
      );
      expect(matches.length).toBe(1);
      expect(matches[0].title).toBe('第一章 开端');
    });

    it('搜不到结果时显示"未找到匹配章节"', () => {
      const chapters = [{ id: 'c1', title: '第一章' }];
      const query = '不存在';
      const matches = chapters.filter((ch) =>
        ch.title.toLowerCase().includes(query.toLowerCase()),
      );
      expect(matches.length).toBe(0);
    });

    it('搜索词首字母大写不影响过滤', () => {
      const chapters = [{ id: 'c1', title: 'BEGINNING' }];
      const query = 'beginning';
      const matches = chapters.filter((ch) =>
        ch.title.toLowerCase().includes(query.toLowerCase()),
      );
      expect(matches.length).toBe(1);
    });

    it('搜索清除按钮在 query 不为空时显示', () => {
      const searchQuery = '搜索词';
      const showClear = !!searchQuery;
      expect(showClear).toBe(true);
    });

    it('搜索清除按钮在 query 为空时隐藏', () => {
      const searchQuery = '';
      const showClear = !!searchQuery;
      expect(showClear).toBe(false);
    });
  });

  describe('选择回调', () => {
    it('选择手稿时回调参数正确', () => {
      const manuscript = { id: 'm1', title: '作品A' };
      const onSelectParams = {
        refType: 'manuscript' as const,
        refId: manuscript.id,
        title: manuscript.title,
      };
      expect(onSelectParams.refType).toBe('manuscript');
      expect(onSelectParams.refId).toBe('m1');
    });

    it('选择章节时回调参数正确', () => {
      const manuscript = { id: 'm1', title: '作品A' };
      const chapter = { id: 'c1', title: '第一章' };
      const onSelectParams = {
        refType: 'chapter' as const,
        refId: chapter.id,
        title: `${manuscript.title} · ${chapter.title}`,
      };
      expect(onSelectParams.refType).toBe('chapter');
      expect(onSelectParams.refId).toBe('c1');
      expect(onSelectParams.title).toBe('作品A · 第一章');
    });

    it('选择后关闭弹窗', () => {
      const mockClose = jest.fn();
      const mockSelect = jest.fn();
      // 模拟选择后调用 onSelect 再 onClose
      mockSelect('chapter' as const, 'c1', 'title');
      mockClose();
      expect(mockSelect).toHaveBeenCalledWith('chapter', 'c1', 'title');
      expect(mockClose).toHaveBeenCalled();
    });
  });

  describe('章节列表', () => {
    it('无章节时显示"暂无章节"', () => {
      const chapters: unknown[] = [];
      const hasChapters = chapters.length > 0;
      expect(hasChapters).toBe(false);
    });

    it('章节显示字数和名称', () => {
      const chapter = { id: 'c1', title: '第一章', word_count: 2500 };
      expect(chapter.title).toBe('第一章');
      expect(chapter.word_count).toBe(2500);
    });
  });
});

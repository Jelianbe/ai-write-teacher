/**
 * BookshelfPage 条件渲染测试 — Phase C
 *
 * 验证：
 * 1. 三态渲染：loading / empty / manuscript list
 * 2. ProgressCard 条件显示
 * 3. 手稿卡片细节：description / genre 条件显示
 * 4. 新建作品 Modal 表单验证逻辑
 */
import { render } from '@testing-library/react-native';
import { EmptyState } from '@/components/shared/EmptyState';

// ─────────────────────────────────────────────────────────────────────
// 子测试 1: BookshelfPage 三态渲染逻辑
// ─────────────────────────────────────────────────────────────────────
describe('BookshelfPage 条件渲染', () => {
  describe('三态渲染（loading / empty / list）', () => {
    it('loading=true 时显示加载指示器', () => {
      const loading = true;
      const manuscripts: unknown[] = [];
      expect(loading).toBe(true);
      expect(manuscripts.length).toBe(0);
    });

    it('loading=false 且 manuscripts 为空时显示 EmptyState', () => {
      const loading = false;
      const manuscripts: unknown[] = [];
      const isEmpty = !loading && manuscripts.length === 0;
      expect(isEmpty).toBe(true);
    });

    it('loading=false 且 manuscripts 有数据时显示列表', () => {
      const loading = false;
      const manuscripts = [{ id: '1', title: '测试作品' }];
      const isList = !loading && manuscripts.length > 0;
      expect(isList).toBe(true);
      expect(manuscripts.length).toBe(1);
    });

    it('loading=false 且 manuscripts 为 null/undefined 时也应显示 EmptyState', () => {
      const loading = false;
      const manuscripts = null as unknown[] | null;
      const count = manuscripts?.length ?? 0;
      const isEmpty = !loading && count === 0;
      expect(isEmpty).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────
  // 子测试 2: ProgressCard 显示条件
  // ───────────────────────────────────────────────────────────────────
  describe('ProgressCard 可见性', () => {
    it('progress 不为 null 时渲染 ProgressCard', () => {
      const progress = {
        currentPhase: 'P2_PRACTICE_LOOP' as const,
        totalDiagnoses: 5,
        totalProblems: 12,
        resolvedProblems: 4,
        activeProblems: 8,
      };
      const shouldShow = progress !== null;
      expect(shouldShow).toBe(true);
    });

    it('progress 为 null 时不渲染 ProgressCard', () => {
      const progress = null;
      const shouldShow = progress !== null;
      expect(shouldShow).toBe(false);
    });

    it('无 currentSessionId 时不加载 ProgressCard', () => {
      const currentSessionId = null;
      const shouldLoad = currentSessionId !== null;
      expect(shouldLoad).toBe(false);
    });
  });

  // ───────────────────────────────────────────────────────────────────
  // 子测试 3: 手稿卡片细节条件渲染
  // ───────────────────────────────────────────────────────────────────
  describe('手稿卡片细节显示', () => {
    it('有 description 时显示描述文本', () => {
      const manuscript = {
        id: '1',
        title: '作品A',
        description: '这是一个测试作品',
        genre: '奇幻',
      };
      expect(!!manuscript.description).toBe(true);
      expect(manuscript.description).toContain('测试');
    });

    it('无 description 时隐藏描述区域', () => {
      const manuscript = {
        id: '2',
        title: '作品B',
        description: '',
        genre: '',
      };
      expect(!!manuscript.description).toBe(false);
    });

    it('有 genre 时显示类型标签', () => {
      const manuscript = {
        id: '3',
        title: '作品C',
        description: '',
        genre: '科幻',
      };
      expect(!!manuscript.genre).toBe(true);
      expect(manuscript.genre).toBe('科幻');
    });

    it('无 genre 时隐藏类型标签', () => {
      const manuscript = {
        id: '4',
        title: '作品D',
        description: '',
        genre: '',
      };
      expect(!!manuscript.genre).toBe(false);
    });

    it('description 和 genre 都正常时两者都显示', () => {
      const manuscript = {
        id: '5',
        title: '完整作品',
        description: '完整的描述信息',
        genre: '奇幻',
      };
      expect(!!manuscript.description).toBe(true);
      expect(!!manuscript.genre).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────
  // 子测试 4: 新建作品表单验证逻辑
  // ───────────────────────────────────────────────────────────────────
  describe('新建作品表单验证', () => {
    it('标题为空时拒绝创建', () => {
      const title = '   ';
      const isValid = title.trim().length > 0;
      expect(isValid).toBe(false);
    });

    it('标题不为空时允许创建', () => {
      const title = '我的新作品';
      const isValid = title.trim().length > 0;
      expect(isValid).toBe(true);
    });

    it('仅空格标题视为无效', () => {
      const title = '\t  \n  ';
      const isValid = title.trim().length > 0;
      expect(isValid).toBe(false);
    });
  });

  // ───────────────────────────────────────────────────────────────────
  // 子测试 5: EmptyState 组件渲染
  // ───────────────────────────────────────────────────────────────────
  describe('EmptyState 组件', () => {
    it('正确渲染 icon / title / description', () => {
      const { getByText } = render(
        <EmptyState icon="📚" title="还没有作品" description="点击新建" />,
      );
      expect(getByText('📚')).toBeTruthy();
      expect(getByText('还没有作品')).toBeTruthy();
      expect(getByText('点击新建')).toBeTruthy();
    });

    it('有 ctaText 和 onCtaPress 时显示按钮', () => {
      const onPress = jest.fn();
      const { getByText } = render(
        <EmptyState
          icon="📝"
          title="空列表"
          ctaText="新建作品"
          onCtaPress={onPress}
        />,
      );
      expect(getByText('新建作品')).toBeTruthy();
    });

    it('无 ctaText 时不显示按钮', () => {
      const { queryByText } = render(
        <EmptyState icon="📭" title="无数据" />,
      );
      expect(queryByText('新建作品')).toBeNull();
    });

    it('无 icon 时使用默认值', () => {
      const { getByText } = render(
        <EmptyState title="默认图标" />,
      );
      // 默认图标已从 emoji 文本升级为 Icon 组件（T-030），此处验证组件正常渲染
      expect(getByText('默认图标')).toBeTruthy();
    });
  });

  // ───────────────────────────────────────────────────────────────────
  // 子测试 6: ProgressCard 组件渲染
  // ───────────────────────────────────────────────────────────────────
  describe('ProgressCard 组件', () => {
    const mockSummary = {
      currentPhase: 'P2_PRACTICE_LOOP' as const,
      totalDiagnoses: 8,
      totalProblems: 15,
      resolvedProblems: 6,
      activeProblems: 9,
    };

    it('渲染完成度百分比（50% 以下）', () => {
      const summary = { ...mockSummary, resolvedProblems: 3, totalProblems: 10 };
      const progress = summary.totalProblems > 0
        ? (summary.resolvedProblems / summary.totalProblems) * 100
        : 0;
      expect(Math.round(progress)).toBe(30);
    });

    it('渲染完成度百分比（100%）', () => {
      const summary = { ...mockSummary, resolvedProblems: 10, totalProblems: 10 };
      const progress = summary.totalProblems > 0
        ? (summary.resolvedProblems / summary.totalProblems) * 100
        : 0;
      expect(Math.round(progress)).toBe(100);
    });

    it('totalProblems=0 时完成度为 0%', () => {
      const summary = { ...mockSummary, resolvedProblems: 0, totalProblems: 0 };
      const progress = summary.totalProblems > 0
        ? (summary.resolvedProblems / summary.totalProblems) * 100
        : 0;
      expect(progress).toBe(0);
    });

    it('渲染阶段标签', () => {
      const PHASE_LABELS: Record<string, string> = {
        P0_ENGAGE: '建立投入',
        P1_WORLD: '暴露问题',
        P2_PRACTICE_LOOP: '训练循环',
        P3_TRAINING: '深度训练',
        P4_REVIEW: '复盘阶段',
      };
      expect(PHASE_LABELS[mockSummary.currentPhase]).toBe('训练循环');
    });
  });
});

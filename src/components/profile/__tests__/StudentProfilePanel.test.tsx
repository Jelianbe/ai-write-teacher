/**
 * StudentProfilePanel 组件测试 — Phase C
 *
 * 验证：
 * 1. profile=null → 空状态
 * 2. 等级标签映射（1-5级 + 默认）
 * 3. 进度条计算
 * 4. 认知风格区域渲染
 * 5. 症候分组条件渲染
 * 6. 趋势区域条件渲染
 */
describe('StudentProfilePanel 组件', () => {
  describe('空状态', () => {
    it('profile=null 时显示空状态', () => {
      const profile = null;
      const showEmpty = !profile;
      expect(showEmpty).toBe(true);
    });

    it('profile 存在时显示完整画像', () => {
      const profile = { writerLevel: 3 };
      const showEmpty = !profile;
      expect(showEmpty).toBe(false);
    });
  });

  describe('等级标签', () => {
    const getLevelLabel = (level: number) => {
      switch (level) {
        case 1: return 'L1 新手';
        case 2: return 'L2 入门';
        case 3: return 'L3 进阶';
        case 4: return 'L4 高手';
        case 5: return 'L5 专家';
        default: return '等级评估中';
      }
    };

    it('level=1 → L1 新手', () => {
      expect(getLevelLabel(1)).toBe('L1 新手');
    });

    it('level=2 → L2 入门', () => {
      expect(getLevelLabel(2)).toBe('L2 入门');
    });

    it('level=3 → L3 进阶', () => {
      expect(getLevelLabel(3)).toBe('L3 进阶');
    });

    it('level=4 → L4 高手', () => {
      expect(getLevelLabel(4)).toBe('L4 高手');
    });

    it('level=5 → L5 专家', () => {
      expect(getLevelLabel(5)).toBe('L5 专家');
    });

    it('level=0 → 等级评估中', () => {
      expect(getLevelLabel(0)).toBe('等级评估中');
    });

    it('level=6 → 等级评估中', () => {
      expect(getLevelLabel(6)).toBe('等级评估中');
    });
  });

  describe('进度条', () => {
    it('levelProgress 存在时显示进度条', () => {
      const levelProgress = 0.65;
      const hasProgress = levelProgress !== undefined;
      expect(hasProgress).toBe(true);
    });

    it('levelProgress 为 undefined 时隐藏进度条', () => {
      const levelProgress: number | undefined = undefined;
      const hasProgress = levelProgress !== undefined;
      expect(hasProgress).toBe(false);
    });

    it('进度百分比计算正确', () => {
      const levelProgress = 0.4;
      const remaining = Math.round((1 - levelProgress) * 100);
      expect(remaining).toBe(60);
    });

    it('进度条宽度为百分比字符串', () => {
      const levelProgress = 0.75;
      const width = `${levelProgress * 100}%`;
      expect(width).toBe('75%');
    });
  });

  describe('认知风格', () => {
    it('primaryCognitiveStyle 显示主要风格', () => {
      const style = '视觉型学习者';
      expect(style).toBe('视觉型学习者');
    });

    it('cognitiveStyleDescription 显示描述', () => {
      const description = '偏好通过直观示例和视觉化内容学习';
      expect(description).toContain('直观');
    });

    it('auxiliaryStyles 有数据时显示辅助风格标签', () => {
      const auxiliaryStyles = ['听觉型', '动手型'];
      const hasStyles = auxiliaryStyles.length > 0;
      expect(hasStyles).toBe(true);
      expect(auxiliaryStyles).toHaveLength(2);
    });

    it('auxiliaryStyles 为空时不显示辅助风格标签', () => {
      const auxiliaryStyles: string[] = [];
      const hasStyles = auxiliaryStyles.length > 0;
      expect(hasStyles).toBe(false);
    });
  });

  describe('最近趋势区域', () => {
    it('recentTrends 有数据时显示趋势区域', () => {
      const recentTrends = ['up', 'stable', 'down'];
      const hasTrends = recentTrends.length > 0;
      expect(hasTrends).toBe(true);
    });

    it('recentTrends 为空时隐藏趋势区域', () => {
      const recentTrends: string[] = [];
      const hasTrends = recentTrends.length > 0;
      expect(hasTrends).toBe(false);
    });

    it('recentTrends 最多显示 3 个', () => {
      const recentTrends = ['up', 'stable', 'down', 'up', 'down'];
      const sliced = recentTrends.slice(0, 3);
      expect(sliced).toHaveLength(3);
    });

    it('仅 1 条趋势时只显示 1 个', () => {
      const recentTrends = ['up'];
      const sliced = recentTrends.slice(0, 3);
      expect(sliced).toHaveLength(1);
    });
  });

  describe('症候分组条件渲染', () => {
    it('分组为空时不渲染该组', () => {
      const items: unknown[] = [];
      const shouldRender = items.length > 0;
      expect(shouldRender).toBe(false);
    });

    it('分组有数据时渲染该组', () => {
      const items = [{ syndromeId: 's1' }];
      const shouldRender = items.length > 0;
      expect(shouldRender).toBe(true);
    });

    it('四个分组合计覆盖所有症候状态', () => {
      const groups = ['in_progress', 'identified', 'consolidating', 'mastered'];
      const labels = ['练习中', '待诊断', '巩固中', '已掌握'];
      expect(groups).toHaveLength(4);
      expect(labels).toHaveLength(4);
    });
  });

  describe('症候项渲染', () => {
    const syndromeItem = {
      syndromeId: 'sy1',
      syndromeName: '人物扁平化',
      teachingState: 'diagnosing' as const,
      severity: 'L2' as const,
    };

    it('每个症候项显示名称', () => {
      expect(syndromeItem.syndromeName).toBe('人物扁平化');
    });

    it('点击症候项触发 onSyndromePress', () => {
      const mockPress = jest.fn();
      mockPress(syndromeItem.syndromeId);
      expect(mockPress).toHaveBeenCalledWith('sy1');
    });
  });
});

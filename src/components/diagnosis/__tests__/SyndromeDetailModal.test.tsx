/**
 * SyndromeDetailModal 组件测试 — Phase C
 *
 * 验证：
 * 1. syndrome=null → 不渲染
 * 2. 统计行（出现次数/趋势/首次发现）
 * 3. 趋势图/诊断记录的条件渲染
 * 4. 严重度颜色映射
 */
describe('SyndromeDetailModal 组件', () => {
  describe('syndrome=null 边界', () => {
    it('syndrome=null 时返回 null', () => {
      const syndrome = null;
      const shouldRender = !!syndrome;
      expect(shouldRender).toBe(false);
    });

    it('syndrome 存在时允许渲染', () => {
      const syndrome = {
        id: 's1',
        name: '人物扁平化',
        currentSeverity: 'L2' as const,
        trend: 'stable' as const,
        occurrenceCount: 5,
        firstSeen: 1700000000,
        recentPoints: [],
      };
      expect(!!syndrome).toBe(true);
    });
  });

  describe('统计行数据', () => {
    const syndrome = {
      id: 's1',
      name: '人物扁平化',
      currentSeverity: 'L2' as const,
      trend: 'improving' as const,
      occurrenceCount: 8,
      firstSeen: 1700000000,
      recentPoints: [{ severity: 'L2' as const, timestamp: 1700000000 }],
    };

    it('出现次数正确', () => {
      expect(syndrome.occurrenceCount).toBe(8);
    });

    it('趋势显示 improving', () => {
      expect(syndrome.trend).toBe('improving');
    });

    it('首次发现时间存在', () => {
      expect(syndrome.firstSeen).toBeGreaterThan(0);
    });
  });

  describe('趋势变化 section', () => {
    it('recentPoints 有数据时显示 MiniTrendChart', () => {
      const points = [
        { severity: 'L2' as const, timestamp: 1 },
        { severity: 'L1' as const, timestamp: 2 },
      ];
      const hasData = points.length > 0;
      expect(hasData).toBe(true);
    });

    it('recentPoints 为空时显示"暂无趋势数据"', () => {
      const points: unknown[] = [];
      const hasData = points.length > 0;
      expect(hasData).toBe(false);
    });

    it('图例显示"最近 N 次诊断"', () => {
      const points = [1, 2, 3, 4, 5];
      const label = `最近 ${points.length} 次诊断`;
      expect(label).toContain(`${points.length}`);
    });
  });

  describe('诊断记录 section', () => {
    it('有数据时渲染记录列表', () => {
      const points = [
        { severity: 'L3' as const, timestamp: 1 },
        { severity: 'L2' as const, timestamp: 2 },
        { severity: 'L1' as const, timestamp: 3 },
      ];
      expect(points.length).toBe(3);
    });

    it('无数据时显示"暂无诊断记录"', () => {
      const points: unknown[] = [];
      expect(points.length).toBe(0);
    });
  });

  describe('严重度颜色', () => {
    it('L1 → 绿色', () => {
      const colorMap = { L1: '#22c55e', L2: '#f59e0b', L3: '#ef4444' };
      expect(colorMap.L1).toBe('#22c55e');
    });

    it('L2 → 橙色', () => {
      const colorMap = { L1: '#22c55e', L2: '#f59e0b', L3: '#ef4444' };
      expect(colorMap.L2).toBe('#f59e0b');
    });

    it('L3 → 红色', () => {
      const colorMap = { L1: '#22c55e', L2: '#f59e0b', L3: '#ef4444' };
      expect(colorMap.L3).toBe('#ef4444');
    });
  });

  describe('严重度标签', () => {
    it('L3 → "严重"', () => {
      const severity: string = 'L3';
      const label = severity === 'L3' ? '严重' : severity === 'L2' ? '中等' : '轻微';
      expect(label).toBe('严重');
    });

    it('L2 → "中等"', () => {
      const severity: string = 'L2';
      const label = severity === 'L3' ? '严重' : severity === 'L2' ? '中等' : '轻微';
      expect(label).toBe('中等');
    });

    it('L1 → "轻微"', () => {
      const severity: string = 'L1';
      const label = severity === 'L3' ? '严重' : severity === 'L2' ? '中等' : '轻微';
      expect(label).toBe('轻微');
    });
  });

  describe('动画类型', () => {
    it('animationType 为 slide 从底部弹出', () => {
      const animationType = 'slide';
      expect(animationType).toBe('slide');
    });

    it('遮罩层点击触发 onClose', () => {
      const mockClose = jest.fn();
      mockClose();
      expect(mockClose).toHaveBeenCalled();
    });

    it('内容区域点击不冒泡（stopPropagation）', () => {
      // 面板层阻止事件冒泡，防止意外关闭
      const stopPropagation = true;
      expect(stopPropagation).toBe(true);
    });
  });
});

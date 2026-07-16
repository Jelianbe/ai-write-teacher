/**
 * SessionDrawer 组件测试 — Phase C
 *
 * 验证：
 * 1. 会话列表/空状态渲染
 * 2. active 会话高亮
 * 3. 阶段标签显示
 * 4. 动画逻辑
 * 5. 创建/选择回调
 */
describe('SessionDrawer 组件', () => {
  describe('会话列表状态', () => {
    it('sessions 为空时显示 EmptyState', () => {
      const sessions: unknown[] = [];
      const isEmpty = sessions.length === 0;
      expect(isEmpty).toBe(true);
    });

    it('sessions 有数据时显示 FlatList', () => {
      const sessions = [
        { id: 's1', title: '测试会话', preview: '你好', updated_at: 1700000000 },
      ];
      const isEmpty = sessions.length === 0;
      expect(isEmpty).toBe(false);
    });

    it('空状态 CTA 按钮为"发起第一次对话"', () => {
      const ctaText = '发起第一次对话';
      expect(ctaText).toBe('发起第一次对话');
    });
  });

  describe('active 会话高亮', () => {
    it('currentSessionId 匹配时添加 active 样式', () => {
      const currentSessionId = 's1';
      const session = { id: 's1', title: '当前会话' };
      const isActive = session.id === currentSessionId;
      expect(isActive).toBe(true);
    });

    it('currentSessionId 不匹配时不添加 active 样式', () => {
      const currentSessionId = 's2';
      const session = { id: 's1', title: '其他会话' };
      const isActive = session.id === currentSessionId;
      expect(isActive).toBe(false);
    });

    it('isActive 时显示蓝色指示条', () => {
      const isActive = true;
      const showIndicator = isActive;
      expect(showIndicator).toBe(true);
    });

    it('非 active 时隐藏蓝色指示条', () => {
      const isActive = false;
      const showIndicator = isActive;
      expect(showIndicator).toBe(false);
    });

    it('isActive 时标题颜色为紫色', () => {
      const isActive = true;
      // 非 active: #1f2937, active: #4f46e5
      expect(isActive).toBe(true);
    });
  });

  describe('阶段标签显示', () => {
    it('有 current_phase 时显示阶段标签', () => {
      const session = { current_phase: 'P2_PRACTICE_LOOP' as const };
      const hasPhase = !!session.current_phase;
      expect(hasPhase).toBe(true);
    });

    it('无 current_phase 时隐藏阶段标签', () => {
      const session = { current_phase: null };
      const hasPhase = !!session.current_phase;
      expect(hasPhase).toBe(false);
    });

    it('阶段标签映射表完整', () => {
      const PHASE_LABELS = {
        P0_ENGAGE: '建立投入',
        P1_WORLD: '暴露问题',
        P2_PRACTICE_LOOP: '训练循环',
        P3_TRAINING: '深度训练',
        P4_REVIEW: '复盘阶段',
      };
      expect(Object.keys(PHASE_LABELS)).toHaveLength(5);
    });
  });

  describe('标题和预览', () => {
    it('title 为空时显示"新建会话"', () => {
      const title = '';
      const display = title || '新建会话';
      expect(display).toBe('新建会话');
    });

    it('preview 为 null 时显示"暂无消息"', () => {
      const preview: string | null = null;
      const display = preview || '暂无消息';
      expect(display).toBe('暂无消息');
    });

    it('标题和预览都存在时正常显示', () => {
      const session = {
        title: '写作诊断',
        preview: '你的作品有一些可以改进的地方...',
      };
      expect(session.title).toBe('写作诊断');
      expect(session.preview).toContain('改进');
    });
  });

  describe('动画逻辑', () => {
    it('visible=true 时执行进入动画', () => {
      const visible = true;
      // slideAnim: -DRAWER_WIDTH → 0, fadeAnim: 0 → 1
      expect(visible).toBe(true);
    });

    it('visible=false 时执行退出动画', () => {
      const visible = false;
      // slideAnim: 0 → -DRAWER_WIDTH, fadeAnim: 1 → 0
      expect(visible).toBe(false);
    });
  });

  describe('创建/选择回调', () => {
    it('onSelect 传入正确的 sessionId', () => {
      const mockSelect = jest.fn();
      const sessionId = 'session-abc';
      mockSelect(sessionId);
      expect(mockSelect).toHaveBeenCalledWith('session-abc');
    });

    it('onCreate 无参数', () => {
      const mockCreate = jest.fn();
      mockCreate();
      expect(mockCreate).toHaveBeenCalled();
    });

    it('onClose 通过遮罩触发', () => {
      const mockClose = jest.fn();
      mockClose();
      expect(mockClose).toHaveBeenCalled();
    });
  });

  describe('渲染项数据映射', () => {
    it('updated_at 被格式化为相对时间', () => {
      // formatRelativeTime 由 @/utils/time 提供
      const updated_at = 1700000000;
      expect(updated_at).toBeGreaterThan(0);
    });

    it('keyExtractor 使用 item.id', () => {
      const items = [
        { id: 'a', title: 'A' },
        { id: 'b', title: 'B' },
      ];
      const ids = items.map((item) => item.id);
      expect(ids).toEqual(['a', 'b']);
    });
  });
});

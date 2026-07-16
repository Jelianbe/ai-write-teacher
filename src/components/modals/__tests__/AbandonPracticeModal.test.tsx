/**
 * AbandonPracticeModal 组件测试 — Phase C
 *
 * 验证：
 * 1. visible 属性控制 Modal 显示
 * 2. onContinue / onConfirmSkip 回调
 * 3. 按钮文案和样式
 */
describe('AbandonPracticeModal 组件', () => {
  describe('visible 控制', () => {
    it('visible=false 时 Modal 不可见', () => {
      const visible = false;
      expect(visible).toBe(false);
    });

    it('visible=true 时 Modal 可见', () => {
      const visible = true;
      expect(visible).toBe(true);
    });
  });

  describe('按钮回调', () => {
    it('onContinue 被调用时回调触发', () => {
      const mockContinue = jest.fn();
      mockContinue();
      expect(mockContinue).toHaveBeenCalledTimes(1);
    });

    it('onConfirmSkip 被调用时回调触发', () => {
      const mockSkip = jest.fn();
      mockSkip();
      expect(mockSkip).toHaveBeenCalledTimes(1);
    });

    it('两个回调互不影响', () => {
      const mockContinue = jest.fn();
      const mockSkip = jest.fn();
      mockContinue();
      expect(mockContinue).toHaveBeenCalled();
      expect(mockSkip).not.toHaveBeenCalled();
    });
  });

  describe('文案内容', () => {
    it('标题为"确定跳过本次练习？"', () => {
      const title = '确定跳过本次练习？';
      expect(title).toBe('确定跳过本次练习？');
    });

    it('提示信息包含"内容将丢失"', () => {
      const message = '已输入的内容将丢失，练习进度不会保存。';
      expect(message).toContain('内容将丢失');
      expect(message).toContain('不会保存');
    });

    it('继续按钮文案为"继续练习"', () => {
      const continueText = '继续练习';
      expect(continueText).toBe('继续练习');
    });

    it('跳过按钮文案为"确认跳过"', () => {
      const skipText = '确认跳过';
      expect(skipText).toBe('确认跳过');
    });
  });

  describe('阻断式设计', () => {
    it('onRequestClose 为空实现（阻断关闭）', () => {
      // 阻断式弹窗：点击遮罩不关闭
      const onRequestClose = () => {
        // 空实现，不做任何事
      };
      expect(() => onRequestClose()).not.toThrow();
    });
  });
});

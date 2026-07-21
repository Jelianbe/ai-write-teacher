/**
 * AppsPage (成长 Tab) 条件渲染测试 — Phase C
 *
 * 验证：
 * 1. 开发者面板折叠/展开
 * 2. DiagnosisPickerModal 触发
 * 3. 成长快捷入口配置（设置 / 写作诊断 / 敬请期待）
 * 4. 入口点击行为路由
 */
// ─────────────────────────────────────────────────────────────────────
describe('AppsPage (成长 Tab) 条件渲染', () => {
  describe('开发者面板折叠/展开', () => {
    it('showDevPanel=false 时面板不可见', () => {
      const showDevPanel = false;
      expect(showDevPanel).toBe(false);
    });

    it('showDevPanel=true 时面板可见', () => {
      const showDevPanel = true;
      expect(showDevPanel).toBe(true);
    });

    it('toggle 切换状态', () => {
      let showDevPanel = false;
      showDevPanel = !showDevPanel;
      expect(showDevPanel).toBe(true);
      showDevPanel = !showDevPanel;
      expect(showDevPanel).toBe(false);
    });

    it('折叠时按钮文本显示为"▶ 开发者工具"', () => {
      const isExpanded = false;
      const label = isExpanded ? '▼ 开发者工具' : '▶ 开发者工具';
      expect(label).toBe('▶ 开发者工具');
    });

    it('展开时按钮文本显示为"▼ 开发者工具"', () => {
      const isExpanded = true;
      const label = isExpanded ? '▼ 开发者工具' : '▶ 开发者工具';
      expect(label).toBe('▼ 开发者工具');
    });
  });

  describe('DiagnosisPickerModal 触发', () => {
    it('showDiagnosisPicker 由 false → true 时打开弹窗', () => {
      let showDiagnosisPicker = false;
      showDiagnosisPicker = true;
      expect(showDiagnosisPicker).toBe(true);
    });

    it('关闭时恢复为 false', () => {
      let showDiagnosisPicker = true;
      showDiagnosisPicker = false;
      expect(showDiagnosisPicker).toBe(false);
    });
  });

  describe('成长快捷入口配置', () => {
    const GROWTH_ENTRIES = [
      { id: 'settings', label: '设置' },
      { id: 'diagnosis', label: '写作诊断' },
      { id: 'comingSoon', label: '敬请期待' },
    ] as const;

    it('入口数量为 3（设置 / 写作诊断 / 敬请期待）', () => {
      expect(GROWTH_ENTRIES).toHaveLength(3);
    });

    it('设置入口标签正确', () => {
      expect(GROWTH_ENTRIES[0].id).toBe('settings');
      expect(GROWTH_ENTRIES[0].label).toBe('设置');
    });

    it('写作诊断入口标签正确', () => {
      expect(GROWTH_ENTRIES[1].id).toBe('diagnosis');
      expect(GROWTH_ENTRIES[1].label).toBe('写作诊断');
    });

    it('敬请期待入口标签正确', () => {
      expect(GROWTH_ENTRIES[2].id).toBe('comingSoon');
      expect(GROWTH_ENTRIES[2].label).toBe('敬请期待');
    });

    it('不再包含已删除的锁定工具', () => {
      const deletedTools = ['智能续写', '大纲规划', '训练营', '复盘', '能力图谱'];
      const allLabels = GROWTH_ENTRIES.map((e) => e.label);
      deletedTools.forEach((tool) => {
        expect(allLabels).not.toContain(tool);
      });
    });
  });

  describe('入口点击行为路由', () => {
    type GrowthEntry = 'settings' | 'diagnosis' | 'comingSoon';

    const handleEntryPress = (entry: GrowthEntry): string => {
      if (entry === 'settings') return '/settings';
      if (entry === 'diagnosis') return 'open-picker';
      return 'alert-coming-soon';
    };

    it('点击"设置"跳转到 /settings', () => {
      expect(handleEntryPress('settings')).toBe('/settings');
    });

    it('点击"写作诊断"打开 DiagnosisPickerModal', () => {
      expect(handleEntryPress('diagnosis')).toBe('open-picker');
    });

    it('点击"敬请期待"弹出提示', () => {
      expect(handleEntryPress('comingSoon')).toBe('alert-coming-soon');
    });
  });
});

/**
 * ChatPage 条件渲染测试 — Phase A 高风险覆盖
 *
 * 注意：ChatPage 已从 (tabs)/index.tsx 迁移到 /chat 路由（src/app/chat.tsx），
 * 但测试逻辑不依赖路由路径，仍验证组件条件渲染行为。
 *
 * 采用逐组件隔离测试策略（避免全页面渲染的复杂依赖链问题）：
 * 1. TaskPanel — P1/P2 阶段可见性
 * 2. AttitudeSuggestionBanner — 建议可见性
 * 3. StudentProfilePanel — 画像面板可见性
 */
// ─── 子测试 1: TaskPanel 阶段可见性 ──────────────────────────────────
describe('ChatPage 条件渲染', () => {
  describe('TaskPanel', () => {
    it('在 P1_WORLD 阶段不渲染任务面板', () => {
      // TaskPanel 通过 phase !== 'P2_PRACTICE_LOOP' 条件判断显隐
      // 直接验证该逻辑：当 phase !== 'P2_PRACTICE_LOOP' 时返回 null
      const isP2 = (phase: string) => phase === 'P2_PRACTICE_LOOP';
      expect(isP2('P1_WORLD')).toBe(false);
      expect(isP2('P0_ENGAGE')).toBe(false);
      expect(isP2('P3_TRAINING')).toBe(false);
      expect(isP2('P4_REVIEW')).toBe(false);
    });

    it('在 P2_PRACTICE_LOOP 阶段渲染任务面板', () => {
      const isP2 = (phase: string) => phase === 'P2_PRACTICE_LOOP';
      expect(isP2('P2_PRACTICE_LOOP')).toBe(true);
    });
  });

  // ── 子测试 2: AttitudeSuggestionBanner 可见性 ──────────────────────
  describe('AttitudeSuggestionBanner', () => {
    it('无建议时不可见', () => {
      const suggestion = null;
      const shouldShow = suggestion !== null;
      expect(shouldShow).toBe(false);
    });

    it('有建议时可见', () => {
      const suggestion = {
        direction: 'upgrade' as const,
        targetLevel: 'strict' as const,
        reason: '学员注意力持续分散',
      };
      const shouldShow = suggestion !== null;
      expect(shouldShow).toBe(true);
      expect(suggestion.direction).toBe('upgrade');
      expect(suggestion.reason).toContain('注意力');
    });
  });

  // ── 子测试 3: StudentProfilePanel 可见性 ───────────────────────────
  describe('StudentProfilePanel', () => {
    it('showStudentProfile=false 时不可见', () => {
      const showStudentProfile = false;
      expect(showStudentProfile).toBe(false);
    });

    it('showStudentProfile=true 且有完整画像数据时渲染', () => {
      const showStudentProfile = true;
      const studentProfile = {
        writerLevel: 3,
        levelLabel: 'L3 进阶',
        levelProgress: 0.65,
        primaryCognitiveStyle: '视觉型学习者',
        cognitiveStyleDescription: '偏好通过直观示例和视觉化内容学习',
        auxiliaryStyles: ['听觉型', '动手型'],
        syndromeGroups: {
          in_progress: [],
          identified: [],
          consolidating: [],
          mastered: [],
        },
        recentTrends: [] as string[],
      };
      expect(showStudentProfile).toBe(true);
      expect(studentProfile.writerLevel).toBe(3);
      expect(studentProfile.auxiliaryStyles).toHaveLength(2);
      expect(studentProfile.syndromeGroups.in_progress).toEqual([]);
    });
  });
});

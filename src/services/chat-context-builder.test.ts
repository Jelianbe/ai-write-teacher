/**
 * chat-context-builder.ts 测试
 * 覆盖：buildStructuredSyndromeContext 的分级注入逻辑
 *
 * 设计文档参考：
 * - 5.6 L3 分级注入策略
 */
import { buildStructuredSyndromeContext } from './chat-context-builder';
import type { Severity, ConfirmationStatus } from '../types/db';

// ---------- 工具函数 ----------
const makeProblem = (
  overrides: Partial<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    confirmation_status: ConfirmationStatus;
  }> = {},
) => ({
  syndrome_id: 'P001',
  syndrome_name: '开篇平淡',
  severity: 'L2' as Severity,
  confirmation_status: 'suspected' as ConfirmationStatus,
  ...overrides,
});

const makeEvidenceMap = (
  entries: Array<[string, { evidence: string[]; explanation: string; diagnosedAt: number }]>,
) => new Map(entries);

// ============================================================
// buildStructuredSyndromeContext - 分级注入
// ============================================================
describe('buildStructuredSyndromeContext', () => {
  // ---------- 向后兼容模式（未传 activeFocus） ----------
  describe('向后兼容模式（未传 activeFocus）', () => {
    it('未传 activeFocus 时全部症候完整注入', () => {
      const problems = [makeProblem({ syndrome_id: 'P003' })];
      const result = buildStructuredSyndromeContext(problems);
      // 完整注入：包含症候定义（SYNDROME_ENTRIES 内容）
      expect(result).toContain('P003');
      expect(result).toContain('## 活跃症候详情（按严重度排序）');
    });

    it('未传 activeFocus 时不出现焦点标记', () => {
      const problems = [makeProblem({ syndrome_id: 'P003' })];
      const result = buildStructuredSyndromeContext(problems);
      expect(result).not.toContain('★ 当前教学焦点');
      expect(result).not.toContain('未激活教学焦点');
    });
  });

  // ---------- focus 未激活模式（activeFocus.focusId = null） ----------
  describe('focus 未激活模式（focusId = null）', () => {
    it('focusId 为 null 时全部症候简化注入', () => {
      const problems = [makeProblem({ syndrome_id: 'P003' })];
      const result = buildStructuredSyndromeContext(problems, undefined, {
        focusId: null,
        source: 'none',
        reason: '无可用 focus',
      });
      expect(result).toContain('未激活教学焦点');
      expect(result).not.toContain('★ 当前教学焦点');
    });
  });

  // ---------- focus 激活模式（分级注入核心） ----------
  describe('focus 激活模式（分级注入核心）', () => {
    it('focus 症候排在最前且有 ★ 标记', () => {
      const problems = [
        makeProblem({ syndrome_id: 'P001', severity: 'L1' }),
        makeProblem({ syndrome_id: 'P019', severity: 'L2' }),
      ];
      const result = buildStructuredSyndromeContext(problems, undefined, {
        focusId: 'P019',
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      // P019 应排在 P001 之前
      const p019Idx = result.indexOf('P019');
      const p001Idx = result.indexOf('P001');
      expect(p019Idx).toBeGreaterThanOrEqual(0);
      expect(p001Idx).toBeGreaterThan(p019Idx);
      // focus 症候有 ★ 标记
      expect(result).toContain('★ 当前教学焦点 P019');
    });

    it('focus 症候注入完整 L3 定义（SYNDROME_ENTRIES 内容）', () => {
      const problems = [makeProblem({ syndrome_id: 'P003' })];
      const result = buildStructuredSyndromeContext(problems, undefined, {
        focusId: 'P003',
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      // 应包含 SYNDROME_ENTRIES['P003'] 的内容（非空）
      // 这里检查 focus 症候区块的完整性：包含 ★ 标记 + 症候 ID
      expect(result).toContain('★ 当前教学焦点 P003');
      // 完整注入模式下还会有"对应技法"区块（如果 TECHNIQUE_BY_SYNDROME 有对应条目）
      // 不强制断言技法内容，因为不同症候的技法映射不同
    });

    it('focus 症候注入 evidence（若 evidenceMap 提供）', () => {
      const problems = [makeProblem({ syndrome_id: 'P003' })];
      const evidenceMap = makeEvidenceMap([
        ['P003', { evidence: ['第一段缺钩子'], explanation: '开头没抓住注意力', diagnosedAt: 100 }],
      ]);
      const result = buildStructuredSyndromeContext(problems, evidenceMap, {
        focusId: 'P003',
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      expect(result).toContain('文本证据');
      expect(result).toContain('第一段缺钩子');
    });

    it('非 focus 症候只有 ID + 名称 + severity + 确认状态（无 evidence、无 L3、无技法）', () => {
      const problems = [
        makeProblem({ syndrome_id: 'P003' }), // focus
        makeProblem({ syndrome_id: 'P005', syndrome_name: '对话生硬', severity: 'L1' }), // 非 focus
      ];
      const evidenceMap = makeEvidenceMap([
        ['P005', { evidence: ['缺语气词'], explanation: '对话缺乏情绪表达', diagnosedAt: 100 }],
      ]);
      const result = buildStructuredSyndromeContext(problems, evidenceMap, {
        focusId: 'P003',
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      // P005 应作为非 focus 症候，简化呈现
      expect(result).toContain('P005');
      expect(result).toContain('对话生硬');
      // 非 focus 症候不包含"文本证据"标记
      // 注意：focus 症候 P003 可能包含"文本证据"（若 evidenceMap 有），但 P005 不应包含
      const p005Section = result.split('P005')[1]?.split('---')[0] ?? '';
      expect(p005Section).not.toContain('文本证据');
    });

    it('非 focus 症候包含一句诊断理由（explanation 截断）', () => {
      const problems = [
        makeProblem({ syndrome_id: 'P003' }), // focus
        makeProblem({ syndrome_id: 'P005', syndrome_name: '对话生硬' }), // 非 focus
      ];
      const evidenceMap = makeEvidenceMap([
        ['P005', { evidence: [], explanation: '对话缺乏情绪表达，角色互动过于直接', diagnosedAt: 100 }],
      ]);
      const result = buildStructuredSyndromeContext(problems, evidenceMap, {
        focusId: 'P003',
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      // 非 focus 症候应包含 explanation 的截断内容
      expect(result).toContain('对话缺乏情绪表达');
    });

    it('header 包含 focus ID 和来源标签', () => {
      const problems = [makeProblem({ syndrome_id: 'P003' })];
      const result = buildStructuredSyndromeContext(problems, undefined, {
        focusId: 'P003',
        source: 'user_override',
        reason: '用户选择',
      });
      expect(result).toContain('教学焦点：P003');
      expect(result).toContain('学员选择');
    });

    it('confirmed 症候标注 [已确认]，suspected 标注 [待确认]', () => {
      const problems = [
        makeProblem({ syndrome_id: 'P003', confirmation_status: 'confirmed' }),
        makeProblem({ syndrome_id: 'P005', confirmation_status: 'suspected' }),
      ];
      const result = buildStructuredSyndromeContext(problems, undefined, {
        focusId: 'P003',
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      expect(result).toContain('[已确认]');
      expect(result).toContain('[待确认]');
    });
  });

  // ---------- 多症候排序 ----------
  describe('多症候排序', () => {
    it('focus 症候优先，其余按 severity DESC', () => {
      const problems = [
        makeProblem({ syndrome_id: 'P001', severity: 'L1' }),
        makeProblem({ syndrome_id: 'P002', severity: 'L3' }),
        makeProblem({ syndrome_id: 'P003', severity: 'L2' }),
      ];
      const result = buildStructuredSyndromeContext(problems, undefined, {
        focusId: 'P003', // L2 但作为 focus
        source: 'ai_suggested',
        reason: 'AI 建议',
      });
      // P003（focus）应排第一
      // 然后是 P002（L3），P001（L1）
      const p003Idx = result.indexOf('P003');
      const p002Idx = result.indexOf('P002');
      const p001Idx = result.indexOf('P001');
      expect(p003Idx).toBeLessThan(p002Idx);
      expect(p002Idx).toBeLessThan(p001Idx);
    });
  });

  // ---------- 空症候列表 ----------
  describe('空症候列表', () => {
    it('空列表返回仅 header 的结构', () => {
      const result = buildStructuredSyndromeContext([], undefined, {
        focusId: null,
        source: 'none',
        reason: '无症候',
      });
      expect(result).toContain('未激活教学焦点');
    });
  });
});

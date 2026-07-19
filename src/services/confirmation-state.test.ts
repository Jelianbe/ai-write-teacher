/**
 * confirmation-state 单元测试
 *
 * 目标：覆盖 P3-2 诊断确认状态机的所有纯函数：
 *   - classifyResponse: 关键词分类学员回应（5 种类型 + 优先级 + 默认 skip）
 *   - transition: 状态迁移（agree / partial_agree / dispute / skip / reject）
 *   - downgradeSeverity: severity 降档
 *   - getConfirmationPhrase: 确认话术生成
 *   - createConfirmationEntry / createConfirmationEntries: 初始条目构造
 *
 * 所有被测函数均为纯函数，无需 mock 任何依赖。
 */

import {
  classifyResponse,
  transition,
  downgradeSeverity,
  getConfirmationPhrase,
  createConfirmationEntry,
  createConfirmationEntries,
} from './confirmation-state';
import type {
  ConfirmationEntry,
  ConfirmationStatus,
  StudentResponse,
  TransitionResult,
} from './confirmation-state';
import type { Severity } from '../types/db';

// 构造一个 awaiting 状态的 entry，便于 transition 测试复用
function makeAwaitingEntry(overrides: Partial<ConfirmationEntry> = {}): ConfirmationEntry {
  return {
    syndromeId: 'S001',
    syndromeName: '逻辑跳跃',
    severity: 'L2',
    status: 'awaiting',
    rejectCount: 0,
    isReconfirmed: false,
    ...overrides,
  };
}

// ============================================================================
// classifyResponse
// ============================================================================

describe('classifyResponse', () => {
  // ---------- 5 种回应类型 ----------

  describe('agree - 学员明确同意', () => {
    it('"对" → agree', () => {
      expect(classifyResponse('对')).toBe('agree');
    });

    it('"是的" → agree', () => {
      expect(classifyResponse('是的')).toBe('agree');
    });

    it('"你说得对" → agree', () => {
      expect(classifyResponse('你说得对')).toBe('agree');
    });

    it('"没错" → agree', () => {
      expect(classifyResponse('没错')).toBe('agree');
    });

    it('"确实是这样" → agree', () => {
      expect(classifyResponse('确实是这样')).toBe('agree');
    });

    it('"我也觉得" → agree', () => {
      expect(classifyResponse('我也觉得')).toBe('agree');
    });

    it('"有道理" → agree', () => {
      expect(classifyResponse('有道理')).toBe('agree');
    });

    it('"我觉得是的" → agree', () => {
      expect(classifyResponse('我觉得是的')).toBe('agree');
    });
  });

  describe('partial_agree - 部分同意', () => {
    it('"有一点但需要补充" → partial_agree', () => {
      expect(classifyResponse('有一点但需要补充')).toBe('partial_agree');
    });

    it('"部分对" → partial_agree', () => {
      expect(classifyResponse('部分对')).toBe('partial_agree');
    });

    it('"有点道理但是..." → partial_agree', () => {
      expect(classifyResponse('有点道理但是要补充')).toBe('partial_agree');
    });

    it('"部分认同" → partial_agree', () => {
      expect(classifyResponse('部分认同你的看法')).toBe('partial_agree');
    });
  });

  describe('dispute - 学员质疑', () => {
    it('"你再看看" → dispute', () => {
      expect(classifyResponse('你再看看吧')).toBe('dispute');
    });

    it('"你再想想" → dispute', () => {
      expect(classifyResponse('你再想想')).toBe('dispute');
    });

    it('"真的是这样吗" → dispute', () => {
      expect(classifyResponse('真的是这样吗')).toBe('dispute');
    });

    it('"也许是" → dispute', () => {
      expect(classifyResponse('也许是别的')).toBe('dispute');
    });

    it('"我觉得可能是" → dispute', () => {
      expect(classifyResponse('我觉得可能是')).toBe('dispute');
    });

    it('"有没有可能是" → dispute', () => {
      expect(classifyResponse('有没有可能是')).toBe('dispute');
    });
  });

  describe('skip - 转移话题/沉默', () => {
    it('"继续" → skip', () => {
      expect(classifyResponse('继续')).toBe('skip');
    });

    it('"然后呢" → skip', () => {
      expect(classifyResponse('然后呢')).toBe('skip');
    });

    it('"下一步" → skip', () => {
      expect(classifyResponse('下一步')).toBe('skip');
    });

    it('"好的" → skip', () => {
      expect(classifyResponse('好的')).toBe('skip');
    });

    it('"知道了" → skip', () => {
      expect(classifyResponse('知道了')).toBe('skip');
    });

    it('"跳过" → skip', () => {
      expect(classifyResponse('跳过')).toBe('skip');
    });

    it('"ok" 小写 → skip', () => {
      expect(classifyResponse('ok')).toBe('skip');
    });
  });

  describe('reject - 学员明确否定', () => {
    it('"不对" → reject', () => {
      expect(classifyResponse('不对')).toBe('reject');
    });

    it('"完全不是" → reject', () => {
      expect(classifyResponse('完全不是')).toBe('reject');
    });

    it('"不是这个" → reject', () => {
      expect(classifyResponse('不是这个')).toBe('reject');
    });

    it('"不是这样的" → reject', () => {
      expect(classifyResponse('不是这样的')).toBe('reject');
    });

    it('"搞错了" → reject', () => {
      expect(classifyResponse('搞错了')).toBe('reject');
    });

    it('"错了吧" → reject', () => {
      expect(classifyResponse('错了吧')).toBe('reject');
    });

    it('"你没懂" → reject', () => {
      expect(classifyResponse('你没懂')).toBe('reject');
    });

    it('单字"不" → reject', () => {
      expect(classifyResponse('不')).toBe('reject');
    });

    it('"不是" → reject', () => {
      expect(classifyResponse('不是')).toBe('reject');
    });
  });

  // ---------- 优先级 reject > dispute > partial_agree > skip > agree ----------

  describe('优先级 reject > dispute > partial_agree > skip > agree', () => {
    it('reject 优先于 dispute: "不对，你再看看" → reject', () => {
      expect(classifyResponse('不对，你再看看')).toBe('reject');
    });

    it('reject 优先于 partial_agree: "不对，有一点道理" → reject', () => {
      expect(classifyResponse('不对，有一点道理')).toBe('reject');
    });

    it('reject 优先于 skip: "不对，继续" → reject', () => {
      expect(classifyResponse('不对，继续')).toBe('reject');
    });

    it('reject 优先于 agree: "不对，你说得对" → reject', () => {
      expect(classifyResponse('不对，你说得对')).toBe('reject');
    });

    it('dispute 优先于 partial_agree: "你再看看，有一点道理" → dispute', () => {
      expect(classifyResponse('你再看看，有一点道理')).toBe('dispute');
    });

    it('dispute 优先于 skip: "你再看看，继续" → dispute', () => {
      expect(classifyResponse('你再看看，继续')).toBe('dispute');
    });

    it('dispute 优先于 agree: "你再看看，对" → dispute', () => {
      expect(classifyResponse('你再看看，对')).toBe('dispute');
    });

    it('partial_agree 优先于 skip: "有一点，然后呢" → partial_agree', () => {
      expect(classifyResponse('有一点，然后呢')).toBe('partial_agree');
    });

    it('partial_agree 优先于 agree: "部分对，是的" → partial_agree', () => {
      expect(classifyResponse('部分对，是的')).toBe('partial_agree');
    });

    it('skip 优先于 agree: "好的，对" → skip', () => {
      expect(classifyResponse('好的，对')).toBe('skip');
    });
  });

  // ---------- 默认 skip ----------

  describe('默认 skip', () => {
    it('空字符串 → skip', () => {
      expect(classifyResponse('')).toBe('skip');
    });

    it('纯空白 → skip', () => {
      expect(classifyResponse('   \n\t  ')).toBe('skip');
    });

    it('无关内容 → skip', () => {
      expect(classifyResponse('今天天气真好')).toBe('skip');
    });

    it('英文大小写归一: "OK" → skip (匹配 "ok")', () => {
      expect(classifyResponse('OK')).toBe('skip');
    });
  });
});

// ============================================================================
// transition
// ============================================================================

describe('transition', () => {
  // ---------- agree ----------

  describe('agree', () => {
    it('awaiting → confirmed, canStartTraining=true, nextAction=start_training', () => {
      const entry = makeAwaitingEntry({ syndromeId: 'S001', severity: 'L2' });
      const result = transition(entry, 'agree');

      expect(result.newStatus).toBe('confirmed');
      expect(result.adjustedSeverity).toBe('L2');
      expect(result.canStartTraining).toBe(true);
      expect(result.nextAction).toBe('start_training');
      expect(result.llmContext).toContain('awaiting→confirmed');
      expect(result.llmContext).toContain('S001');
    });

    it('contested → confirmed (追加证据后认可)', () => {
      const entry = makeAwaitingEntry({
        syndromeId: 'S002',
        status: 'contested',
        severity: 'L3',
      });
      const result = transition(entry, 'agree');

      expect(result.newStatus).toBe('confirmed');
      expect(result.adjustedSeverity).toBe('L3');
      expect(result.canStartTraining).toBe(true);
      expect(result.nextAction).toBe('start_training');
      expect(result.llmContext).toContain('contested→confirmed');
      expect(result.llmContext).toContain('S002');
    });

    it('不修改原 entry (纯函数)', () => {
      const entry = makeAwaitingEntry({ status: 'awaiting' });
      const snapshot: ConfirmationEntry = { ...entry };
      transition(entry, 'agree');
      expect(entry).toEqual(snapshot);
    });
  });

  // ---------- partial_agree ----------

  describe('partial_agree', () => {
    it('L3 → tentative, severity L3→L2, nextAction=lower_severity_train', () => {
      const entry = makeAwaitingEntry({ severity: 'L3' });
      const result = transition(entry, 'partial_agree');

      expect(result.newStatus).toBe('tentative');
      expect(result.adjustedSeverity).toBe('L2');
      expect(result.canStartTraining).toBe(true);
      expect(result.nextAction).toBe('lower_severity_train');
      expect(result.llmContext).toContain('awaiting→tentative');
      expect(result.llmContext).toContain('L3→L2');
    });

    it('L2 → tentative, severity L2→L1', () => {
      const entry = makeAwaitingEntry({ severity: 'L2' });
      const result = transition(entry, 'partial_agree');

      expect(result.newStatus).toBe('tentative');
      expect(result.adjustedSeverity).toBe('L1');
      expect(result.canStartTraining).toBe(true);
      expect(result.nextAction).toBe('lower_severity_train');
      expect(result.llmContext).toContain('L2→L1');
    });

    it('L1 → tentative, severity L1→L1 (已是最小不降级)', () => {
      const entry = makeAwaitingEntry({ severity: 'L1' });
      const result = transition(entry, 'partial_agree');

      expect(result.newStatus).toBe('tentative');
      expect(result.adjustedSeverity).toBe('L1');
      expect(result.canStartTraining).toBe(true);
      expect(result.nextAction).toBe('lower_severity_train');
      expect(result.llmContext).toContain('L1→L1');
    });
  });

  // ---------- dispute ----------

  describe('dispute', () => {
    it('awaiting → contested, canStartTraining=false, nextAction=re_evaluate', () => {
      const entry = makeAwaitingEntry({ syndromeId: 'SD', severity: 'L2' });
      const result = transition(entry, 'dispute');

      expect(result.newStatus).toBe('contested');
      expect(result.adjustedSeverity).toBe('L2');
      expect(result.canStartTraining).toBe(false);
      expect(result.nextAction).toBe('re_evaluate');
      expect(result.llmContext).toContain('awaiting→contested');
      expect(result.llmContext).toContain('SD');
    });
  });

  // ---------- skip ----------

  describe('skip', () => {
    it('awaiting → unconfirmed, canStartTraining=false, nextAction=skip_training', () => {
      const entry = makeAwaitingEntry({ syndromeId: 'SS', severity: 'L1' });
      const result = transition(entry, 'skip');

      expect(result.newStatus).toBe('unconfirmed');
      expect(result.adjustedSeverity).toBe('L1');
      expect(result.canStartTraining).toBe(false);
      expect(result.nextAction).toBe('skip_training');
      expect(result.llmContext).toContain('awaiting→unconfirmed');
      expect(result.llmContext).toContain('SS');
    });
  });

  // ---------- reject ----------

  describe('reject', () => {
    it('首次 reject (rejectCount=0) → rejected, 不触发 isDoubleReject', () => {
      const entry = makeAwaitingEntry({ syndromeId: 'R1', rejectCount: 0 });
      const result = transition(entry, 'reject');

      expect(result.newStatus).toBe('rejected');
      expect(result.adjustedSeverity).toBe('L2');
      expect(result.canStartTraining).toBe(false);
      expect(result.nextAction).toBe('collect_info');
      expect(result.llmContext).toContain('awaiting→rejected');
      // 第一次 reject 提示"如果同一轮再次 reject"（条件式），但不含 isDoubleReject 特征话术
      expect(result.llmContext).toContain('如果同一轮再次 reject');
      expect(result.llmContext).not.toContain('我的判断可能有偏差');
      expect(result.llmContext).not.toMatch(/第\d+次/);
    });

    it('第 2 次 reject (rejectCount=1) → 触发 isDoubleReject，本轮不再提及', () => {
      const entry = makeAwaitingEntry({ syndromeId: 'R2', rejectCount: 1 });
      const result = transition(entry, 'reject');

      expect(result.newStatus).toBe('rejected');
      expect(result.nextAction).toBe('collect_info');
      expect(result.canStartTraining).toBe(false);
      expect(result.llmContext).toContain('awaiting→rejected');
      expect(result.llmContext).toContain('第2次');
      expect(result.llmContext).toContain('不再提及');
      // isDoubleReject 特征：明确放弃争辩
      expect(result.llmContext).toContain('我的判断可能有偏差');
      // 不再使用条件式话术
      expect(result.llmContext).not.toContain('如果同一轮再次 reject');
    });

    it('第 3 次 reject (rejectCount=2) → 仍触发 isDoubleReject', () => {
      const entry = makeAwaitingEntry({ syndromeId: 'R3', rejectCount: 2 });
      const result = transition(entry, 'reject');

      expect(result.newStatus).toBe('rejected');
      expect(result.llmContext).toContain('第3次');
      expect(result.llmContext).toContain('不再提及');
      expect(result.llmContext).toContain('我的判断可能有偏差');
    });
  });

  // ---------- 返回值结构完整性 ----------

  describe('返回值结构', () => {
    it('所有 response 都返回完整的 TransitionResult', () => {
      const responses: StudentResponse[] = [
        'agree',
        'partial_agree',
        'dispute',
        'skip',
        'reject',
      ];
      const entry = makeAwaitingEntry();

      for (const r of responses) {
        const result: TransitionResult = transition(entry, r);
        expect(result).toHaveProperty('newStatus');
        expect(result).toHaveProperty('adjustedSeverity');
        expect(result).toHaveProperty('canStartTraining');
        expect(result).toHaveProperty('nextAction');
        expect(result).toHaveProperty('llmContext');
        expect(typeof result.llmContext).toBe('string');
        expect(result.llmContext.length).toBeGreaterThan(0);
      }
    });
  });
});

// ============================================================================
// downgradeSeverity
// ============================================================================

describe('downgradeSeverity', () => {
  it('L3 → L2', () => {
    expect(downgradeSeverity('L3')).toBe('L2');
  });

  it('L2 → L1', () => {
    expect(downgradeSeverity('L2')).toBe('L1');
  });

  it('L1 → L1 (已是最小)', () => {
    expect(downgradeSeverity('L1')).toBe('L1');
  });

  it('返回类型为 Severity', () => {
    const result: Severity = downgradeSeverity('L3');
    expect(['L1', 'L2', 'L3']).toContain(result);
  });
});

// ============================================================================
// getConfirmationPhrase
// ============================================================================

describe('getConfirmationPhrase', () => {
  describe('各 ConfirmationStatus 返回值', () => {
    it('unconfirmed → 提示追加确认提问', () => {
      const phrase = getConfirmationPhrase('unconfirmed', 'N3');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('必须追加确认提问');
      expect(phrase).toContain('你认同吗');
    });

    it('awaiting → 等待学员回应', () => {
      const phrase = getConfirmationPhrase('awaiting', 'N3');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('等待学员回应');
      expect(phrase).toContain('学员说"对/是的"');
    });

    it('contested → 与 awaiting 相同提示', () => {
      const phrase = getConfirmationPhrase('contested', 'N3');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('等待学员回应');
    });

    it('confirmed → 已确认，进入训练', () => {
      const phrase = getConfirmationPhrase('confirmed', 'N3');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('已确认');
      expect(phrase).toContain('练习');
    });

    it('tentative → 部分同意，降低强度', () => {
      const phrase = getConfirmationPhrase('tentative', 'N3');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('部分同意');
      expect(phrase).toContain('降低强度');
    });

    it('revised → 已修正诊断，再次确认', () => {
      const phrase = getConfirmationPhrase('revised', 'N3');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('已修正诊断');
      expect(phrase).toContain('修正后的诊断');
    });
  });

  describe('rejected + level 特殊处理', () => {
    it('rejected + level=N2 → 包含"从零构建阶段"提示', () => {
      const phrase = getConfirmationPhrase('rejected', 'N2');
      expect(phrase).toContain('[确认话术]');
      expect(phrase).toContain('已否定');
      expect(phrase).toContain('先收集学员解释');
      expect(phrase).toContain('学员尚在从零构建阶段');
      expect(phrase).toContain('不做诊断确认流程');
    });

    it('rejected + level=N3 → 不含"从零构建阶段"提示', () => {
      const phrase = getConfirmationPhrase('rejected', 'N3');
      expect(phrase).toContain('已否定');
      expect(phrase).not.toContain('学员尚在从零构建阶段');
    });

    it('rejected + level=N4 → 不含"从零构建阶段"提示', () => {
      const phrase = getConfirmationPhrase('rejected', 'N4');
      expect(phrase).not.toContain('学员尚在从零构建阶段');
    });

    it('rejected + level 为其他值 (如空字符串) → 不含"从零构建阶段"提示', () => {
      const phrase = getConfirmationPhrase('rejected', '');
      expect(phrase).not.toContain('学员尚在从零构建阶段');
    });
  });

  describe('所有 status 都返回非空字符串', () => {
    const allStatuses: ConfirmationStatus[] = [
      'unconfirmed',
      'awaiting',
      'confirmed',
      'tentative',
      'contested',
      'revised',
      'rejected',
    ];

    for (const status of allStatuses) {
      it(`status="${status}" 返回非空 [确认话术] 字符串`, () => {
        const phrase = getConfirmationPhrase(status, 'N3');
        expect(typeof phrase).toBe('string');
        expect(phrase.length).toBeGreaterThan(0);
        expect(phrase.startsWith('[确认话术]')).toBe(true);
      });
    }
  });
});

// ============================================================================
// createConfirmationEntry
// ============================================================================

describe('createConfirmationEntry', () => {
  it('返回正确的初始状态', () => {
    const entry = createConfirmationEntry('P001', '逻辑跳跃', 'L3');

    expect(entry.syndromeId).toBe('P001');
    expect(entry.syndromeName).toBe('逻辑跳跃');
    expect(entry.severity).toBe('L3');
    expect(entry.status).toBe('unconfirmed');
    expect(entry.rejectCount).toBe(0);
    expect(entry.isReconfirmed).toBe(false);
  });

  it('不同 severity 都能正确构造', () => {
    const e1 = createConfirmationEntry('A', '症候A', 'L1');
    const e2 = createConfirmationEntry('B', '症候B', 'L2');
    const e3 = createConfirmationEntry('C', '症候C', 'L3');

    expect(e1.severity).toBe('L1');
    expect(e2.severity).toBe('L2');
    expect(e3.severity).toBe('L3');

    // 状态字段均一致为初始值
    for (const e of [e1, e2, e3]) {
      expect(e.status).toBe('unconfirmed');
      expect(e.rejectCount).toBe(0);
      expect(e.isReconfirmed).toBe(false);
    }
  });

  it('每次调用返回独立对象 (无引用共享)', () => {
    const a = createConfirmationEntry('X', 'X症候', 'L2');
    const b = createConfirmationEntry('Y', 'Y症候', 'L2');
    a.rejectCount = 99;
    a.status = 'rejected';

    expect(b.rejectCount).toBe(0);
    expect(b.status).toBe('unconfirmed');
  });

  it('空字符串参数也能正确构造', () => {
    const entry = createConfirmationEntry('', '', 'L1');
    expect(entry.syndromeId).toBe('');
    expect(entry.syndromeName).toBe('');
    expect(entry.severity).toBe('L1');
    expect(entry.status).toBe('unconfirmed');
  });
});

// ============================================================================
// createConfirmationEntries
// ============================================================================

describe('createConfirmationEntries', () => {
  it('空数组 → 空数组', () => {
    expect(createConfirmationEntries([])).toEqual([]);
  });

  it('批量创建保留所有字段且状态为初始值', () => {
    const syndromes = [
      { syndromeId: 'P001', syndromeName: '逻辑跳跃', severity: 'L3' as Severity },
      { syndromeId: 'P002', syndromeName: '论证不足', severity: 'L2' as Severity },
      { syndromeId: 'P003', syndromeName: '视角单一', severity: 'L1' as Severity },
    ];

    const entries = createConfirmationEntries(syndromes);

    expect(entries).toHaveLength(3);
    expect(entries[0]).toEqual({
      syndromeId: 'P001',
      syndromeName: '逻辑跳跃',
      severity: 'L3',
      status: 'unconfirmed',
      rejectCount: 0,
      isReconfirmed: false,
    });
    expect(entries[1]).toEqual({
      syndromeId: 'P002',
      syndromeName: '论证不足',
      severity: 'L2',
      status: 'unconfirmed',
      rejectCount: 0,
      isReconfirmed: false,
    });
    expect(entries[2]).toEqual({
      syndromeId: 'P003',
      syndromeName: '视角单一',
      severity: 'L1',
      status: 'unconfirmed',
      rejectCount: 0,
      isReconfirmed: false,
    });
  });

  it('批量创建保持传入顺序', () => {
    const syndromes = [
      { syndromeId: 'A', syndromeName: '甲', severity: 'L1' as Severity },
      { syndromeId: 'B', syndromeName: '乙', severity: 'L2' as Severity },
      { syndromeId: 'C', syndromeName: '丙', severity: 'L3' as Severity },
    ];

    const entries = createConfirmationEntries(syndromes);
    expect(entries.map(e => e.syndromeId)).toEqual(['A', 'B', 'C']);
    expect(entries.map(e => e.syndromeName)).toEqual(['甲', '乙', '丙']);
  });

  it('与 createConfirmationEntry 行为一致', () => {
    const syndromes = [
      { syndromeId: 'X1', syndromeName: 'X症候', severity: 'L2' as Severity },
    ];
    const batched = createConfirmationEntries(syndromes);
    const single = createConfirmationEntry('X1', 'X症候', 'L2');
    expect(batched[0]).toEqual(single);
  });
});

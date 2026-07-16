import {
  severityToRating,
  scheduleReview,
  createNewCard,
  isDue,
  daysUntilDue,
  formatRetrievability,
  formatFsrsInterval,
  serializeCard,
  deserializeCard,
} from '../fsrs-scheduler';
import type { FsrsCard } from '../fsrs-scheduler';

// --------------- severityToRating ---------------

describe('severityToRating', () => {
  test('L3 → rating 1 (Again)', () => {
    expect(severityToRating('L3')).toBe(1);
  });

  test('L2 → rating 2 (Hard)', () => {
    expect(severityToRating('L2')).toBe(2);
  });

  test('L1 → rating 3 (Good)', () => {
    expect(severityToRating('L1')).toBe(3);
  });

  test('未知 severity → 默认 3', () => {
    expect(severityToRating('L4')).toBe(3);
    expect(severityToRating('')).toBe(3);
  });
});

// --------------- createNewCard ---------------

describe('createNewCard', () => {
  test('创建新卡片默认状态', () => {
    const card = createNewCard('P001', 1700000000);
    expect(card.syndromeId).toBe('P001');
    expect(card.state).toBe('new');
    expect(card.reps).toBe(0);
    expect(card.lapses).toBe(0);
    expect(card.due).toBe(1700000000);
  });

  test('难度默认值', () => {
    const card = createNewCard('P001', 1000);
    expect(card.difficulty).toBeGreaterThan(0);
    expect(card.stability).toBeGreaterThan(0);
  });
});

// --------------- scheduleReview ---------------

describe('scheduleReview', () => {
  test('新卡 rating=4 (Easy) 进入 review 状态', () => {
    const card = createNewCard('P001', 1000000);
    const { card: result } = scheduleReview(card, 4, 2000000);
    expect(result.state).toBe('review');
    expect(result.reps).toBe(1);
    expect(result.lapses).toBe(0);
    expect(result.due).toBeGreaterThan(2000000);
  });

  test('新卡 rating=1 (Again) 进入 learning', () => {
    const card = createNewCard('P001', 1000000);
    const { card: result } = scheduleReview(card, 1, 2000000);
    expect(result.state).toBe('learning');
    expect(result.lapses).toBe(1);
    expect(result.due).toBeGreaterThan(2000000);
  });

  test('review 卡 rating=1 进入 relearning', () => {
    const card: FsrsCard = {
      syndromeId: 'P001',
      state: 'review',
      difficulty: 3,
      stability: 5,
      due: 900000,
      lastReview: 1000000,
      reps: 3,
      lapses: 1,
    };
    const { card: result } = scheduleReview(card, 1, 2000000);
    expect(result.state).toBe('relearning');
    expect(result.lapses).toBe(2);
  });

  test('review 卡 rating=4 保持 review', () => {
    const card: FsrsCard = {
      ...createNewCard('P001', 1000000),
      state: 'review',
      difficulty: 3,
      stability: 5,
      reps: 3,
    };
    const { card: result } = scheduleReview(card, 4, 2000000);
    expect(result.state).toBe('review');
    expect(result.reps).toBe(4);
  });

  test('稳定性随 rating 递增', () => {
    const baseCard: FsrsCard = {
      syndromeId: 'P001',
      state: 'review',
      difficulty: 3,
      stability: 10,
      due: 900000,
      lastReview: 1000000,
      reps: 5,
      lapses: 0,
    };
    const s1 = scheduleReview(baseCard, 1, 2000000).card.stability;
    const s2 = scheduleReview(baseCard, 2, 2000000).card.stability;
    const s3 = scheduleReview(baseCard, 3, 2000000).card.stability;
    const s4 = scheduleReview(baseCard, 4, 2000000).card.stability;
    // s1 (Again) < s2 (Hard) < s3 (Good) <= s4 (Easy)
    expect(s1).toBeLessThan(s3);
    expect(s2).toBeLessThanOrEqual(s4);
  });

  test('返回 review log', () => {
    const card = createNewCard('P001', 1000000);
    const { log } = scheduleReview(card, 3, 2000000);
    expect(log.rating).toBe(3);
    expect(log.reviewTime).toBe(2000000);
    expect(log.elapsedDays).toBeCloseTo(1000000 / 86400, 0);
    expect(log.scheduledDays).toBeGreaterThan(0);
  });
});

// --------------- isDue / daysUntilDue ---------------

describe('调度查询', () => {
  test('isDue: due <= now', () => {
    const card: FsrsCard = { ...createNewCard('P001', 0), due: 100 };
    expect(isDue(card, 100)).toBe(true);
    expect(isDue(card, 200)).toBe(true);
    expect(isDue(card, 99)).toBe(false);
  });

  test('daysUntilDue: 未来/过去/今天', () => {
    const DAY = 86400;
    const card: FsrsCard = { ...createNewCard('P001', 0), due: 100 * DAY };
    expect(daysUntilDue(card, 99 * DAY)).toBeGreaterThan(0);
    expect(daysUntilDue(card, 101 * DAY)).toBe(0); // 已过期 → 0
    expect(daysUntilDue(card, 100 * DAY)).toBe(0); // 刚好今天
  });
});

// --------------- formatRetrievability ---------------

describe('formatRetrievability', () => {
  const D = 86400;
  // r = 1 / (1 + elapsed / (s * 86400))

  test('高 (r >= 0.9)——近期复习', () => {
    // s=10, elapsed=0.5d → r = 1/(1+0.05) ≈ 0.952
    expect(formatRetrievability(10, 0.5 * D)).toBe('高');
  });

  test('中 (0.7 <= r < 0.9)', () => {
    // s=5, elapsed=1.5d → r = 1/(1+1.5/5) = 1/1.3 ≈ 0.769
    expect(formatRetrievability(5, 1.5 * D)).toBe('中');
  });

  test('低 (r < 0.7)——长时间未复习', () => {
    // s=1, elapsed=1d → r = 1/(1+1) = 0.5
    expect(formatRetrievability(1, 1 * D)).toBe('低');
  });
});

// --------------- formatFsrsInterval ---------------

describe('formatFsrsInterval', () => {
  const D = 86400;
  test('今天', () => expect(formatFsrsInterval(0)).toBe('今天'));
  test('明天', () => expect(formatFsrsInterval(D)).toBe('明天'));
  test('3 天后', () => expect(formatFsrsInterval(3 * D)).toBe('3 天后'));
  test('2 周后', () => expect(formatFsrsInterval(14 * D)).toBe('2 周后'));
  test('2 个月后', () => expect(formatFsrsInterval(60 * D)).toBe('2 个月后'));
  test('1 年后', () => expect(formatFsrsInterval(400 * D)).toBe('1 年后'));
});

// --------------- serialize / deserialize ---------------

describe('序列化/反序列化', () => {
  test('round-trip', () => {
    const card = createNewCard('P001', 1000);
    const reviewed = scheduleReview(card, 3, 2000).card;
    const serialized = serializeCard(reviewed);
    const restored = deserializeCard(serialized);
    expect(restored.syndromeId).toBe('P001');
    expect(restored.state).toBe(reviewed.state);
    expect(restored.reps).toBe(reviewed.reps);
  });

  test('deserialize 缺省值', () => {
    const restored = deserializeCard({});
    expect(restored.syndromeId).toBe('');
    expect(restored.state).toBe('new');
    expect(restored.difficulty).toBeGreaterThan(0);
    expect(restored.reps).toBe(0);
  });
});

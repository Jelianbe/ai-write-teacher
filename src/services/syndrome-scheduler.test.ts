/**
 * syndrome-scheduler 单元测试
 *
 * 覆盖症候调度服务的三大入口：
 * - processNewDiagnosis：新诊断到来时更新 FSRS 卡片
 * - getSchedulingInfo：分类到期/未到期症候并排序
 * - buildSchedulingText：生成注入 prompt 的调度文本
 */

import {
  processNewDiagnosis,
  getSchedulingInfo,
  buildSchedulingText,
} from './syndrome-scheduler';
import type { FsrsCard } from './fsrs-scheduler';

// ========== Mock DB ==========

const mockDb = {
  getFirstAsync: jest.fn(),
  runAsync: jest.fn(),
};

jest.mock('../db/index', () => ({
  getDb: jest.fn(() => Promise.resolve(mockDb)),
}));

// ========== Mock fsrs-scheduler ==========

jest.mock('./fsrs-scheduler', () => ({
  __esModule: true,
  createNewCard: jest.fn(),
  scheduleReview: jest.fn(),
  severityToRating: jest.fn(),
  isDue: jest.fn(),
  daysUntilDue: jest.fn(),
  formatRetrievability: jest.fn(),
  formatFsrsInterval: jest.fn(),
  serializeCard: jest.fn(),
  deserializeCard: jest.fn(),
}));

import {
  createNewCard,
  scheduleReview,
  severityToRating,
  isDue,
  daysUntilDue,
  formatRetrievability,
  formatFsrsInterval,
  serializeCard,
  deserializeCard,
} from './fsrs-scheduler';

// ========== 辅助 ==========

function makeCard(overrides: Partial<FsrsCard> = {}): FsrsCard {
  return {
    syndromeId: 'P000',
    state: 'review',
    difficulty: 5,
    stability: 1,
    due: 0,
    lastReview: 0,
    reps: 1,
    lapses: 0,
    ...overrides,
  };
}

/** 让 loadCards 返回包含指定卡片的 Map（通过 mock deserializeCard） */
function seedCards(cards: Record<string, FsrsCard>): void {
  const raw: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cards)) {
    raw[k] = { syndromeId: v.syndromeId };
  }
  mockDb.getFirstAsync.mockResolvedValue({ value: JSON.stringify(raw) });

  (deserializeCard as jest.Mock).mockImplementation((data: { syndromeId: string }) => {
    return cards[data.syndromeId];
  });
}

/** 让 loadCards 返回空 Map */
function seedEmptyCards(): void {
  mockDb.getFirstAsync.mockResolvedValue(undefined);
}

beforeEach(() => {
  jest.clearAllMocks();

  // 默认：空卡片
  seedEmptyCards();

  // 默认 mock 实现，避免 undefined 报错
  (createNewCard as jest.Mock).mockImplementation(
    (syndromeId: string, now: number) =>
      makeCard({ syndromeId, state: 'new', due: now, lastReview: now }),
  );
  (severityToRating as jest.Mock).mockReturnValue(3);
  (scheduleReview as jest.Mock).mockImplementation((card: FsrsCard) => ({
    card: { ...card, reps: card.reps + 1 },
    log: { rating: 3, elapsedDays: 0, scheduledDays: 1, reviewTime: 0 },
  }));
  (serializeCard as jest.Mock).mockImplementation((card: FsrsCard) => card);
  (formatRetrievability as jest.Mock).mockReturnValue('中');
  (formatFsrsInterval as jest.Mock).mockReturnValue('1 天后');
  (isDue as jest.Mock).mockReturnValue(false);
  (daysUntilDue as jest.Mock).mockReturnValue(1);
});

// ========== processNewDiagnosis ==========

describe('processNewDiagnosis', () => {
  it('空数组不报错', async () => {
    await expect(processNewDiagnosis([])).resolves.not.toThrow();

    expect(createNewCard).not.toHaveBeenCalled();
    expect(scheduleReview).not.toHaveBeenCalled();
    expect(severityToRating).not.toHaveBeenCalled();
  });

  it('新症候创建卡片并调度', async () => {
    seedEmptyCards();

    await processNewDiagnosis([{ syndromeId: 'P001', severity: 'L2' }]);

    expect(createNewCard).toHaveBeenCalledTimes(1);
    expect(createNewCard).toHaveBeenCalledWith('P001', expect.any(Number));

    expect(severityToRating).toHaveBeenCalledWith('L2');

    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith(
      expect.objectContaining({ syndromeId: 'P001' }),
      expect.any(Number),
      expect.any(Number),
    );
  });

  it('已有症候更新卡片而不调用 createNewCard', async () => {
    const existingCard = makeCard({ syndromeId: 'P001', reps: 3 });
    seedCards({ P001: existingCard });

    await processNewDiagnosis([{ syndromeId: 'P001', severity: 'L3' }]);

    expect(createNewCard).not.toHaveBeenCalled();

    expect(scheduleReview).toHaveBeenCalledTimes(1);
    expect(scheduleReview).toHaveBeenCalledWith(
      existingCard,
      expect.any(Number),
      expect.any(Number),
    );
  });

  it('验证 saveCards 被调用（db.runAsync）', async () => {
    await processNewDiagnosis([
      { syndromeId: 'P001', severity: 'L2' },
      { syndromeId: 'P002', severity: 'L1' },
    ]);

    expect(mockDb.runAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = (mockDb.runAsync as jest.Mock).mock.calls[0];
    expect(sql).toContain('INSERT OR REPLACE INTO app_state');
    expect(params[0]).toBe('fsrs_cards');
    expect(typeof params[1]).toBe('string');
    expect(typeof params[2]).toBe('number');
  });
});

// ========== getSchedulingInfo ==========

describe('getSchedulingInfo', () => {
  it('空卡片返回空数组', async () => {
    seedEmptyCards();
    const info = await getSchedulingInfo();

    expect(info.dueSyndromes).toEqual([]);
    expect(info.upcomingSyndromes).toEqual([]);
  });

  it('到期症候放入 dueSyndromes', async () => {
    seedCards({ P001: makeCard({ syndromeId: 'P001' }) });
    (isDue as jest.Mock).mockReturnValue(true);

    const info = await getSchedulingInfo();

    expect(info.dueSyndromes).toHaveLength(1);
    expect(info.dueSyndromes[0].syndromeId).toBe('P001');
    expect(info.upcomingSyndromes).toEqual([]);
  });

  it('未到期症候放入 upcomingSyndromes', async () => {
    seedCards({ P002: makeCard({ syndromeId: 'P002' }) });
    (isDue as jest.Mock).mockReturnValue(false);
    (daysUntilDue as jest.Mock).mockReturnValue(5);

    const info = await getSchedulingInfo();

    expect(info.upcomingSyndromes).toHaveLength(1);
    expect(info.upcomingSyndromes[0].syndromeId).toBe('P002');
    expect(info.upcomingSyndromes[0].daysUntilDue).toBe(5);
    expect(info.dueSyndromes).toEqual([]);
  });

  it('dueSyndromes 按 retrievability 升序排序', async () => {
    seedCards({
      A: makeCard({ syndromeId: 'A' }),
      B: makeCard({ syndromeId: 'B' }),
      C: makeCard({ syndromeId: 'C' }),
    });
    (isDue as jest.Mock).mockReturnValue(true);
    // 使用 ASCII 字符避免 localeCompare 对中文按拼音排序带来的歧义
    // 三个卡片 retrievability 分别为 Z、X、Y，期望升序后为 X、Y、Z
    (formatRetrievability as jest.Mock)
      .mockReturnValueOnce('Z')
      .mockReturnValueOnce('X')
      .mockReturnValueOnce('Y');

    const info = await getSchedulingInfo();

    expect(info.dueSyndromes.map((s) => s.retrievability)).toEqual([
      'X',
      'Y',
      'Z',
    ]);
  });

  it('upcomingSyndromes 按 daysUntilDue 升序排序', async () => {
    seedCards({
      A: makeCard({ syndromeId: 'A' }),
      B: makeCard({ syndromeId: 'B' }),
      C: makeCard({ syndromeId: 'C' }),
    });
    (isDue as jest.Mock).mockReturnValue(false);
    (daysUntilDue as jest.Mock)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(2)
      .mockReturnValueOnce(7);

    const info = await getSchedulingInfo();

    expect(info.upcomingSyndromes.map((s) => s.daysUntilDue)).toEqual([
      2, 7, 10,
    ]);
  });
});

// ========== buildSchedulingText ==========

describe('buildSchedulingText', () => {
  it('空信息返回空字符串', async () => {
    seedEmptyCards();
    const text = await buildSchedulingText({});

    expect(text).toBe('');
  });

  it('只有到期症候时仅渲染到期区块', async () => {
    seedCards({ P001: makeCard({ syndromeId: 'P001' }) });
    (isDue as jest.Mock).mockReturnValue(true);
    (formatRetrievability as jest.Mock).mockReturnValue('低');
    (formatFsrsInterval as jest.Mock).mockReturnValue('3 天后');

    const text = await buildSchedulingText({ P001: '情绪标签化' });

    expect(text).toContain('## 到期需要复习的症候');
    expect(text).not.toContain('## 即将到期的症候');
    expect(text).toContain('情绪标签化');
    expect(text).toContain('可提取性：低');
  });

  it('只有即将到期症候时仅渲染即将到期区块', async () => {
    seedCards({ P002: makeCard({ syndromeId: 'P002' }) });
    (isDue as jest.Mock).mockReturnValue(false);
    (daysUntilDue as jest.Mock).mockReturnValue(4);
    (formatFsrsInterval as jest.Mock).mockReturnValue('1 周后');

    const text = await buildSchedulingText({ P002: '信息倾泻症' });

    expect(text).toContain('## 即将到期的症候');
    expect(text).not.toContain('## 到期需要复习的症候');
    expect(text).toContain('信息倾泻症');
    expect(text).toContain('4 天后到期');
  });

  it('同时有到期和即将到期症候时渲染两个区块', async () => {
    seedCards({
      P001: makeCard({ syndromeId: 'P001' }),
      P002: makeCard({ syndromeId: 'P002' }),
    });
    (isDue as jest.Mock)
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false);
    (formatRetrievability as jest.Mock).mockReturnValue('中');
    (daysUntilDue as jest.Mock).mockReturnValue(3);
    (formatFsrsInterval as jest.Mock).mockReturnValue('1 天后');

    const text = await buildSchedulingText({});

    expect(text).toContain('## 到期需要复习的症候');
    expect(text).toContain('## 即将到期的症候');
  });

  it('syndromeNames 中有映射时使用映射名称', async () => {
    seedCards({ P001: makeCard({ syndromeId: 'P001' }) });
    (isDue as jest.Mock).mockReturnValue(true);
    (formatRetrievability as jest.Mock).mockReturnValue('低');
    (formatFsrsInterval as jest.Mock).mockReturnValue('今天');

    const text = await buildSchedulingText({ P001: '情绪标签化' });

    expect(text).toContain('情绪标签化');
    expect(text).not.toMatch(/- P001（/);
  });

  it('syndromeNames 中无映射时使用症候 ID', async () => {
    seedCards({ P999: makeCard({ syndromeId: 'P999' }) });
    (isDue as jest.Mock).mockReturnValue(true);
    (formatRetrievability as jest.Mock).mockReturnValue('低');
    (formatFsrsInterval as jest.Mock).mockReturnValue('今天');

    const text = await buildSchedulingText({});

    expect(text).toContain('P999');
  });
});

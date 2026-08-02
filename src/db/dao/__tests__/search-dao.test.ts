/**
 * search-dao 单元测试（CONTEXT-SEARCH-001 阶段 1）
 *
 * 覆盖：LIKE 命中与位置排序 / 通配符转义 / 空结果 / snippet 截断 / limit 生效
 */
import { escapeLikePattern, buildSnippet, searchChapterContent, searchFileContent } from '../search-dao';

const mockDb = {
  runAsync: jest.fn().mockResolvedValue({ changes: 1 }),
  getAllAsync: jest.fn().mockResolvedValue([]),
  getFirstAsync: jest.fn().mockResolvedValue(null),
  withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => {
    await fn();
  }),
  execAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  uuid: jest.fn(() => 'mock-uuid'),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('escapeLikePattern', () => {
  test('转义 % _ \\ 通配符', () => {
    expect(escapeLikePattern('50%')).toBe('50\\%');
    expect(escapeLikePattern('a_b')).toBe('a\\_b');
    expect(escapeLikePattern('a\\b')).toBe('a\\\\b');
  });

  test('普通中文/英文文本不改变', () => {
    expect(escapeLikePattern('愤怒')).toBe('愤怒');
    expect(escapeLikePattern('abc')).toBe('abc');
  });
});

describe('buildSnippet', () => {
  const content = '这是开头部分，他攥紧了拳头，指甲掐进掌心，很愤怒。这是结尾部分。';

  test('命中关键词时提取前后各 radius 字符并加省略号', () => {
    const snippet = buildSnippet(content, '愤怒', 6);
    expect(snippet).toContain('愤怒');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
  });

  test('关键词在开头时不加前省略号', () => {
    const snippet = buildSnippet(content, '这是开头', 6);
    expect(snippet.startsWith('…')).toBe(false);
    expect(snippet).toContain('这是开头');
  });

  test('关键词在结尾时不加后省略号', () => {
    const snippet = buildSnippet(content, '结尾部分', 6);
    expect(snippet.endsWith('…')).toBe(false);
  });

  test('关键词不存在时防御性返回前段', () => {
    const snippet = buildSnippet(content, '不存在的词', 6);
    expect(snippet.length).toBeGreaterThan(0);
  });
});

describe('searchChapterContent', () => {
  test('LIKE 命中时按位置排序返回片段', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      { id: 'c2', title: '第二章', content: '前面铺垫，他很愤怒地拍桌。后面收尾。' },
      { id: 'c1', title: '第一章', content: '开头，她有些愤怒。结尾。' },
    ]);

    const hits = await searchChapterContent('m1', '愤怒', 5);

    expect(mockDb.getAllAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('LIKE ? ESCAPE');
    expect(sql).toContain('ORDER BY instr(content, ?)');
    expect(params[0]).toBe('m1');
    expect(params[1]).toBe('%愤怒%');
    expect(hits).toHaveLength(2);
    expect(hits[0].chapter_id).toBe('c2');
    expect(hits[0].chapter_title).toBe('第二章');
    expect(hits[0].snippet).toContain('愤怒');
    expect(hits[1].chapter_id).toBe('c1');
  });

  test('关键词含通配符时转义后传入 LIKE 模式，原始关键词用于 instr', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '50%恐惧', 3);

    const params = mockDb.getAllAsync.mock.calls[0][1] as unknown[];
    expect(params[1]).toBe('%50\\%恐惧%');
    expect(params[2]).toBe('50%恐惧'); // instr 用原始关键词定位
  });

  test('limit 生效（透传给 SQL）', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '愤怒', 1);

    const params = mockDb.getAllAsync.mock.calls[0][1] as unknown[];
    expect(params[3]).toBe(1);
  });

  test('空结果返回空数组', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    const hits = await searchChapterContent('m1', '不存在的词', 5);

    expect(hits).toEqual([]);
  });
});

describe('searchChapterContent 位置加权排序（阶段 2C）', () => {
  test('beginning：SQL 用位置惩罚 norm_pos 排序并含频率加权', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '伏笔', 3, 'beginning');

    const [sql, params] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('AS norm_pos');
    expect(sql).toContain('ORDER BY norm_pos');
    expect(sql).toContain('REPLACE(content, ?, \'\')');
    // 参数顺序：norm_pos 子查询 manuscriptId、WHERE manuscriptId、LIKE、REPLACE keyword、instr keyword、LIMIT
    expect(params).toEqual(['m1', 'm1', '%伏笔%', '伏笔', '伏笔', 3]);
  });

  test('end：位置惩罚为 ABS(norm_pos - 1)，结尾章节靠前', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '结尾', 3, 'end');

    const [sql] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('ABS(norm_pos - 1)');
    expect(sql).toContain('REPLACE(content, ?, \'\')');
  });

  test('middle：位置惩罚为 ABS(norm_pos - 0.5)，中段章节靠前', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '冲突', 3, 'middle');

    const [sql] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('ABS(norm_pos - 0.5)');
  });

  test('global → 保持原 instr 排序（零行为变化）', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '伏笔', 3, 'global');

    const [sql] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('ORDER BY instr(content, ?)');
    expect(sql).not.toContain('norm_pos');
    expect(sql).not.toContain('REPLACE');
  });

  test('加权路径同样转义 LIKE 通配符', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    await searchChapterContent('m1', '50%恐惧', 3, 'beginning');

    const params = mockDb.getAllAsync.mock.calls[0][1] as unknown[];
    expect(params[2]).toBe('%50\\%恐惧%');
  });

  test('加权结果映射为 ChapterSearchHit（含 snippet）', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      { id: 'c1', title: '第一章', content: '开头埋下伏笔，伏笔回收在终章。', norm_pos: 0 },
    ]);

    const hits = await searchChapterContent('m1', '伏笔', 1, 'beginning');

    expect(hits).toEqual([
      { chapter_id: 'c1', chapter_title: '第一章', snippet: expect.stringContaining('伏笔') },
    ]);
  });
});

describe('searchFileContent', () => {
  test('素材文件 LIKE 命中返回片段', async () => {
    mockDb.getAllAsync.mockResolvedValue([
      { id: 'f1', file_name: '大纲.md', content: '角色设定：他很愤怒时有摔东西的习惯。' },
    ]);

    const hits = await searchFileContent('m1', '愤怒', 5);

    expect(mockDb.getAllAsync).toHaveBeenCalledTimes(1);
    const [sql, params] = mockDb.getAllAsync.mock.calls[0];
    expect(sql).toContain('FROM attached_files');
    expect(params[0]).toBe('m1');
    expect(hits).toHaveLength(1);
    expect(hits[0].file_id).toBe('f1');
    expect(hits[0].file_name).toBe('大纲.md');
    expect(hits[0].snippet).toContain('愤怒');
  });

  test('空结果返回空数组', async () => {
    mockDb.getAllAsync.mockResolvedValue([]);

    const hits = await searchFileContent('m1', '没有的词', 5);

    expect(hits).toEqual([]);
  });
});

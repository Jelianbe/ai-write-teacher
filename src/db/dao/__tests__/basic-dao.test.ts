import {
  createManuscript,
  listManuscripts,
  createChapter,
  saveChapterContent,
  listChapters,
  getChapter,
  updateChapterTitle,
  updateChapterDiagnosedAt,
  getOrCreateSessionForManuscript,
  createBlankSession,
  listSessions,
  listSessionsWithPhase,
  addMessage,
  listMessages,
  deleteMessage,
} from '../basic-dao';

import * as referenceDao from '../reference-dao';

jest.mock('../reference-dao', () => ({
  addReference: jest.fn().mockResolvedValue('mock-ref-uuid'),
}));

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
  uuid: jest.fn(() => 'mock-basic-uuid'),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('basic-dao', () => {
  // ========== manuscripts ==========
  describe('manuscripts', () => {
    test('createManuscript 创建作品', async () => {
      const id = await createManuscript({ title: '我的小说', genre: 'fiction' });

      expect(id).toBe('mock-basic-uuid');
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO manuscripts'),
        ['mock-basic-uuid', '我的小说', '', 'fiction', '中文', 1700000000, 1700000000],
      );
    });

    test('createManuscript 默认值', async () => {
      await createManuscript();

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO manuscripts'),
        ['mock-basic-uuid', '', '', '', '中文', 1700000000, 1700000000],
      );
    });

    test('listManuscripts 只返回 active', async () => {
      const manuscripts = [{ id: 'm1', title: 'Test', status: 'active' }];
      mockDb.getAllAsync.mockResolvedValueOnce(manuscripts);

      const result = await listManuscripts();

      expect(result).toEqual(manuscripts);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining("status = 'active'"),
      );
    });
  });

  // ========== chapters ==========
  describe('chapters', () => {
    test('createChapter 创建章节', async () => {
      const id = await createChapter('m1', '第一章', '章节内容...', 0);

      expect(id).toBe('mock-basic-uuid');
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO chapters'),
        ['mock-basic-uuid', 'm1', '第一章', '章节内容...', 7, 0, 1700000000, 1700000000],
      );
    });

    test('saveChapterContent 保存内容', async () => {
      await saveChapterContent('c1', '新内容');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE chapters SET content'),
        ['新内容', 3, 1700000000, 'c1'],
      );
    });

    test('listChapters 按 sort_order 排序', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'c1', title: '第一章' },
        { id: 'c2', title: '第二章' },
      ]);

      const result = await listChapters('m1');

      expect(result).toHaveLength(2);
    });

    test('getChapter 返回单个章节', async () => {
      const chapter = { id: 'c1', title: '第一章', content: '...' };
      mockDb.getFirstAsync.mockResolvedValueOnce(chapter);

      const result = await getChapter('c1');

      expect(result).toEqual(chapter);
    });

    test('getChapter 不存在返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);
      expect(await getChapter('nx')).toBeNull();
    });

    test('updateChapterTitle 更新标题', async () => {
      await updateChapterTitle('c1', '新标题');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE chapters SET title'),
        ['新标题', 1700000000, 'c1'],
      );
    });

    test('updateChapterDiagnosedAt 更新诊断时间', async () => {
      await updateChapterDiagnosedAt('c1');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('last_diagnosed_at'),
        [1700000000, 1700000000, 'c1'],
      );
    });
  });

  // ========== sessions ==========
  describe('sessions', () => {
    test('getOrCreateSessionForManuscript 已有会话时直接返回', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ id: 'existing-session' });

      const id = await getOrCreateSessionForManuscript('m1');

      expect(id).toBe('existing-session');
      // 不应执行 INSERT
      expect(mockDb.runAsync).not.toHaveBeenCalled();
    });

    test('getOrCreateSessionForManuscript 新建作品级会话', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null); // 无现有会话

      const id = await getOrCreateSessionForManuscript('m1');

      expect(id).toBe('mock-basic-uuid');

      // 应建 sessions + teaching_state（2 次 INSERT）
      const insertCalls = mockDb.runAsync.mock.calls.filter(
        (call: string[]) => typeof call[0] === 'string' && call[0].includes('INSERT'),
      );
      expect(insertCalls.length).toBeGreaterThanOrEqual(2);

      // 应调用 addReference 建主引用
      expect(referenceDao.addReference).toHaveBeenCalledWith(
        'mock-basic-uuid',
        'manuscript',
        'm1',
        { isPrimary: true },
      );
    });

    test('getOrCreateSessionForManuscript 带章节时以章节为主引用', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      await getOrCreateSessionForManuscript('m1', 'c1');

      expect(referenceDao.addReference).toHaveBeenCalledWith(
        'mock-basic-uuid',
        'chapter',
        'c1',
        { isPrimary: true },
      );
    });

    test('createBlankSession 新建空白会话', async () => {
      const id = await createBlankSession('自定义标题');

      expect(id).toBe('mock-basic-uuid');
      const insertCalls = mockDb.runAsync.mock.calls.filter(
        (call: string[]) => typeof call[0] === 'string' && call[0].includes('INSERT'),
      );
      expect(insertCalls.length).toBeGreaterThanOrEqual(2);
    });

    test('listSessions 按更新时间降序', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([{ id: 's1' }, { id: 's2' }]);

      const result = await listSessions();

      expect(result).toHaveLength(2);
    });

    test('listSessionsWithPhase JOIN 查询', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 's1', current_phase: 'P0_ENGAGE' },
      ]);

      const result = await listSessionsWithPhase();

      expect(result).toHaveLength(1);
      expect((result[0] as any).current_phase).toBe('P0_ENGAGE');
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('LEFT JOIN teaching_state'),
      );
    });
  });

  // ========== messages ==========
  describe('messages', () => {
    test('addMessage 事务中插入消息+更新会话 preview', async () => {
      const id = await addMessage('s1', 'user', '你好');

      expect(id).toBe('mock-basic-uuid');
      expect(mockDb.withTransactionAsync).toHaveBeenCalled();
      // runAsync 应被调用 2 次（INSERT message + UPDATE session preview）
      expect(mockDb.runAsync).toHaveBeenCalledTimes(2);
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO messages'),
        ['mock-basic-uuid', 's1', 'user', '你好', 1700000000, 'chat'],
      );
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE sessions SET preview'),
        ['你好', 1700000000, 's1'],
      );
    });

    test('listMessages 按时间+ID 排序', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'msg1', role: 'user', content: 'hello' },
        { id: 'msg2', role: 'assistant', content: 'hi' },
      ]);

      const result = await listMessages('s1');

      expect(result).toHaveLength(2);
    });

    test('deleteMessage 删除消息', async () => {
      await deleteMessage('s1', 'msg1');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM messages'),
        ['s1', 'msg1'],
      );
    });
  });
});

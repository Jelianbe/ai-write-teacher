import {
  addReference,
  removeReference,
  setPrimaryReference,
  listReferencesOfSession,
  listSessionsReferencing,
  getPrimaryReference,
} from '../reference-dao';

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
  uuid: jest.fn(() => 'mock-ref-uuid'),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('reference-dao', () => {
  describe('addReference', () => {
    test('添加引用并返回 ID', async () => {
      const id = await addReference('s1', 'manuscript', 'm1');

      expect(id).toBe('mock-ref-uuid');
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO session_reference'),
        expect.arrayContaining(['mock-ref-uuid', 's1', 'manuscript', 'm1']),
      );
    });

    test('isPrimary=true 时置为主引用', async () => {
      await addReference('s1', 'chapter', 'c1', { isPrimary: true });

      // withTransactionAsync 应被调用
      expect(mockDb.withTransactionAsync).toHaveBeenCalled();
      // 应调用：INSERT + 清空旧 primary + 设置新 primary + 读 chapters + UPDATE sessions
      expect(mockDb.runAsync.mock.calls.length).toBeGreaterThanOrEqual(3);
    });

    test('excerptRange 序列化', async () => {
      await addReference('s1', 'chapter', 'c1', {
        excerptRange: { start: 10, end: 50 },
      });

      const insertCall = mockDb.runAsync.mock.calls[0];
      // params: [id, sessionId, refType, refId, excerpt, now] - index 4 是 excerpt
      const excerptJson = insertCall[1][4];
      expect(JSON.parse(excerptJson)).toEqual({ start: 10, end: 50 });
    });
  });

  describe('removeReference', () => {
    test('移除普通引用', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ is_primary: 0 });

      await removeReference('s1', 'manuscript', 'm1');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM session_reference'),
        ['s1', 'manuscript', 'm1'],
      );
    });

    test('移除主引用时，选举新的主引用', async () => {
      mockDb.getFirstAsync
        .mockResolvedValueOnce({ is_primary: 1 }) // wasPrimary
        .mockResolvedValueOnce({ ref_type: 'chapter', ref_id: 'c2' }); // next

      mockDb.runAsync // 需要 mock runAsync 的不同调用次数
        .mockResolvedValueOnce({ changes: 1 }) // DELETE
        .mockResolvedValueOnce({ changes: 1 }) // clear primary
        .mockResolvedValueOnce({ changes: 1 }) // set new primary
        .mockResolvedValueOnce({ changes: 1 }) // UPDATE sessions (chapter case needs chapters lookup)
        .mockResolvedValueOnce({ changes: 1 }); // UPDATE sessions

      await removeReference('s1', 'manuscript', 'm1');

      // 应该执行：DELETE + 清空 primary + 设置新 primary + UPDATE sessions（chapter 分支含 chapters 查询=4次 runAsync）
      // chapters 查询是 getFirstAsync 不算 runAsync
      expect(mockDb.runAsync).toHaveBeenCalledTimes(4);
    });

    test('移除主引用且无其他引用时清空 sessions 缓存', async () => {
      mockDb.getFirstAsync
        .mockResolvedValueOnce({ is_primary: 1 })
        .mockResolvedValueOnce(null);

      await removeReference('s1', 'manuscript', 'm1');

      // 第 3 次调用：UPDATE sessions SET manuscript_id = NULL
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE sessions SET manuscript_id = NULL'),
        [1700000000, 's1'],
      );
    });
  });

  describe('setPrimaryReference', () => {
    test('设置主引用时更新 sessions 冗余缓存', async () => {
      await setPrimaryReference('s1', 'manuscript', 'm1');

      expect(mockDb.withTransactionAsync).toHaveBeenCalled();
    });
  });

  describe('listReferencesOfSession', () => {
    test('返回对话引用的书和章', async () => {
      const refs = [
        { ref_id: 'c1', ref_type: 'chapter', is_primary: 1, title: '第一章', manuscript_id: 'm1' },
        { ref_id: 'm1', ref_type: 'manuscript', is_primary: 0, title: '作品A', manuscript_id: null },
      ];
      mockDb.getAllAsync.mockResolvedValueOnce(refs);

      const result = await listReferencesOfSession('s1');

      expect(result).toEqual(refs);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('FROM session_reference'),
        ['s1', 's1', 's1'],
      );
    });
  });

  describe('listSessionsReferencing', () => {
    test('反向查询：哪些对话引用了指定书/章', async () => {
      const sessions = [
        { session_id: 's1', title: '会话1', preview: 'preview1', is_primary: 1, updated_at: 1700000000 },
      ];
      mockDb.getAllAsync.mockResolvedValueOnce(sessions);

      const result = await listSessionsReferencing('chapter', 'c1');

      expect(result).toEqual(sessions);
    });
  });

  describe('getPrimaryReference', () => {
    test('返回主引用', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        ref_type: 'chapter',
        ref_id: 'c1',
      });

      const result = await getPrimaryReference('s1');

      expect(result).toEqual({ ref_type: 'chapter', ref_id: 'c1' });
    });

    test('无主引用时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getPrimaryReference('s1');

      expect(result).toBeNull();
    });
  });
});

import {
  insertErrorLog,
  queryErrorLogs,
  getErrorLogStats,
  deleteOldErrorLogs,
  clearAllErrorLogs,
} from '../error-log-dao';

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
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(1700000000000);
  jest.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('error-log-dao', () => {
  describe('insertErrorLog', () => {
    test('插入错误日志并返回 ID', async () => {
      mockDb.runAsync.mockResolvedValueOnce({ changes: 1 });

      const id = await insertErrorLog({
        level: 'error',
        category: 'api',
        message: 'Network timeout',
        stack: 'Error: timeout\n  at fetch (api.ts:10)',
        context: { url: '/api/diagnose' },
      });

      expect(id).toMatch(/^err_\d+/);
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO error_logs'),
        expect.any(String),
        'error',
        'api',
        'Network timeout',
        'Error: timeout\n  at fetch (api.ts:10)',
        expect.any(String),
        null,
        1700000000,
      );
    });

    test('context 为空时传 null', async () => {
      await insertErrorLog({
        level: 'info',
        category: 'general',
        message: 'App started',
      });

      const call = mockDb.runAsync.mock.calls[0];
      // context 位置是第 7 个参数（index 6）
      expect(call[6]).toBeNull();
    });

    test('device_info 存在时序列化为 JSON', async () => {
      await insertErrorLog({
        level: 'fatal',
        category: 'render',
        message: 'Crash',
        device_info: { platform: 'android' },
      });

      const call = mockDb.runAsync.mock.calls[0];
      expect(call[7]).toBe('{"platform":"android"}');
    });
  });

  describe('queryErrorLogs', () => {
    const sampleRow = (level: string, created_at: number) => ({
      id: `err_${created_at}_abc`,
      level,
      category: 'api',
      message: 'test',
      stack: null,
      context: null,
      device_info: null,
      created_at,
    });

    test('默认查询（无过滤）', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        sampleRow('error', 1700000000),
        sampleRow('warn', 1699999990),
      ]);

      const result = await queryErrorLogs();

      expect(result).toHaveLength(2);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM error_logs'),
        expect.any(Number), // limit
        expect.any(Number), // offset
      );
    });

    test('按 level 过滤', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([sampleRow('error', 1700000000)]);

      const result = await queryErrorLogs({ level: 'error' });

      expect(result).toHaveLength(1);
      const sql = mockDb.getAllAsync.mock.calls[0][0];
      expect(sql).toContain('level = ?');
    });

    test('按 category 过滤', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      await queryErrorLogs({ category: 'network' });

      const sql = mockDb.getAllAsync.mock.calls[0][0];
      expect(sql).toContain('category = ?');
    });

    test('按 since 时间叠加过滤', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);

      await queryErrorLogs({ level: 'error', category: 'api', since: 1699999999 });

      const sql = mockDb.getAllAsync.mock.calls[0][0];
      expect(sql).toContain('level = ?');
      expect(sql).toContain('category = ?');
      expect(sql).toContain('created_at >= ?');
    });

    test('JSON 字段解析', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        {
          id: 'err_1',
          level: 'error',
          category: 'api',
          message: 'test',
          stack: 'trace',
          context: '{"url":"/x"}',
          device_info: '{"os":"android"}',
          created_at: 1700000000,
        },
      ]);

      const result = await queryErrorLogs();

      expect(result[0].context).toEqual({ url: '/x' });
      expect(result[0].device_info).toEqual({ os: 'android' });
    });
  });

  describe('getErrorLogStats', () => {
    test('按 level 聚合计数', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { level: 'error', count: 5 },
        { level: 'warn', count: 3 },
      ]);

      const result = await getErrorLogStats();

      expect(result).toEqual([
        { level: 'error', count: 5 },
        { level: 'warn', count: 3 },
      ]);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('GROUP BY level'),
      );
    });

    test('支持 since 参数', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([{ level: 'fatal', count: 1 }]);

      await getErrorLogStats(1699999999);

      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('created_at >= ?'),
        1699999999,
      );
    });
  });

  describe('deleteOldErrorLogs', () => {
    test('删除超过 N 天的日志', async () => {
      mockDb.runAsync.mockResolvedValueOnce({ changes: 10 });

      const count = await deleteOldErrorLogs(30);

      expect(count).toBe(10);
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM error_logs WHERE created_at < ?'),
        expect.any(Number),
      );
    });

    test('默认 30 天', async () => {
      mockDb.runAsync.mockResolvedValueOnce({ changes: 3 });

      await deleteOldErrorLogs();

      const cutoff = mockDb.runAsync.mock.calls[0][1];
      const now = 1700000000;
      const expectedCutoff = now - 30 * 86400;
      expect(cutoff).toBe(expectedCutoff);
    });
  });

  describe('clearAllErrorLogs', () => {
    test('清空全部日志', async () => {
      mockDb.runAsync.mockResolvedValueOnce({ changes: 42 });

      const count = await clearAllErrorLogs();

      expect(count).toBe(42);
      expect(mockDb.runAsync).toHaveBeenCalledWith('DELETE FROM error_logs');
    });

    test('无日志时返回 0', async () => {
      mockDb.runAsync.mockResolvedValueOnce({ changes: 0 });

      const count = await clearAllErrorLogs();

      expect(count).toBe(0);
    });
  });
});

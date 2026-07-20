/**
 * file-dao 单元测试
 *
 * T-003 验收：deleteAttachedFile 必须在事务内同步清理 session_reference 孤儿行
 */
import { deleteAttachedFile, createAttachedFile } from '../file-dao';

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
  uuid: jest.fn(() => 'mock-file-uuid'),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('file-dao', () => {
  describe('deleteAttachedFile (T-003)', () => {
    test('硬删 file 时在事务内同步清理 session_reference 孤儿行', async () => {
      await deleteAttachedFile('file-001');

      // 必须用事务（保证原子性，避免 file 删了但 reference 没删）
      expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);

      // 事务内应有 2 次 runAsync：
      // 1) DELETE FROM session_reference WHERE ref_type='file' AND ref_id=?
      // 2) DELETE FROM attached_files WHERE id=?
      expect(mockDb.runAsync).toHaveBeenCalledTimes(2);

      // 第 1 次：清理 session_reference 孤儿行
      const cleanupCall = mockDb.runAsync.mock.calls[0];
      expect(cleanupCall[0]).toContain('DELETE FROM session_reference');
      expect(cleanupCall[0]).toContain("ref_type = 'file'");
      expect(cleanupCall[1]).toEqual(['file-001']);

      // 第 2 次：硬删 attached_files
      const deleteCall = mockDb.runAsync.mock.calls[1];
      expect(deleteCall[0]).toContain('DELETE FROM attached_files');
      expect(deleteCall[1]).toEqual(['file-001']);
    });

    test('清理顺序：先清 session_reference 再删 file（避免反序时短暂存在孤儿）', async () => {
      await deleteAttachedFile('file-002');

      // 验证调用顺序：cleanup 在 delete 之前
      const sqlCalls = mockDb.runAsync.mock.calls.map(c => c[0] as string);
      const cleanupIdx = sqlCalls.findIndex(s => s.includes('session_reference'));
      const deleteIdx = sqlCalls.findIndex(s => s.includes('DELETE FROM attached_files'));
      expect(cleanupIdx).toBeGreaterThanOrEqual(0);
      expect(deleteIdx).toBeGreaterThanOrEqual(0);
      expect(cleanupIdx).toBeLessThan(deleteIdx);
    });
  });

  describe('createAttachedFile (回归)', () => {
    test('正常创建附属文件', async () => {
      const file = await createAttachedFile({
        bookId: 'm1',
        fileName: 'outline.md',
        content: '大纲内容',
      });

      expect(file.id).toBe('mock-file-uuid');
      expect(file.book_id).toBe('m1');
      expect(file.file_name).toBe('outline.md');
      expect(file.file_role).toBe('general'); // 默认值
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO attached_files'),
        expect.arrayContaining(['mock-file-uuid', 'm1', 'outline.md']),
      );
    });
  });
});

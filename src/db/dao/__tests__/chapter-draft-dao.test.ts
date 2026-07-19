import {
  getChapterDraft,
  saveChapterDraft,
  clearChapterDraft,
  hasChapterDraft,
} from '../chapter-draft-dao';

const mockDb = {
  runAsync: jest.fn().mockResolvedValue({ changes: 1 }),
  getFirstAsync: jest.fn(),
  getAllAsync: jest.fn(),
  withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => {
    await fn();
  }),
  execAsync: jest.fn(),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('chapter-draft-dao', () => {
  describe('saveChapterDraft', () => {
    it('写入 app_state 表', async () => {
      await saveChapterDraft('ch1', '第一章', '内容内容');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT OR REPLACE INTO app_state'),
        ['chapter_draft:ch1', expect.stringContaining('第一章'), 1700000000],
      );
      const valueArg = (mockDb.runAsync.mock.calls[0][1] as string[])[1];
      const parsed = JSON.parse(valueArg);
      expect(parsed.title).toBe('第一章');
      expect(parsed.content).toBe('内容内容');
      expect(parsed.savedAt).toBe(1700000000);
    });
  });

  describe('getChapterDraft', () => {
    it('存在时返回解析后的草稿', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        value: JSON.stringify({ title: '第一章', content: 'hello', savedAt: 1700000000 }),
      });

      const draft = await getChapterDraft('ch1');

      expect(draft).toEqual({
        chapterId: 'ch1',
        title: '第一章',
        content: 'hello',
        savedAt: 1700000000,
      });
    });

    it('不存在时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);
      const draft = await getChapterDraft('ch2');
      expect(draft).toBeNull();
    });

    it('非法 JSON 返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ value: 'not json{{' });
      const draft = await getChapterDraft('ch3');
      expect(draft).toBeNull();
    });
  });

  describe('clearChapterDraft', () => {
    it('删除对应 key', async () => {
      await clearChapterDraft('ch1');
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM app_state'),
        ['chapter_draft:ch1'],
      );
    });
  });

  describe('hasChapterDraft', () => {
    it('存在时返回 true', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 1 });
      const result = await hasChapterDraft('ch1');
      expect(result).toBe(true);
    });

    it('不存在时返回 false', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({ cnt: 0 });
      const result = await hasChapterDraft('ch1');
      expect(result).toBe(false);
    });
  });
});

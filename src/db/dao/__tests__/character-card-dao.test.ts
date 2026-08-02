/**
 * character-card-dao 单元测试
 *
 * 覆盖：CRUD、字段级联、摘要生成、截断逻辑
 */
import {
  createCard,
  deleteCard,
  updateCard,
  getCard,
  listCardsByBook,
  getCardsSummary,
} from '../character-card-dao';

const mockDb = {
  runAsync: jest.fn().mockResolvedValue({ changes: 1 }),
  getAllAsync: jest.fn().mockResolvedValue([]),
  getFirstAsync: jest.fn().mockResolvedValue(null),
  withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => {
    await fn();
  }),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  uuid: jest.fn()
    .mockReturnValueOnce('card-uuid-1')
    .mockReturnValueOnce('field-uuid-a')
    .mockReturnValueOnce('field-uuid-b')
    .mockReturnValueOnce('card-uuid-2')
    .mockReturnValueOnce('field-uuid-c'),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('character-card-dao', () => {
  describe('createCard', () => {
    it('创建卡片及字段（事务包裹）', async () => {
      const card = await createCard({
        bookId: 'book-1',
        templateId: 'character',
        name: '林夕',
        fields: {
          name: '林夕',
          age: '17岁',
          personality: '安静偏执',
        },
      });

      expect(card.id).toBe('card-uuid-1');
      expect(card.name).toBe('林夕');
      expect(card.book_id).toBe('book-1');
      expect(card.template_id).toBe('character');

      expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO character_cards'),
        ['card-uuid-1', 'book-1', 'character', '林夕', 0, 1700000000, 1700000000],
      );
      // 3 个字段
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO character_card_fields'),
        ['field-uuid-a', 'card-uuid-1', 'name', '林夕'],
      );
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO character_card_fields'),
        ['field-uuid-b', 'card-uuid-1', 'age', '17岁'],
      );
    });
  });

  describe('deleteCard', () => {
    it('删除卡片（级联字段由外键自动处理）', async () => {
      await deleteCard('card-1');
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        'DELETE FROM character_cards WHERE id = ?',
        ['card-1'],
      );
    });
  });

  describe('updateCard', () => {
    it('更新名称和字段', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        id: 'card-1',
        book_id: 'book-1',
        template_id: 'character',
        name: '林夕改名后',
        sort_order: 0,
        created_at: 1700000000,
        updated_at: 1700000001,
      });

      const card = await updateCard('card-1', {
        name: '林夕改名后',
        fields: { name: '林夕改名后', age: '18岁' },
      });

      expect(card.name).toBe('林夕改名后');
      expect(card.updated_at).toBe(1700000001);
      expect(mockDb.withTransactionAsync).toHaveBeenCalledTimes(1);
      // 先删旧字段
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        'DELETE FROM character_card_fields WHERE card_id = ?',
        ['card-1'],
      );
      // 再插新字段
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO character_card_fields'),
        expect.arrayContaining(['card-1', 'name', '林夕改名后']),
      );
    });

    it('仅更新 sortOrder 时不触碰字段', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        id: 'card-1',
        book_id: 'book-1',
        template_id: 'character',
        name: '林夕',
        sort_order: 1,
        created_at: 1700000000,
        updated_at: 1700000001,
      });

      await updateCard('card-1', { sortOrder: 1 });

      expect(mockDb.runAsync).not.toHaveBeenCalledWith(
        'DELETE FROM character_card_fields WHERE card_id = ?',
        expect.anything(),
      );
    });
  });

  describe('getCard', () => {
    it('返回卡片及字段映射', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        id: 'card-1',
        book_id: 'book-1',
        template_id: 'character',
        name: '林夕',
        sort_order: 0,
        created_at: 1700000000,
        updated_at: 1700000000,
      });
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'f1', card_id: 'card-1', field_key: 'age', field_value: '17岁' },
        { id: 'f2', card_id: 'card-1', field_key: 'personality', field_value: '安静偏执' },
      ]);

      const result = await getCard('card-1');

      expect(result).not.toBeNull();
      expect(result!.card.name).toBe('林夕');
      expect(result!.fields).toEqual({
        age: '17岁',
        personality: '安静偏执',
      });
    });

    it('不存在时返回 null', async () => {
      const result = await getCard('not-found');
      expect(result).toBeNull();
    });
  });

  describe('listCardsByBook', () => {
    it('列出作品下所有卡片', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'c1', book_id: 'book-1', template_id: 'character', name: '林夕', sort_order: 0, created_at: 1, updated_at: 1 },
        { id: 'c2', book_id: 'book-1', template_id: 'worldview', name: '双线世界', sort_order: 1, created_at: 2, updated_at: 2 },
      ]);

      const cards = await listCardsByBook('book-1');
      expect(cards).toHaveLength(2);
      expect(cards[0].template_id).toBe('character');
      expect(cards[1].template_id).toBe('worldview');
    });

    it('按模板筛选', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'c1', book_id: 'book-1', template_id: 'character', name: '林夕', sort_order: 0, created_at: 1, updated_at: 1 },
      ]);

      const cards = await listCardsByBook('book-1', 'character');
      expect(cards).toHaveLength(1);
      expect(mockDb.getAllAsync).toHaveBeenCalledWith(
        expect.stringContaining('AND template_id = ?'),
        ['book-1', 'character'],
      );
    });
  });

  describe('getCardsSummary', () => {
    it('生成中文摘要（含标签与核心字段）', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'c1', template_id: 'character', name: '林夕', field_key: 'age', field_value: '17岁' },
        { id: 'c1', template_id: 'character', name: '林夕', field_key: 'personality', field_value: '安静偏执' },
        { id: 'c2', template_id: 'worldview', name: '双线世界', field_key: 'core_difference', field_value: '现代与1923年民国并行' },
      ]);

      const summary = await getCardsSummary('book-1');
      expect(summary).toContain('- 角色：林夕（17岁，安静偏执）');
      expect(summary).toContain('- 世界观：双线世界（现代与1923年民国并行）');
    });

    it('free_notes 字段不进入摘要', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'c1', template_id: 'character', name: '林夕', field_key: 'free_notes', field_value: '这是一段很长的补充内容' },
      ]);

      const summary = await getCardsSummary('book-1');
      expect(summary).toContain('- 角色：林夕');
      expect(summary).not.toContain('这是一段很长的补充内容');
    });

    it('超出 maxChars 时截断并提示剩余', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([
        { id: 'c1', template_id: 'character', name: '林夕', field_key: 'age', field_value: '17岁' },
        { id: 'c2', template_id: 'character', name: '张伟', field_key: 'age', field_value: '30岁' },
        { id: 'c3', template_id: 'character', name: '王芳', field_key: 'age', field_value: '25岁' },
      ]);

      const summary = await getCardsSummary('book-1', 20);
      // 20 字符只能装下 1 行，应截断
      expect(summary).toContain('…还有 2 张卡片');
    });

    it('无卡片时返回空串', async () => {
      mockDb.getAllAsync.mockResolvedValueOnce([]);
      const summary = await getCardsSummary('book-1');
      expect(summary).toBe('');
    });
  });
});

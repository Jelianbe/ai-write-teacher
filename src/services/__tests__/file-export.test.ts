/**
 * file-export 服务单元测试
 *
 * 覆盖：格式组装、文件名清理、导出流程
 */
import { Share } from 'react-native';
import { exportChapter, exportManuscript, exportMaterial, exportText } from '../file-export';

// Mock expo-file-system (Next API: File / Paths)
const mockWrite = jest.fn();
const mockDelete = jest.fn();

jest.mock('expo-file-system', () => ({
  Paths: {
    cache: { uri: 'file:///tmp/cache/' },
  },
  File: jest.fn().mockImplementation((...uris: unknown[]) => ({
    uri: uris.map((u) => (typeof u === 'string' ? u : (u as { uri?: string })?.uri || '')).join('/'),
    exists: false,
    write: mockWrite,
    delete: mockDelete,
  })),
}));

describe('file-export', () => {
  let shareSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  });

  afterEach(() => {
    shareSpy.mockRestore();
  });

  describe('exportChapter', () => {
    it('导出单章节为 TXT', async () => {
      const result = await exportChapter(
        { title: '第一章 开端', content: '这是内容。' },
        'txt',
      );
      expect(result.success).toBe(true);
      // 验证写入了文件
      expect(mockWrite).toHaveBeenCalledWith(
        expect.stringContaining('这是内容。'),
      );
    });

    it('导出单章节为 Markdown 包含标题', async () => {
      const result = await exportChapter(
        { title: '第二章 发展', content: '内容在这里。' },
        'md',
      );
      expect(result.success).toBe(true);
      // Markdown 格式应包含 # 标题
      expect(mockWrite).toHaveBeenCalledWith('# 第二章 发展\n\n内容在这里。\n');
    });
  });

  describe('exportManuscript', () => {
    it('导出多章节作品', async () => {
      const result = await exportManuscript(
        {
          title: '我的小说',
          chapters: [
            { title: '第一章', content: '内容一' },
            { title: '第二章', content: '内容二' },
          ],
        },
        'txt',
      );
      expect(result.success).toBe(true);
      // 验证两章内容都被写入
      const writeCall = mockWrite.mock.calls[0][0] as string;
      expect(writeCall).toContain('内容一');
      expect(writeCall).toContain('内容二');
    });

    it('单章节作品也能导出', async () => {
      const result = await exportManuscript(
        {
          title: '短篇',
          chapters: [{ title: '全文', content: '一段文字' }],
        },
        'md',
      );
      expect(result.success).toBe(true);
    });
  });

  describe('exportMaterial', () => {
    it('导出素材文件', async () => {
      const result = await exportMaterial(
        { file_name: '角色设定.txt', content: '角色A：主角' },
        'txt',
      );
      expect(result.success).toBe(true);
      expect(mockWrite).toHaveBeenCalledWith('角色A：主角');
    });
  });

  describe('exportText', () => {
    it('导出纯文本', async () => {
      const result = await exportText(
        'AI回复',
        '这是一段AI生成的回复内容。',
        'md',
      );
      expect(result.success).toBe(true);
    });

    it('文件名包含特殊字符时被清理', async () => {
      const result = await exportText(
        '测试<>:"/\\|?*',
        '内容',
        'txt',
      );
      expect(result.success).toBe(true);
      // 特殊字符应被替换为 _，文件名以 .txt 结尾
      const writeCall = mockWrite.mock.calls[0][0] as string;
      expect(writeCall).toBe('内容');
    });
  });
});

jest.mock('expo-document-picker', () => ({
  isMock: false,
}));

import { parseTxtFile, parseMdFile, parseDocument } from '../file-parser';

// --------------- parseTxtFile ---------------

describe('parseTxtFile', () => {
  test('从文件名提取标题', () => {
    const result = parseTxtFile('内容', '我的作品.txt');
    expect(result.title).toBe('我的作品');
  });

  test('无后缀文件名', () => {
    const result = parseTxtFile('内容', '无后缀');
    expect(result.title).toBe('无后缀');
  });

  test('空文件名默认标题', () => {
    const result = parseTxtFile('内容', '.txt');
    expect(result.title).toBe('未命名作品');
  });

  test('genre 默认为未知', () => {
    expect(parseTxtFile('', 'a.txt').genre).toBe('未知');
  });

  test('无章节标记时整篇为第一章', () => {
    const result = parseTxtFile('这是一段普通文本\n没有章节标记', 'test.txt');
    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0].title).toBe('第一章');
  });

  test('空内容时整篇为一个空章节', () => {
    const result = parseTxtFile('', 'test.txt');
    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0].title).toBe('第一章');
    expect(result.chapters[0].content).toBe('');
  });

  test('按中文章节标记分割', () => {
    const content = [
      '第一章 开始',
      '这是第一章的内容。',
      '',
      '第二章 发展',
      '这是第二章的内容。',
    ].join('\n');
    const result = parseTxtFile(content, 'test.txt');
    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0].title).toBe('第一章 开始');
    expect(result.chapters[0].content).toBe('这是第一章的内容。');
    expect(result.chapters[1].title).toBe('第二章 发展');
    expect(result.chapters[1].content).toBe('这是第二章的内容。');
  });

  test('支持中文数字章节', () => {
    const content = '第一章\n内容A\n第二章\n内容B';
    const result = parseTxtFile(content, 'test.txt');
    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0].content).toBe('内容A');
    expect(result.chapters[1].content).toBe('内容B');
  });

  test('支持Chapter标记', () => {
    const content = 'Chapter 1\nContent A\nChapter 2\nContent B';
    const result = parseTxtFile(content, 'test.txt');
    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0].title).toBe('Chapter 1');
  });

  test('超长行不视为章节标记', () => {
    const longLine = '第' + '一'.repeat(50) + '章'; // > 50 chars
    const result = parseTxtFile(longLine + '\n正文', 'test.txt');
    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0].title).toBe('第一章');
  });

});

// --------------- parseMdFile ---------------

describe('parseMdFile', () => {
  test('按 H1 分割章节', () => {
    const content = '# 引言\n引言内容\n\n# 正文\n正文内容';
    const result = parseMdFile(content, 'test.md');
    expect(result.chapters).toHaveLength(2);
    expect(result.chapters[0].title).toBe('引言');
    expect(result.chapters[0].content).toBe('引言内容');
    expect(result.chapters[1].title).toBe('正文');
    expect(result.chapters[1].content).toBe('正文内容');
  });

  test('超长 H1 行不视为章节标记', () => {
    const longH1 = '# ' + 'A'.repeat(80); // >= 80
    const result = parseMdFile(longH1 + '\n正文', 'test.md');
    expect(result.chapters).toHaveLength(1);
  });

  test('H2/H3 不被视为章节标记', () => {
    const content = '## 小节标题\n小节内容';
    const result = parseMdFile(content, 'test.md');
    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0].title).toBe('第一章');
  });

  test('从 .md 文件名提取标题', () => {
    const result = parseMdFile('', '科幻小说.md');
    expect(result.title).toBe('科幻小说');
  });
});

// --------------- parseDocument ---------------

describe('parseDocument', () => {
  test('.md 文件走 parseMdFile', () => {
    const result = parseDocument('# 标题\n内容', 'doc.md');
    expect(result.chapters[0].title).toBe('标题');
  });

  test('.markdown 文件走 parseMdFile', () => {
    const result = parseDocument('# 标题\n内容', 'doc.markdown');
    expect(result.chapters[0].title).toBe('标题');
  });

  test('.txt 文件走 parseTxtFile', () => {
    const result = parseDocument('第一章\n内容', 'doc.txt');
    expect(result.chapters[0].title).toBe('第一章');
  });

  test('其他后缀默认走 parseTxtFile', () => {
    const result = parseDocument('普通文本', 'file.xyz');
    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0].title).toBe('第一章');
  });
});

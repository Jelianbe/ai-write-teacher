/**
 * evidence-context-builder 单元测试（CONTEXT-SEARCH-001 阶段 1 + 阶段 2A）
 *
 * 覆盖：正常注入（多症候取 3 条）/ 无 evidence 返回 null / 片段过短过滤 /
 *       预算截断 / manuscriptId 为空降级 / 检索失败不阻断 / 高亮
 *       阶段 2A：buildSearchHitContext（章节+素材 / 无键 / 预算 / 降级）
 */
import { buildEvidenceParagraphContext, buildSearchHitContext } from '../evidence-context-builder';
import { searchChapterContent, searchFileContent } from '../../db/dao/search-dao';

jest.mock('../../db/dao/search-dao', () => ({
  searchChapterContent: jest.fn(),
  searchFileContent: jest.fn(),
}));

const mockedSearch = searchChapterContent as jest.MockedFunction<typeof searchChapterContent>;
const mockedFileSearch = searchFileContent as jest.MockedFunction<typeof searchFileContent>;

function makeEvidence(evidence: string[], explanation = '判断理由') {
  return { evidence, explanation, diagnosedAt: 1700000000 };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('buildEvidenceParagraphContext', () => {
  test('正常注入：多症候各取 1 段并高亮检索键', async () => {
    mockedSearch.mockResolvedValue([
      { chapter_id: 'c1', chapter_title: '第三章 初遇', snippet: '…她攥紧了拳头，很愤怒。…' },
    ]);

    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['她攥紧了拳头，很愤怒']));
    map.set('P003', makeEvidence(['他不知道的是，真相已被掩盖']));

    const result = await buildEvidenceParagraphContext('m1', map);

    expect(result).not.toBeNull();
    expect(result).toContain('## 证据原文段落');
    expect(result).toContain('第三章 初遇');
    expect(result).toContain('**她攥紧了拳头，很愤怒**'); // 高亮
    expect(mockedSearch).toHaveBeenCalledTimes(2);
  });

  test('无 manuscriptId 时直接返回 null（不调用检索）', async () => {
    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['很愤怒的片段']));

    const result = await buildEvidenceParagraphContext(null, map);

    expect(result).toBeNull();
    expect(mockedSearch).not.toHaveBeenCalled();
  });

  test('evidenceMap 为空/undefined 时返回 null', async () => {
    expect(await buildEvidenceParagraphContext('m1', undefined)).toBeNull();
    expect(await buildEvidenceParagraphContext('m1', new Map())).toBeNull();
  });

  test('证据片段过短（< 最小长度）被过滤', async () => {
    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['很愤怒'])); // 3 字 < 4

    const result = await buildEvidenceParagraphContext('m1', map);

    expect(result).toBeNull();
    expect(mockedSearch).not.toHaveBeenCalled();
  });

  test('只取前 N 个症候（默认 3），其余不检索', async () => {
    mockedSearch.mockResolvedValue([
      { chapter_id: 'c1', chapter_title: '第一章', snippet: '…片段…' },
    ]);

    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    for (let i = 0; i < 6; i++) {
      map.set(`P0${i + 3}`, makeEvidence([`证据片段${i}足够长`]));
    }

    await buildEvidenceParagraphContext('m1', map);

    expect(mockedSearch).toHaveBeenCalledTimes(3);
  });

  test('预算截断：超过预算后不再追加', async () => {
    mockedSearch.mockResolvedValue([
      { chapter_id: 'c1', chapter_title: '第一章', snippet: '…片段一足够长的上下文内容，用于测试预算截断行为。…' },
    ]);

    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['片段一足够长']));
    map.set('P002', makeEvidence(['片段二足够长']));
    map.set('P003', makeEvidence(['片段三足够长']));

    // 极小预算：只够放第一条；检索到放不下即停止（第二条超预算 → 不再检索第三条）
    const result = await buildEvidenceParagraphContext('m1', map, 10);

    expect(result).not.toBeNull();
    expect(mockedSearch).toHaveBeenCalledTimes(2);
    expect(result!.includes('片段一')).toBe(true);
    expect(result!.includes('片段二')).toBe(false);
  });

  test('全部未命中时返回 null', async () => {
    mockedSearch.mockResolvedValue([]);

    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['某个片段足够长']));

    const result = await buildEvidenceParagraphContext('m1', map);

    expect(result).toBeNull();
  });

  test('单条检索失败不阻断其余症候', async () => {
    mockedSearch
      .mockRejectedValueOnce(new Error('db error'))
      .mockResolvedValueOnce([
        { chapter_id: 'c2', chapter_title: '第二章', snippet: '…第二个命中。…' },
      ]);

    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['片段一足够长']));
    map.set('P002', makeEvidence(['片段二足够长']));

    const result = await buildEvidenceParagraphContext('m1', map);

    expect(result).not.toBeNull();
    expect(result).toContain('第二章');
  });

  test('自定义预算参数生效（测试覆盖参数）', async () => {
    mockedSearch.mockResolvedValue([
      { chapter_id: 'c1', chapter_title: '第一章', snippet: '…片段。…' },
    ]);

    const map = new Map<string, ReturnType<typeof makeEvidence>>();
    map.set('P001', makeEvidence(['足够长的片段']));

    const result = await buildEvidenceParagraphContext('m1', map, 5000);

    expect(result).toContain('## 证据原文段落');
  });
});

// ========== buildSearchHitContext（阶段 2A） ==========

describe('buildSearchHitContext', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('章节 + 素材各 1 段注入并高亮', async () => {
    mockedSearch.mockResolvedValue([
      { chapter_id: 'c1', chapter_title: '第三章 初遇', snippet: '…埋下了伏笔回收的线索。…' },
    ]);
    mockedFileSearch.mockResolvedValue([
      { file_id: 'f1', file_name: '大纲.md', snippet: '…伏笔回收安排在终章。…' },
    ]);

    const result = await buildSearchHitContext('m1', ['伏笔回收']);

    expect(result).not.toBeNull();
    expect(result).toContain('## 用户问题相关原文段落');
    expect(result).toContain('第三章 初遇');
    expect(result).toContain('**伏笔回收**');
    expect(result).toContain('大纲.md');
    expect(mockedSearch).toHaveBeenCalledWith('m1', '伏笔回收', 1, undefined);
    expect(mockedFileSearch).toHaveBeenCalledWith('m1', '伏笔回收', 1);
  });

  test('无 manuscriptId 或空键 → 返回 null，不调用检索', async () => {
    expect(await buildSearchHitContext(null, ['伏笔'])).toBeNull();
    expect(await buildSearchHitContext('m1', [])).toBeNull();
    expect(mockedSearch).not.toHaveBeenCalled();
    expect(mockedFileSearch).not.toHaveBeenCalled();
  });

  test('章节未命中但素材命中 → 注入素材段落', async () => {
    mockedSearch.mockResolvedValue([]);
    mockedFileSearch.mockResolvedValue([
      { file_id: 'f1', file_name: '设定.md', snippet: '…世界观背景。…' },
    ]);

    const result = await buildSearchHitContext('m1', ['世界观']);

    expect(result).toContain('设定.md');
    expect(result).not.toContain('章节');
  });

  test('全部未命中 → 返回 null', async () => {
    mockedSearch.mockResolvedValue([]);
    mockedFileSearch.mockResolvedValue([]);

    const result = await buildSearchHitContext('m1', ['不存在的词']);

    expect(result).toBeNull();
  });

  test('单键检索失败不阻断后续键', async () => {
    mockedSearch
      .mockRejectedValueOnce(new Error('db error'))
      .mockResolvedValueOnce([
        { chapter_id: 'c2', chapter_title: '第二章', snippet: '…第二个键命中。…' },
      ]);
    mockedFileSearch.mockResolvedValue([]);

    const result = await buildSearchHitContext('m1', ['键一', '键二']);

    expect(result).not.toBeNull();
    expect(result).toContain('第二章');
  });

  test('positionBias 透传给章节检索（阶段 2C 加权排序接线）', async () => {
    mockedSearch.mockResolvedValue([
      { chapter_id: 'c1', chapter_title: '第一章', snippet: '…开篇伏笔。…' },
    ]);
    mockedFileSearch.mockResolvedValue([]);

    await buildSearchHitContext('m1', ['伏笔回收'], undefined, 'beginning');

    expect(mockedSearch).toHaveBeenCalledWith('m1', '伏笔回收', 1, 'beginning');
    // 素材检索不受 positionBias 影响（无章节位置概念）
    expect(mockedFileSearch).toHaveBeenCalledWith('m1', '伏笔回收', 1);
  });
});

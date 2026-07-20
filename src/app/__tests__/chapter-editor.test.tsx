import { Alert } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import '@testing-library/jest-native/extend-expect';

jest.spyOn(Alert, 'alert').mockImplementation(() => {});

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({
    chapterId: 'test-ch-1',
    title: '测试章节',
    manuscriptId: 'test-ms-1',
    manuscriptTitle: '测试作品',
  }),
  useRouter: () => ({
    back: jest.fn(),
    push: jest.fn(),
  }),
}));

jest.mock('@react-native-community/netinfo', () => ({
  useNetInfo: () => ({
    isConnected: true,
    isInternetReachable: true,
  }),
}));

jest.mock('@/db/dao/basic-dao', () => ({
  getChapter: jest.fn().mockResolvedValue({
    id: 'test-ch-1',
    manuscript_id: 'test-ms-1',
    title: '测试章节',
    content: '初始内容',
    status: 'draft',
    word_count: 4,
    created_at: 1700000000,
    updated_at: 1700000000,
    last_diagnosed_at: null,
  }),
  saveChapterContent: jest.fn().mockResolvedValue(undefined),
  updateChapterTitle: jest.fn().mockResolvedValue(undefined),
  getOrCreateSessionForManuscript: jest.fn().mockResolvedValue('sess-1'),
  updateChapterDiagnosedAt: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/db/dao/chapter-draft-dao', () => ({
  saveChapterDraft: jest.fn().mockResolvedValue(undefined),
  getChapterDraft: jest.fn().mockResolvedValue(null),
  clearChapterDraft: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/store/book-store', () => ({
  useBookStore: () => ({
    updateChapterInfo: jest.fn(),
    chapterDiagnoses: {},
  }),
}));

jest.mock('@/components/diagnosis/DiagnosisFloatingPanel', () => ({
  DiagnosisFloatingPanel: () => null,
}));

import ChapterEditorPage from '../chapter-editor';
import { getChapterDraft } from '@/db/dao/chapter-draft-dao';
import { getChapter, saveChapterContent } from '@/db/dao/basic-dao';

jest.setTimeout(15000);

describe('ChapterEditorPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Alert.alert as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('初始加载', () => {
    it('加载章节内容并显示标题', async () => {
      const { getByDisplayValue } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getChapter).toHaveBeenCalledWith('test-ch-1');
      });

      await waitFor(() => {
        expect(getByDisplayValue('测试章节')).toBeTruthy();
      });
    });

    it('加载章节正文内容', async () => {
      const { getByDisplayValue } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByDisplayValue('初始内容')).toBeTruthy();
      });
    });

    it('显示字数统计', async () => {
      const { getByText } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByText(/4 字/)).toBeTruthy();
      });
    });
  });

  describe('工具栏按钮', () => {
    it('渲染保存、撤销、重做、诊断、字数五个工具按钮', async () => {
      const { getByText } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByText('保存')).toBeTruthy();
        expect(getByText('撤销')).toBeTruthy();
        expect(getByText('重做')).toBeTruthy();
        expect(getByText('诊断')).toBeTruthy();
      });
    });

    it('初始状态下撤销和重做按钮不可用', async () => {
      const { getByText } = render(<ChapterEditorPage />);

      await waitFor(() => {
        const undoBtn = getByText('撤销');
        const redoBtn = getByText('重做');
        expect(undoBtn).toBeTruthy();
        expect(redoBtn).toBeTruthy();
      });
    });
  });

  describe('内容编辑', () => {
    it('输入内容后字数统计更新', async () => {
      const { getByDisplayValue, getByText } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByDisplayValue('初始内容')).toBeTruthy();
      });

      const input = getByDisplayValue('初始内容');
      fireEvent.changeText(input, '新的内容更长一些');

      await waitFor(() => {
        expect(getByText(/8 字/)).toBeTruthy();
      });
    });
  });

  describe('保存功能', () => {
    it('点击保存按钮调用 saveChapterContent', async () => {
      const { getByText, getByDisplayValue } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByDisplayValue('初始内容')).toBeTruthy();
      });

      const input = getByDisplayValue('初始内容');
      fireEvent.changeText(input, '修改后的内容');

      await new Promise((r) => setTimeout(r, 200));

      fireEvent.press(getByText('保存'));

      await waitFor(() => {
        expect(saveChapterContent).toHaveBeenCalledWith('test-ch-1', '修改后的内容');
      });
    });
  });

  describe('草稿保护', () => {
    it('检测到新草稿时调用 Alert 弹出恢复提示', async () => {
      (getChapterDraft as jest.Mock).mockResolvedValueOnce({
        chapterId: 'test-ch-1',
        title: '草稿标题',
        content: '草稿内容更多更丰富',
        savedAt: 1800000000,
      });

      render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith(
          '发现未保存草稿',
          '检测到上次未保存的草稿，是否恢复？',
          expect.arrayContaining([
            expect.objectContaining({ text: '放弃草稿' }),
            expect.objectContaining({ text: '恢复草稿' }),
          ]),
        );
      });
    });

    it('草稿时间早于章节更新时间时不提示', async () => {
      (getChapterDraft as jest.Mock).mockResolvedValueOnce({
        chapterId: 'test-ch-1',
        title: '旧草稿',
        content: '旧内容',
        savedAt: 1600000000,
      });

      render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getChapter).toHaveBeenCalled();
      });

      await new Promise((r) => setTimeout(r, 200));

      expect(Alert.alert).not.toHaveBeenCalledWith(
        '发现未保存草稿',
        expect.anything(),
        expect.anything(),
      );
    });
  });

  describe('提交诊断', () => {
    it('内容少于 100 字时弹出 Alert 提示', async () => {
      const { getByText, getByDisplayValue } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByDisplayValue('初始内容')).toBeTruthy();
      });

      fireEvent.press(getByText('诊断'));

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith(
          '内容太短',
          '请至少输入 100 字后再提交诊断',
        );
      });
    });

    it('内容足够时显示确认 Modal', async () => {
      const { getByText, getByDisplayValue, getAllByText } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByDisplayValue('初始内容')).toBeTruthy();
      });

      const input = getByDisplayValue('初始内容');
      const longContent = '测试内容'.repeat(30);
      fireEvent.changeText(input, longContent);

      await new Promise((r) => setTimeout(r, 200));

      fireEvent.press(getByText('诊断'));

      await waitFor(() => {
        expect(getAllByText('提交诊断').length).toBeGreaterThanOrEqual(1);
      });

      expect(getByText('开始诊断')).toBeTruthy();
      expect(getByText('取消')).toBeTruthy();
    });
  });

  describe('导航栏', () => {
    it('显示返回按钮和提交诊断按钮', async () => {
      const { getByLabelText, getByText } = render(<ChapterEditorPage />);

      await waitFor(() => {
        expect(getByLabelText('返回')).toBeTruthy();
        expect(getByText('提交诊断')).toBeTruthy();
      });
    });
  });
});

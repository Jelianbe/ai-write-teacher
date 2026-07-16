import { useChatStore, getLastSessionId } from '../chat-store';

jest.mock('../../services/chat-service', () => ({
  sendMessage: jest.fn(),
  initSession: jest.fn(),
  loadMessages: jest.fn(),
  loadAttitudeState: jest.fn(),
  persistAttitude: jest.fn(),
  loadSubphase: jest.fn(),
  setSubphase: jest.fn(),
}));

jest.mock('../../db/dao/basic-dao', () => ({
  listSessionsWithPhase: jest.fn(),
  createBlankSession: jest.fn(),
  deleteMessage: jest.fn(),
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(),
  getItemAsync: jest.fn(),
}));

jest.mock('../../services/performance', () => ({
  perf: {
    mark: jest.fn(),
    measure: jest.fn(),
  },
}));

import {
  sendMessage, initSession, loadMessages,
  loadAttitudeState, persistAttitude,
  loadSubphase, setSubphase,
} from '../../services/chat-service';
import {
  listSessionsWithPhase, createBlankSession, deleteMessage,
} from '../../db/dao/basic-dao';
import * as SecureStore from 'expo-secure-store';

const mockMessage = (overrides: Record<string, unknown> = {}) => ({
  id: 'msg-1',
  session_id: 's1',
  role: 'user' as const,
  content: '你好',
  timestamp: Date.now() / 1000,
  status: 'sent' as const,
  ...overrides,
});

describe('chat-store', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useChatStore.setState({
      currentSessionId: null,
      messages: [],
      isStreaming: false,
      streamingContent: '',
      error: null,
      currentAttitude: 'doubao',
      currentPhase: 'P0_ENGAGE',
      currentSubphase: null,
      sessions: [],
      messageDraft: {},
      showDeleteConfirm: null,
      deletingMessageId: null,
    });
  });

  describe('初始状态', () => {
    test('默认态度为 doubao', () => {
      expect(useChatStore.getState().currentAttitude).toBe('doubao');
    });

    test('默认阶段为 P0_ENGAGE', () => {
      expect(useChatStore.getState().currentPhase).toBe('P0_ENGAGE');
    });

    test('无当前会话', () => {
      expect(useChatStore.getState().currentSessionId).toBeNull();
    });

    test('消息列表为空', () => {
      expect(useChatStore.getState().messages).toHaveLength(0);
    });

    test('非流式状态', () => {
      expect(useChatStore.getState().isStreaming).toBe(false);
    });

    test('错误为空', () => {
      expect(useChatStore.getState().error).toBeNull();
    });
  });

  // --------------- error 操作 ---------------
  describe('error 操作', () => {
    test('clearError 清除错误', () => {
      useChatStore.setState({ error: 'some error' });
      useChatStore.getState().clearError();
      expect(useChatStore.getState().error).toBeNull();
    });

    test('setError 设置错误', () => {
      useChatStore.getState().setError('网络连接失败');
      expect(useChatStore.getState().error).toBe('网络连接失败');
    });

    test('setError null 清除错误', () => {
      useChatStore.setState({ error: 'some error' });
      useChatStore.getState().setError(null);
      expect(useChatStore.getState().error).toBeNull();
    });
  });

  // --------------- initSession ---------------
  describe('initSession', () => {
    test('不传 sessionId 时调用 initSession 新建', async () => {
      (initSession as jest.Mock).mockResolvedValueOnce('new-id');
      (loadAttitudeState as jest.Mock).mockResolvedValueOnce({ attitude: 'sensei', phase: 'P1_WORLD' });
      (loadSubphase as jest.Mock).mockResolvedValueOnce('P1_1');
      (loadMessages as jest.Mock).mockResolvedValueOnce([]);
      (listSessionsWithPhase as jest.Mock).mockResolvedValueOnce([]);

      await useChatStore.getState().initSession();

      expect(initSession).toHaveBeenCalled();
      expect(useChatStore.getState().currentSessionId).toBe('new-id');
      expect(useChatStore.getState().currentAttitude).toBe('sensei');
      expect(useChatStore.getState().currentPhase).toBe('P1_WORLD');
      expect(useChatStore.getState().currentSubphase).toBe('P1_1');
    });

    test('传入 sessionId 时使用已有会话', async () => {
      (loadAttitudeState as jest.Mock).mockResolvedValueOnce({ attitude: 'doubao', phase: 'P2_PRACTICE_LOOP' });
      (loadSubphase as jest.Mock).mockResolvedValueOnce(null);
      (loadMessages as jest.Mock).mockResolvedValueOnce([mockMessage()]);
      (listSessionsWithPhase as jest.Mock).mockResolvedValueOnce([]);

      await useChatStore.getState().initSession('existing-id');

      expect(initSession).not.toHaveBeenCalled();
      expect(useChatStore.getState().currentSessionId).toBe('existing-id');
    });

    test('初始化失败时设置 error', async () => {
      (initSession as jest.Mock).mockRejectedValueOnce(new Error('db init error'));

      await useChatStore.getState().initSession();

      expect(useChatStore.getState().error).toBe('db init error');
    });

    test('非 Error 对象错误信息', async () => {
      (initSession as jest.Mock).mockRejectedValueOnce('raw string error');

      await useChatStore.getState().initSession();

      expect(useChatStore.getState().error).toBe('初始化失败');
    });
  });

  // --------------- loadSessions ---------------
  describe('loadSessions', () => {
    test('成功加载会话列表', async () => {
      const sessions = [{ id: 's1', phase: 'P0_ENGAGE' as const }, { id: 's2', phase: 'P2_PRACTICE_LOOP' as const }];
      (listSessionsWithPhase as jest.Mock).mockResolvedValueOnce(sessions);

      await useChatStore.getState().loadSessions();
      expect(useChatStore.getState().sessions).toEqual(sessions);
    });

    test('加载失败时静默处理', async () => {
      const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      (listSessionsWithPhase as jest.Mock).mockRejectedValueOnce(new Error('db error'));

      await useChatStore.getState().loadSessions();
      expect(useChatStore.getState().sessions).toEqual([]);
      spy.mockRestore();
    });
  });

  // --------------- loadMessages ---------------
  describe('loadMessages', () => {
    test('成功加载消息', async () => {
      (loadMessages as jest.Mock).mockResolvedValueOnce([mockMessage()]);
      useChatStore.setState({ currentSessionId: 's1' });

      await useChatStore.getState().loadMessages();
      expect(useChatStore.getState().messages).toHaveLength(1);
    });

    test('无会话时不加载', async () => {
      await useChatStore.getState().loadMessages();
      expect(loadMessages).not.toHaveBeenCalled();
    });
  });

  // --------------- setAttitude ---------------
  describe('setAttitude', () => {
    test('成功切换态度', async () => {
      (persistAttitude as jest.Mock).mockResolvedValueOnce(undefined);
      useChatStore.setState({ currentSessionId: 's1' });

      await useChatStore.getState().setAttitude('sensei');

      expect(useChatStore.getState().currentAttitude).toBe('sensei');
      expect(persistAttitude).toHaveBeenCalledWith('s1', 'sensei');
    });

    test('persist 失败时回滚态度', async () => {
      (persistAttitude as jest.Mock).mockRejectedValueOnce(new Error('persist failed'));
      useChatStore.setState({ currentSessionId: 's1', currentAttitude: 'doubao' });

      await useChatStore.getState().setAttitude('sensei');

      expect(useChatStore.getState().currentAttitude).toBe('doubao');
      expect(useChatStore.getState().error).toBe('persist failed');
    });

    test('无会话时不操作', async () => {
      await useChatStore.getState().setAttitude('sensei');

      expect(persistAttitude).not.toHaveBeenCalled();
      expect(useChatStore.getState().currentAttitude).toBe('doubao');
    });
  });

  // --------------- setSubphase ---------------
  describe('setSubphase', () => {
    test('成功切换子阶段', async () => {
      (setSubphase as jest.Mock).mockResolvedValueOnce(undefined);
      useChatStore.setState({ currentSessionId: 's1' });

      await useChatStore.getState().setSubphase('P2_1' as any);

      expect(useChatStore.getState().currentSubphase).toBe('P2_1');
    });

    test('persist 失败时回滚', async () => {
      (setSubphase as jest.Mock).mockRejectedValueOnce(new Error('persist failed'));
      useChatStore.setState({ currentSessionId: 's1', currentSubphase: 'P2_1' as any });

      await useChatStore.getState().setSubphase('P2_2' as any);

      expect(useChatStore.getState().currentSubphase).toBe('P2_1');
      expect(useChatStore.getState().error).toBe('persist failed');
    });
  });

  // --------------- sendMessage ---------------
  describe('sendMessage', () => {
    test('无会话时报错', async () => {
      await useChatStore.getState().sendMessage('你好');
      expect(useChatStore.getState().error).toBe('会话未初始化，请稍后重试');
    });

    test('流式中不发重复消息', async () => {
      useChatStore.setState({ currentSessionId: 's1', isStreaming: true });
      await useChatStore.getState().sendMessage('你好');
      expect(sendMessage).not.toHaveBeenCalled();
    });

    test('正常发送设置流式状态', () => {
      useChatStore.setState({ currentSessionId: 's1' });
      (sendMessage as jest.Mock).mockImplementation(() => {});

      useChatStore.getState().sendMessage('你好');

      expect(useChatStore.getState().isStreaming).toBe(true);
      expect(useChatStore.getState().streamingContent).toBe('');
      expect(useChatStore.getState().error).toBeNull();
    });

    test('onStream 累积 delta', () => {
      useChatStore.setState({ currentSessionId: 's1' });
      let streamCb: (delta: string) => void = () => {};

      (sendMessage as jest.Mock).mockImplementation((_sid, _content, opts) => {
        streamCb = opts.onStream;
      });

      useChatStore.getState().sendMessage('你好');
      streamCb('首');
      streamCb('次');
      streamCb('回复');

      expect(useChatStore.getState().streamingContent).toBe('首次回复');
    });

    test('onComplete 添加消息并恢复状态', () => {
      useChatStore.setState({ currentSessionId: 's1' });
      let completeCb: (content: string, msgId: string) => void = () => {};

      (sendMessage as jest.Mock).mockImplementation((_sid, _content, opts) => {
        completeCb = opts.onComplete;
      });
      (loadAttitudeState as jest.Mock).mockResolvedValue({ phase: 'P0_ENGAGE', attitude: 'doubao' });
      (loadSubphase as jest.Mock).mockResolvedValue(null);
      (listSessionsWithPhase as jest.Mock).mockResolvedValue([]);

      useChatStore.getState().sendMessage('你好');

      return new Promise<void>((resolve) => {
        setImmediate(async () => {
          await completeCb('完整回复内容', 'new-msg-id');
          expect(useChatStore.getState().isStreaming).toBe(false);
          expect(useChatStore.getState().streamingContent).toBe('');
          const msg = useChatStore.getState().messages.find((m) => m.id === 'new-msg-id');
          expect(msg).toBeDefined();
          expect(msg!.content).toBe('完整回复内容');
          expect(msg!.role).toBe('assistant');
          resolve();
        });
      });
    });

    test('onError 标记最后一条用户消息为 failed', () => {
      useChatStore.setState({
        currentSessionId: 's1',
        messages: [mockMessage({ id: 'user-1', role: 'user' })],
      });
      let errorCb: (error: string) => void = () => {};

      (sendMessage as jest.Mock).mockImplementation((_sid, _content, opts) => {
        errorCb = opts.onError;
      });
      (loadMessages as jest.Mock).mockResolvedValue([]);

      useChatStore.getState().sendMessage('你好');
      errorCb('网络错误');

      const lastMsg = useChatStore.getState().messages.find((m) => m.id === 'user-1');
      expect(lastMsg!.status).toBe('failed');
      expect(useChatStore.getState().error).toBe('网络错误');
      expect(useChatStore.getState().isStreaming).toBe(false);
    });
  });

  // --------------- retryLastMessage ---------------
  describe('retryLastMessage', () => {
    test('重发最后一条失败消息', async () => {
      (loadAttitudeState as jest.Mock).mockResolvedValue({ phase: 'P0_ENGAGE', attitude: 'doubao' });
      (loadSubphase as jest.Mock).mockResolvedValue(null);

      useChatStore.setState({
        currentSessionId: 's1',
        messages: [
          mockMessage({ id: 'user-1', role: 'user', content: '重试内容' }),
          mockMessage({ id: 'user-2', role: 'user', content: '最后一条', status: 'failed' }),
        ],
      });

      await useChatStore.getState().retryLastMessage();

      // 原消息状态重置
      const retried = useChatStore.getState().messages.find((m) => m.id === 'user-2');
      expect(retried!.status).toBe('sent');
    });

    test('无失败消息时无操作', async () => {
      useChatStore.setState({
        currentSessionId: 's1',
        messages: [mockMessage()],
      });

      await useChatStore.getState().retryLastMessage();
      expect(sendMessage).not.toHaveBeenCalled();
    });
  });

  // --------------- switchSession ---------------
  describe('switchSession', () => {
    test('切换会话', async () => {
      (loadAttitudeState as jest.Mock).mockResolvedValue({ attitude: 'sensei', phase: 'P1_WORLD' });
      (loadSubphase as jest.Mock).mockResolvedValue(null);
      (loadMessages as jest.Mock).mockResolvedValue([]);
      (listSessionsWithPhase as jest.Mock).mockResolvedValue([]);

      await useChatStore.getState().switchSession('other-id');

      expect(useChatStore.getState().currentSessionId).toBe('other-id');
    });

    test('initSession 内部失败时保留已设置的 sessionId（initSession 内部 catch 不 rethrow）', async () => {
      useChatStore.setState({ currentSessionId: 'original-id' });
      // initSession 在 set({ currentSessionId }) 之后、loadAttitudeState 时失败
      (loadAttitudeState as jest.Mock).mockRejectedValueOnce(new Error('db error'));

      await useChatStore.getState().switchSession('other-id');

      // initSession 内部 catch 了错误，不 rethrow；
      // currentSessionId 已被 initSession 更新为 other-id
      expect(useChatStore.getState().currentSessionId).toBe('other-id');
      expect(useChatStore.getState().error).toBe('db error');
    });
  });

  // --------------- createAndSwitchSession ---------------
  describe('createAndSwitchSession', () => {
    test('新建并切换', async () => {
      (createBlankSession as jest.Mock).mockResolvedValueOnce('blank-id');
      (loadAttitudeState as jest.Mock).mockResolvedValue({ attitude: 'doubao', phase: 'P0_ENGAGE' });
      (loadSubphase as jest.Mock).mockResolvedValue(null);
      (loadMessages as jest.Mock).mockResolvedValue([]);
      (listSessionsWithPhase as jest.Mock).mockResolvedValue([]);

      await useChatStore.getState().createAndSwitchSession();

      expect(createBlankSession).toHaveBeenCalled();
      expect(useChatStore.getState().currentSessionId).toBe('blank-id');
    });

    test('创建失败时设置 error', async () => {
      (createBlankSession as jest.Mock).mockRejectedValueOnce(new Error('create failed'));

      await useChatStore.getState().createAndSwitchSession();

      expect(useChatStore.getState().error).toBe('create failed');
    });
  });

  // --------------- 草稿 ---------------
  describe('草稿管理', () => {
    test('saveDraft 保存当前会话草稿', () => {
      useChatStore.setState({ currentSessionId: 's1' });
      useChatStore.getState().saveDraft('正在编辑的内容');
      expect(useChatStore.getState().messageDraft['s1']).toBe('正在编辑的内容');
    });

    test('无会话时跳过保存', () => {
      useChatStore.getState().saveDraft('内容');
      expect(useChatStore.getState().messageDraft).toEqual({});
    });

    test('loadDraft 读取当前会话草稿', () => {
      useChatStore.setState({ currentSessionId: 's1', messageDraft: { s1: '草稿内容' } });
      expect(useChatStore.getState().loadDraft()).toBe('草稿内容');
    });

    test('loadDraft 无草稿返回空字符串', () => {
      useChatStore.setState({ currentSessionId: 's1' });
      expect(useChatStore.getState().loadDraft()).toBe('');
    });

    test('loadDraft 无会话返回空字符串', () => {
      expect(useChatStore.getState().loadDraft()).toBe('');
    });

    test('多会话草稿不互相干扰', () => {
      useChatStore.setState({ currentSessionId: 's1' });
      useChatStore.getState().saveDraft('s1 草稿');
      useChatStore.setState({ currentSessionId: 's2' });
      useChatStore.getState().saveDraft('s2 草稿');

      expect(useChatStore.getState().messageDraft).toEqual({ s1: 's1 草稿', s2: 's2 草稿' });
      expect(useChatStore.getState().loadDraft()).toBe('s2 草稿');
    });
  });

  // --------------- 删除消息 ---------------
  describe('删除消息确认', () => {
    test('showDeleteConfirmDialog 设置确认对话框', () => {
      useChatStore.getState().showDeleteConfirmDialog('s1', 'msg-x');
      expect(useChatStore.getState().showDeleteConfirm).toEqual({ sessionId: 's1', messageId: 'msg-x' });
    });

    test('hideDeleteConfirmDialog 清除确认对话框', () => {
      useChatStore.getState().showDeleteConfirmDialog('s1', 'msg-x');
      useChatStore.getState().hideDeleteConfirmDialog();
      expect(useChatStore.getState().showDeleteConfirm).toBeNull();
    });
  });

  describe('deleteMessage', () => {
    test('成功删除消息', async () => {
      (deleteMessage as jest.Mock).mockResolvedValueOnce(undefined);
      (loadMessages as jest.Mock).mockResolvedValueOnce([]);
      useChatStore.setState({ currentSessionId: 's1' });

      await useChatStore.getState().deleteMessage('msg-x');

      expect(deleteMessage).toHaveBeenCalledWith('s1', 'msg-x');
      expect(useChatStore.getState().deletingMessageId).toBeNull();
      expect(useChatStore.getState().showDeleteConfirm).toBeNull();
    });

    test('无会话时跳过', async () => {
      await useChatStore.getState().deleteMessage('msg-x');
      expect(deleteMessage).not.toHaveBeenCalled();
    });

    test('删除失败时设置 error', async () => {
      (deleteMessage as jest.Mock).mockRejectedValueOnce(new Error('delete failed'));
      useChatStore.setState({ currentSessionId: 's1' });

      await useChatStore.getState().deleteMessage('msg-x');

      expect(useChatStore.getState().error).toBe('delete failed');
      expect(useChatStore.getState().deletingMessageId).toBeNull(); // finally 清除
    });
  });

  // --------------- getLastSessionId ---------------
  describe('getLastSessionId', () => {
    test('SecureStore 有值时返回', async () => {
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('last-session');
      const id = await getLastSessionId();
      expect(id).toBe('last-session');
    });

    test('SecureStore 无值时返回 null', async () => {
      (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(null);
      const id = await getLastSessionId();
      expect(id).toBeNull();
    });
  });
});

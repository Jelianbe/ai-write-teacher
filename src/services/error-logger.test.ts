/**
 * error-logger.ts 单元测试
 *
 * 测试目的：
 * - 验证 setErrorContext 设置的 sessionId/phase/subphase 会出现在后续日志的 context 中。
 * - 验证 logError 默认 level='error'、category='general'，并支持自定义 level/category、
 *   context 合并、stack 透传、device_info 包含 platform 信息、返回 insertErrorLog 的 ID。
 * - 验证 DB 写入失败时返回空字符串且不抛错。
 * - 验证 logWarn/logInfo 透传正确的 level。
 * - 验证 logAPIError/logDBError/logRenderError/logSkillError/logValidationError
 *   使用正确的 category、context 关键字段，并对 Error / 非 Error 输入做正确提取。
 */
import * as ErrorLogDAO from '@/db/dao/error-log-dao';
import {
  setErrorContext,
  logError,
  logWarn,
  logInfo,
  logAPIError,
  logDBError,
  logRenderError,
  logSkillError,
  logValidationError,
} from './error-logger';

jest.mock('@/db/dao/error-log-dao', () => ({
  insertErrorLog: jest.fn(() => Promise.resolve('err-001')),
  queryErrorLogs: jest.fn(),
  getErrorLogStats: jest.fn(),
  deleteOldErrorLogs: jest.fn(),
  clearAllErrorLogs: jest.fn(),
}));

jest.mock('react-native', () => ({ Platform: { OS: 'ios', Version: 1234 } }));

const mockInsertErrorLog = ErrorLogDAO.insertErrorLog as jest.Mock;

let consoleErrorSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  // 重置模块级 session/phase/subphase 上下文
  setErrorContext({ sessionId: null, phase: null, subphase: null });
  // __DEV__ 为 true 时 logError 会调用 console.error，统一屏蔽以保持输出干净
  consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

describe('setErrorContext', () => {
  it('设置 sessionId/phase/subphase 后，后续 logError 的 context 包含这些字段', async () => {
    setErrorContext({ sessionId: 'sess-1', phase: 'diagnosis', subphase: 'P1' });

    await logError('boom');

    expect(mockInsertErrorLog).toHaveBeenCalledTimes(1);
    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.context).toMatchObject({
      sessionId: 'sess-1',
      phase: 'diagnosis',
      subphase: 'P1',
    });
  });

  it('未设置的字段保持 null', async () => {
    setErrorContext({ phase: 'practice' });

    await logError('boom');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.context).toMatchObject({
      sessionId: null,
      phase: 'practice',
      subphase: null,
    });
  });
});

describe('logError', () => {
  it('默认 level=error、category=general', async () => {
    await logError('something failed');

    expect(mockInsertErrorLog).toHaveBeenCalledTimes(1);
    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.level).toBe('error');
    expect(entry.category).toBe('general');
    expect(entry.message).toBe('something failed');
  });

  it('支持自定义 level 和 category', async () => {
    await logError('custom', { level: 'fatal', category: 'network' });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.level).toBe('fatal');
    expect(entry.category).toBe('network');
  });

  it('调用方 context 与 setErrorContext 设置的会话上下文合并', async () => {
    setErrorContext({ sessionId: 's-merge', phase: 'p-merge' });

    await logError('msg', { context: { extraKey: 'extraVal' } });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.context).toMatchObject({
      sessionId: 's-merge',
      phase: 'p-merge',
      extraKey: 'extraVal',
    });
  });

  it('stack 透传至 DAO', async () => {
    const stack = 'Error: x\n  at fn (f.ts:1)';
    await logError('msg', { stack });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.stack).toBe(stack);
  });

  it('未传 stack 时为 null', async () => {
    await logError('msg');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.stack).toBeNull();
  });

  it('device_info 包含 platform 信息', async () => {
    await logError('msg');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.device_info).toEqual({
      platform: 'ios',
      version: '1234',
    });
  });

  it('返回 insertErrorLog 的 ID', async () => {
    const id = await logError('msg');
    expect(id).toBe('err-001');
  });

  it('DB 写入失败时返回空字符串且不抛错', async () => {
    mockInsertErrorLog.mockRejectedValueOnce(new Error('db locked'));

    const id = await logError('msg');

    expect(id).toBe('');
    expect(consoleErrorSpy).toHaveBeenCalled();
  });
});

describe('logWarn', () => {
  it('level=warn，message 正确透传', async () => {
    await logWarn('warning');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.level).toBe('warn');
    expect(entry.message).toBe('warning');
  });
});

describe('logInfo', () => {
  it('level=info，message 正确透传', async () => {
    await logInfo('hello');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.level).toBe('info');
    expect(entry.message).toBe('hello');
  });
});

describe('logAPIError', () => {
  it('category=api、context 包含 endpoint、Error 对象提取 message 和 stack', async () => {
    const err = new Error('timeout');
    await logAPIError('/api/diagnose', err);

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.category).toBe('api');
    expect(entry.message).toBe('timeout');
    expect(entry.stack).toBe(err.stack);
    expect(entry.context).toMatchObject({ endpoint: '/api/diagnose' });
  });

  it('非 Error 对象使用 String 转换，stack 经 logError 转为 null', async () => {
    await logAPIError('/api/x', 'string error');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.message).toBe('string error');
    // logAPIError 传入 stack=undefined，logError 内部 stack ?? null → null
    expect(entry.stack).toBeNull();
  });

  it('extra 字段合并到 context', async () => {
    await logAPIError('/api/x', new Error('e'), { retry: 3 });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.context).toMatchObject({ endpoint: '/api/x', retry: 3 });
  });
});

describe('logDBError', () => {
  it('category=database、context 包含 operation、Error 对象提取 message 和 stack', async () => {
    const err = new Error('constraint failed');
    await logDBError('insertChapter', err);

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.category).toBe('database');
    expect(entry.context).toMatchObject({ operation: 'insertChapter' });
    expect(entry.message).toBe('constraint failed');
    expect(entry.stack).toBe(err.stack);
  });

  it('非 Error 对象使用 String 转换，stack 经 logError 转为 null', async () => {
    await logDBError('op', 42);

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.message).toBe('42');
    // logDBError 传入 stack=undefined，logError 内部 stack ?? null → null
    expect(entry.stack).toBeNull();
  });
});

describe('logRenderError', () => {
  it('category=render、context 包含 component、使用 error.message 与 stack', async () => {
    const err = new Error('render boom');
    await logRenderError('ChatHeader', err);

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.category).toBe('render');
    expect(entry.message).toBe('render boom');
    expect(entry.stack).toBe(err.stack);
    expect(entry.context).toMatchObject({ component: 'ChatHeader' });
  });

  it('extra 字段合并到 context', async () => {
    await logRenderError('ChatHeader', new Error('e'), { props: { id: 1 } });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.context).toMatchObject({
      component: 'ChatHeader',
      props: { id: 1 },
    });
  });
});

describe('logSkillError', () => {
  it('category=skill、context 包含 skillId、Error 对象提取 message 和 stack', async () => {
    const err = new Error('skill fail');
    await logSkillError('skill-001', err);

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.category).toBe('skill');
    expect(entry.context).toMatchObject({ skillId: 'skill-001' });
    expect(entry.message).toBe('skill fail');
    expect(entry.stack).toBe(err.stack);
  });

  it('非 Error 对象使用 String 转换', async () => {
    await logSkillError('skill-002', { code: 500 });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.message).toBe(String({ code: 500 }));
  });
});

describe('logValidationError', () => {
  it('category=validation、context 包含 rule、message 为 details', async () => {
    await logValidationError('rule-001', 'details here', { field: 'title' });

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.category).toBe('validation');
    expect(entry.message).toBe('details here');
    expect(entry.context).toMatchObject({ rule: 'rule-001', field: 'title' });
  });

  it('默认 level=error', async () => {
    await logValidationError('rule-001', 'details');

    const entry = mockInsertErrorLog.mock.calls[0][0];
    expect(entry.level).toBe('error');
  });
});

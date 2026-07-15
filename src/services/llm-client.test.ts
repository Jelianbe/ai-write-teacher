/**
 * llm-client 单元测试
 *
 * 覆盖配置管理层：getLlmConfig / saveLlmConfig / clearLlmConfig / checkNetwork
 */

import {
  getLlmConfig,
  saveLlmConfig,
  clearLlmConfig,
  checkNetwork,
  type LlmConfig,
} from './llm-client';

// ========== Mock 外部依赖 ==========

const mockStore: Record<string, string> = {};

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn((key: string): Promise<string | null> =>
    Promise.resolve(mockStore[key] ?? null),
  ),
  setItemAsync: jest.fn((key: string, value: string): Promise<void> => {
    mockStore[key] = value;
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string): Promise<void> => {
    delete mockStore[key];
    return Promise.resolve();
  }),
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(() => Promise.resolve({ isConnected: true })),
}));

import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';

// ========== 辅助 ==========

const mockConfig: LlmConfig = {
  apiKey: 'sk-test-key-12345',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4',
};

function resetStore() {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  jest.clearAllMocks();
}

// ========== getLlmConfig ==========

describe('getLlmConfig', () => {
  beforeEach(() => {
    resetStore();
  });

  it('should return null when no config saved', async () => {
    const result = await getLlmConfig();
    expect(result).toBeNull();
  });

  it('should return config after save', async () => {
    await saveLlmConfig(mockConfig);
    const result = await getLlmConfig();
    expect(result).toEqual(mockConfig);
  });

  it('should return null when apiKey is missing', async () => {
    mockStore['yuesheng_api_base_url'] = 'https://test.com';
    mockStore['yuesheng_api_model'] = 'gpt-4';
    const result = await getLlmConfig();
    expect(result).toBeNull();
  });

  it('should return null when baseUrl is missing', async () => {
    mockStore['yuesheng_api_key'] = 'sk-test';
    mockStore['yuesheng_api_model'] = 'gpt-4';
    const result = await getLlmConfig();
    expect(result).toBeNull();
  });

  it('should return null when model is missing', async () => {
    mockStore['yuesheng_api_key'] = 'sk-test';
    mockStore['yuesheng_api_base_url'] = 'https://test.com';
    const result = await getLlmConfig();
    expect(result).toBeNull();
  });
});

// ========== saveLlmConfig ==========

describe('saveLlmConfig', () => {
  beforeEach(() => {
    resetStore();
  });

  it('should call SecureStore.setItemAsync for all three keys', async () => {
    await saveLlmConfig(mockConfig);
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(3);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'yuesheng_api_key',
      'sk-test-key-12345',
    );
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'yuesheng_api_base_url',
      'https://api.openai.com/v1',
    );
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'yuesheng_api_model',
      'gpt-4',
    );
  });

  it('should persist config that can be read back', async () => {
    await saveLlmConfig(mockConfig);
    const result = await getLlmConfig();
    expect(result).toEqual(mockConfig);
  });

  it('should overwrite existing config', async () => {
    await saveLlmConfig(mockConfig);
    const newConfig: LlmConfig = {
      apiKey: 'sk-new',
      baseUrl: 'https://new.com',
      model: 'gpt-3.5',
    };
    await saveLlmConfig(newConfig);
    const result = await getLlmConfig();
    expect(result).toEqual(newConfig);
  });
});

// ========== clearLlmConfig ==========

describe('clearLlmConfig', () => {
  beforeEach(() => {
    resetStore();
  });

  it('should remove all three keys', async () => {
    await saveLlmConfig(mockConfig);
    await clearLlmConfig();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(3);
  });

  it('should make getLlmConfig return null after clear', async () => {
    await saveLlmConfig(mockConfig);
    await clearLlmConfig();
    const result = await getLlmConfig();
    expect(result).toBeNull();
  });
});

// ========== checkNetwork ==========

describe('checkNetwork', () => {
  it('should return true when connected', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: true });
    const result = await checkNetwork();
    expect(result).toBe(true);
  });

  it('should return false when disconnected', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: false });
    const result = await checkNetwork();
    expect(result).toBe(false);
  });

  it('should return false when isConnected is null', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({ isConnected: null });
    const result = await checkNetwork();
    expect(result).toBe(false);
  });

  it('should return false when isConnected is undefined', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValueOnce({});
    const result = await checkNetwork();
    expect(result).toBe(false);
  });
});

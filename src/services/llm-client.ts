import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';

const STORAGE_KEY_API_KEY = 'yuesheng_api_key';
const STORAGE_KEY_API_BASE_URL = 'yuesheng_api_base_url';

// QA 临时 dev fallback（API 配置 UI 未实现，spec Out of Scope）
// TODO: Phase 1.2 实现 API 配置 UI 后移除此 fallback
const DEV_FALLBACK_CONFIG: LlmConfig = {
  apiKey: 'REDACTED_API_KEY',
  baseUrl: 'https://api.deepseek.com',
};
const DEFAULT_MODEL = 'deepseek-v4-flash';

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface LlmStreamResponse {
  content: string;
  isDone: boolean;
  diagnosis?: unknown;
}

export async function getLlmConfig(): Promise<LlmConfig | null> {
  const [apiKey, baseUrl] = await Promise.all([
    SecureStore.getItemAsync(STORAGE_KEY_API_KEY),
    SecureStore.getItemAsync(STORAGE_KEY_API_BASE_URL),
  ]);
  if (!apiKey || !baseUrl) {
    // QA dev fallback：SecureStore 未配置时使用默认 deepseek 配置
    return DEV_FALLBACK_CONFIG;
  }
  return { apiKey, baseUrl };
}

export async function saveLlmConfig(config: LlmConfig): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(STORAGE_KEY_API_KEY, config.apiKey),
    SecureStore.setItemAsync(STORAGE_KEY_API_BASE_URL, config.baseUrl),
  ]);
}

export async function clearLlmConfig(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(STORAGE_KEY_API_KEY),
    SecureStore.deleteItemAsync(STORAGE_KEY_API_BASE_URL),
  ]);
}

export async function checkNetwork(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected ?? false;
}

type StreamCallback = (response: LlmStreamResponse) => void;

export async function streamChat(
  messages: ChatMessage[],
  callback: StreamCallback,
  abortSignal?: AbortSignal,
): Promise<void> {
  const config = await getLlmConfig();
  if (!config) {
    throw new Error('API 配置未设置');
  }

  const isOnline = await checkNetwork();
  if (!isOnline) {
    throw new Error('网络不可用');
  }

  const url = `${config.baseUrl}/chat/completions`;
  const body = JSON.stringify({
    model: DEFAULT_MODEL,
    messages,
    stream: true,
    temperature: 0.7,
  });

  // RN fetch polyfill 不支持 response.body streaming，改用 XHR onprogress
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let lastIndex = 0;
    let buffer = '';

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${config.apiKey}`);

    xhr.onprogress = () => {
      const newText = xhr.responseText.substring(lastIndex);
      lastIndex = xhr.responseText.length;
      buffer += newText;

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const data = trimmed.slice(6);
        if (data === '[DONE]') {
          callback({ content: '', isDone: true });
          return;
        }

        try {
          const json = JSON.parse(data);
          const delta = json.choices?.[0]?.delta;
          if (delta?.content) {
            callback({ content: delta.content, isDone: false });
          }
        } catch {
          continue;
        }
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`HTTP ${xhr.status}: ${xhr.responseText.slice(0, 200)}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('网络请求失败'));
    };

    if (abortSignal) {
      abortSignal.addEventListener('abort', () => {
        xhr.abort();
        reject(new Error('请求已取消'));
      });
    }

    xhr.send(body);
  });
}

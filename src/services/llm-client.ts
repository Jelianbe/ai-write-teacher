import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { LLM_CONFIG } from '@/config/shared-constants';
import { perf } from './performance';

const STORAGE_KEY_API_KEY = 'yuesheng_api_key';
const STORAGE_KEY_API_BASE_URL = 'yuesheng_api_base_url';
const STORAGE_KEY_MODEL = 'yuesheng_api_model';

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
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
  const [apiKey, baseUrl, model] = await Promise.all([
    SecureStore.getItemAsync(STORAGE_KEY_API_KEY),
    SecureStore.getItemAsync(STORAGE_KEY_API_BASE_URL),
    SecureStore.getItemAsync(STORAGE_KEY_MODEL),
  ]);
  if (!apiKey || !baseUrl || !model) return null;
  return { apiKey, baseUrl, model };
}

export async function saveLlmConfig(config: LlmConfig): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(STORAGE_KEY_API_KEY, config.apiKey),
    SecureStore.setItemAsync(STORAGE_KEY_API_BASE_URL, config.baseUrl),
    SecureStore.setItemAsync(STORAGE_KEY_MODEL, config.model),
  ]);
}

export async function clearLlmConfig(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(STORAGE_KEY_API_KEY),
    SecureStore.deleteItemAsync(STORAGE_KEY_API_BASE_URL),
    SecureStore.deleteItemAsync(STORAGE_KEY_MODEL),
  ]);
}

export async function checkNetwork(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected ?? false;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  latencyMs?: number;
}

/**
 * 测试 LLM API 连通性：发送一个最小非流式请求，检查 HTTP 响应。
 * 用于 API 配置 UI 的"测试连接"按钮。
 */
export async function testLlmConnection(config?: LlmConfig): Promise<TestConnectionResult> {
  const cfg = config ?? await getLlmConfig();
  if (!cfg) {
    return { success: false, message: 'API 配置未设置，请先填写并保存' };
  }

  const isOnline = await checkNetwork();
  if (!isOnline) {
    return { success: false, message: '设备网络不可用' };
  }

  const url = `${cfg.baseUrl}/chat/completions`;
  const body = JSON.stringify({
    model: cfg.model,
    messages: [{ role: 'user', content: 'hi' }],
    stream: false,
    max_tokens: LLM_CONFIG.TEST_MAX_TOKENS,
  });

  const startTime = Date.now();

  return new Promise<TestConnectionResult>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.timeout = LLM_CONFIG.TEST_TIMEOUT_MS;

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${cfg.apiKey}`);

    xhr.onload = () => {
      const latencyMs = Date.now() - startTime;
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({
          success: true,
          message: `连接成功（${latencyMs}ms）`,
          latencyMs,
        });
      } else {
        let errorMsg = `HTTP ${xhr.status}`;
        try {
          const errJson = JSON.parse(xhr.responseText);
          if (errJson.error?.message) {
            errorMsg += `: ${errJson.error.message}`;
          }
        } catch {
          if (xhr.responseText) {
            errorMsg += `: ${xhr.responseText.slice(0, LLM_CONFIG.ERROR_PREVIEW_LENGTH)}`;
          }
        }
        resolve({ success: false, message: errorMsg, latencyMs });
      }
    };

    xhr.onerror = () => {
      resolve({ success: false, message: '网络请求失败（无法连接到服务器，检查 URL 或网络）' });
    };

    xhr.ontimeout = () => {
      resolve({ success: false, message: '请求超时（15秒无响应）' });
    };

    xhr.send(body);
  });
}

type StreamCallback = (response: LlmStreamResponse) => void;

export async function chatCompletion(
  messages: ChatMessage[],
): Promise<string> {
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
    model: config.model,
    messages,
    stream: false,
    temperature: LLM_CONFIG.CHAT_TEMPERATURE,
    max_tokens: LLM_CONFIG.CHAT_MAX_TOKENS,
  });

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.timeout = LLM_CONFIG.CHAT_TIMEOUT_MS;

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${config.apiKey}`);

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText);
          const content = json.choices?.[0]?.message?.content ?? '';
          resolve(content);
        } catch {
          reject(new Error('解析响应失败'));
        }
      } else {
        let errorMsg = `HTTP ${xhr.status}`;
        try {
          const errJson = JSON.parse(xhr.responseText);
          if (errJson.error?.message) {
            errorMsg += `: ${errJson.error.message}`;
          }
        } catch {
          if (xhr.responseText) {
            errorMsg += `: ${xhr.responseText.slice(0, LLM_CONFIG.ERROR_PREVIEW_LENGTH)}`;
          }
        }
        reject(new Error(errorMsg));
      }
    };

    xhr.onerror = () => {
      reject(new Error('网络请求失败'));
    };

    xhr.ontimeout = () => {
      reject(new Error('请求超时（60秒无响应）'));
    };

    xhr.send(body);
  });
}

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
    model: config.model,
    messages,
    stream: true,
    temperature: LLM_CONFIG.STREAM_TEMPERATURE,
  });

  const perfMark = `streamChat:${Date.now()}`;
  perf.mark(perfMark);
  let firstTokenReceived = false;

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
            if (!firstTokenReceived) {
              perf.measure('llm:firstToken', perfMark);
              firstTokenReceived = true;
            }
            callback({ content: delta.content, isDone: false });
          }
        } catch {
          continue;
        }
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        perf.measure('llm:streamComplete', perfMark);
        resolve();
      } else {
        perf.measure('llm:streamError', perfMark);
        reject(new Error(`HTTP ${xhr.status}: ${xhr.responseText.slice(0, LLM_CONFIG.ERROR_PREVIEW_LENGTH_LONG)}`));
      }
    };

    xhr.onerror = () => {
      perf.measure('llm:streamError', perfMark);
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

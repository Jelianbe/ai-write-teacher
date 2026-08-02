/**
 * MODEL-PRESETS-001：模型预设库 + 能力档案
 *
 * 目标：让应用适配更多 LLM 模型（OpenAI 兼容端点）。
 * - 预设库：设置页一键填充 baseUrl + 建议 model（用户只需填 API Key）
 * - 能力档案：按厂商端点判定请求差异（JSON mode 支持、最小上下文窗口）
 *
 * 硬约束：系统提示约 26K tokens（L1 + L2 三级加载），预设的 minContextTokens
 * 低于 32K 的模型会装不下系统提示，设置页需提示用户。
 *
 * 真源引用：
 * - llm-client.ts（OpenAI 兼容请求构造）
 * - settings.tsx（预设选择器 UI）
 */

export interface ModelPreset {
  /** 预设 ID（唯一） */
  id: string;
  /** 显示名 */
  label: string;
  /** OpenAI 兼容端点（含 /v1 等路径） */
  baseUrl: string;
  /** 建议模型名 */
  model: string;
  /** 最小上下文窗口（tokens），低于系统提示需求需提示 */
  minContextTokens: number;
  /** 是否支持 response_format: {type:'json_object'}（JSON mode） */
  supportsJsonMode: boolean;
  /** API Key 获取渠道提示 */
  apiKeyHint: string;
  /** 可选备注（如窗口警告） */
  note?: string;
}

/**
 * 模型预设列表（OpenAI 兼容端点）。
 * supportsJsonMode 保守标注：仅确认支持 response_format json_object 的厂商标 true，
 * 不确定的标 false（走既有宽容解析 + 关键词兜底，不冒险）。
 */
export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    minContextTokens: 64000,
    supportsJsonMode: true,
    apiKeyHint: 'platform.deepseek.com 获取',
  },
  {
    id: 'moonshot',
    label: 'Kimi (Moonshot)',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-32k',
    minContextTokens: 32000,
    supportsJsonMode: false,
    apiKeyHint: 'platform.moonshot.cn 获取',
    note: 'JSON mode 支持不稳定，走宽容解析降级',
  },
  {
    id: 'qwen',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    minContextTokens: 32000,
    supportsJsonMode: true,
    apiKeyHint: '阿里云百炼控制台获取',
  },
  {
    id: 'glm',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    minContextTokens: 128000,
    supportsJsonMode: true,
    apiKeyHint: 'open.bigmodel.cn 获取',
    note: 'glm-4-flash 免费额度可用',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'deepseek/deepseek-chat',
    minContextTokens: 64000,
    supportsJsonMode: true,
    apiKeyHint: 'openrouter.ai 获取',
    note: '聚合多厂商，model 可换',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    minContextTokens: 128000,
    supportsJsonMode: true,
    apiKeyHint: 'platform.openai.com 获取',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    minContextTokens: 128000,
    supportsJsonMode: true,
    apiKeyHint: 'console.groq.com 获取',
  },
];

/** 系统提示（L1 + L2）近似体积，用于窗口警告阈值 */
export const MIN_RECOMMENDED_CONTEXT = 32000;

/** 未知端点时的保守默认能力 */
const DEFAULT_PROFILE = {
  supportsJsonMode: false,
  minContextTokens: MIN_RECOMMENDED_CONTEXT,
};

export interface ModelProfile {
  supportsJsonMode: boolean;
  minContextTokens: number;
}

/**
 * 按 baseUrl 判定模型能力档案。
 * 用户手填的端点匹配到预设 → 用预设能力；未匹配 → 保守默认（不开 JSON mode）。
 * @param baseUrl 用户配置的端点（含路径）
 */
export function getModelProfile(baseUrl: string): ModelProfile {
  const norm = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();
  const preset = MODEL_PRESETS.find(p => norm(p.baseUrl) === norm(baseUrl));
  if (!preset) return DEFAULT_PROFILE;
  return {
    supportsJsonMode: preset.supportsJsonMode,
    minContextTokens: preset.minContextTokens,
  };
}

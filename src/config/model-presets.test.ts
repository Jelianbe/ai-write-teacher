/**
 * MODEL-PRESETS-001：模型预设库与能力档案测试
 */
import { MODEL_PRESETS, getModelProfile, MIN_RECOMMENDED_CONTEXT } from './model-presets';

describe('MODEL_PRESETS 预设完整性', () => {
  test('预设列表非空且 id 唯一', () => {
    expect(MODEL_PRESETS.length).toBeGreaterThan(0);
    const ids = MODEL_PRESETS.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('预设 baseUrl 均为 OpenAI 兼容格式（含 /chat/completions 后缀路径）', () => {
    for (const p of MODEL_PRESETS) {
      expect(p.baseUrl).toMatch(/^https:\/\//);
      // 拼接 /chat/completions 后应仍是有效 URL 语义（不以 /chat 结尾重复）
      expect(p.baseUrl + '/chat/completions').not.toContain('//chat');
    }
  });

  test('所有预设都有 apiKeyHint', () => {
    for (const p of MODEL_PRESETS) {
      expect(p.apiKeyHint.trim().length).toBeGreaterThan(0);
    }
  });

  test('minContextTokens 至少覆盖系统提示需求阈值', () => {
    // 系统提示约 26K tokens，所有预设窗口应 ≥ MIN_RECOMMENDED_CONTEXT
    for (const p of MODEL_PRESETS) {
      expect(p.minContextTokens).toBeGreaterThanOrEqual(MIN_RECOMMENDED_CONTEXT);
    }
  });

  test('DeepSeek 预设为默认推荐（首个）', () => {
    expect(MODEL_PRESETS[0].id).toBe('deepseek');
    expect(MODEL_PRESETS[0].supportsJsonMode).toBe(true);
  });
});

describe('getModelProfile', () => {
  test('匹配 DeepSeek 端点 → 开启 JSON mode', () => {
    const profile = getModelProfile('https://api.deepseek.com/v1/');
    expect(profile.supportsJsonMode).toBe(true);
    expect(profile.minContextTokens).toBe(64000);
  });

  test('匹配智谱 GLM 端点 → 开启 JSON mode', () => {
    const profile = getModelProfile('https://open.bigmodel.cn/api/paas/v4');
    expect(profile.supportsJsonMode).toBe(true);
  });

  test('匹配 Kimi 端点 → 保守关闭 JSON mode', () => {
    const profile = getModelProfile('https://api.moonshot.cn/v1');
    expect(profile.supportsJsonMode).toBe(false);
  });

  test('未知端点 → 保守默认（不开 JSON mode）', () => {
    const profile = getModelProfile('https://example.com/custom/v1');
    expect(profile.supportsJsonMode).toBe(false);
    expect(profile.minContextTokens).toBe(MIN_RECOMMENDED_CONTEXT);
  });

  test('baseUrl 尾部斜杠差异不影响匹配', () => {
    const withSlash = getModelProfile('https://api.deepseek.com/v1/');
    const withoutSlash = getModelProfile('https://api.deepseek.com/v1');
    expect(withSlash).toEqual(withoutSlash);
  });

  test('空字符串 → 保守默认', () => {
    const profile = getModelProfile('');
    expect(profile.supportsJsonMode).toBe(false);
  });
});

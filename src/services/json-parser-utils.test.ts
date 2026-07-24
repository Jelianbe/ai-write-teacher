/**
 * json-parser-utils.ts 测试
 *
 * 覆盖 parseJsonLenient 的三条路径：
 * - 零开销路径（标准 JSON）
 * - 容错路径（中文引号 U+201C/U+201D）
 * - 不可容错路径（无中文引号的非法 JSON / 替换后仍非法）
 */

import { parseJsonLenient } from './json-parser-utils';

describe('parseJsonLenient', () => {
  // ============================================================
  // 零开销路径：标准 JSON
  // ============================================================
  it('parses standard JSON object correctly', () => {
    const result = parseJsonLenient('{"key":"value"}');
    expect(result).toEqual({ key: 'value' });
  });

  it('parses standard JSON array correctly', () => {
    const result = parseJsonLenient('[1, 2, 3]');
    expect(result).toEqual([1, 2, 3]);
  });

  it('parses nested JSON correctly', () => {
    const raw = '{"a":{"b":[1,2]}}';
    const result = parseJsonLenient(raw);
    expect(result).toEqual({ a: { b: [1, 2] } });
  });

  it('parses empty object and array', () => {
    expect(parseJsonLenient('{}')).toEqual({});
    expect(parseJsonLenient('[]')).toEqual([]);
  });

  it('preserves Chinese characters in string values', () => {
    const raw = '{"msg":"他很愤怒。他很失望。"}';
    const result = parseJsonLenient(raw) as { msg: string };
    expect(result.msg).toBe('他很愤怒。他很失望。');
  });

  it('preserves numbers, booleans, null', () => {
    const raw = '{"n":1.5,"b":true,"x":null}';
    const result = parseJsonLenient(raw) as Record<string, unknown>;
    expect(result.n).toBe(1.5);
    expect(result.b).toBe(true);
    expect(result.x).toBeNull();
  });

  // ============================================================
  // 容错路径：中文引号（U+201C 左双引号 / U+201D 右双引号）
  // ============================================================
  it('parses JSON with Chinese full-width quotes (U+201C/U+201D)', () => {
    // 模拟 DeepSeek 偶发输出：所有结构引号用中文引号
    const raw = '{\u201Ckey\u201D: \u201Cvalue\u201D}';
    const result = parseJsonLenient(raw);
    expect(result).toEqual({ key: 'value' });
  });

  it('parses nested JSON with Chinese quotes on all levels', () => {
    // 真实场景：smoke test 文本1 的 Diagnosis 输出形态
    const raw = '{\u201Csyndromes\u201D: [\u201Citem1\u201D, \u201Citem2\u201D]}';
    const result = parseJsonLenient(raw) as { syndromes: string[] };
    expect(result.syndromes).toEqual(['item1', 'item2']);
  });

  it('parses JSON with mixed Chinese and English quotes', () => {
    // 混合场景：部分结构引号中文，部分英文
    const raw = '{"key": \u201Cvalue\u201D}';
    const result = parseJsonLenient(raw) as { key: string };
    expect(result.key).toBe('value');
  });

  it('parses complex object with all Chinese quotes (simulating real Diagnosis output)', () => {
    // 模拟 smoke test 文本1 的真实失败案例
    const raw =
      '{\u201Csyndromes\u201D: [\u201Citem1\u201D], \u201Cconfidence\u201D: 0.95}';
    const result = parseJsonLenient(raw) as { syndromes: string[]; confidence: number };
    expect(result.syndromes).toEqual(['item1']);
    expect(result.confidence).toBe(0.95);
  });

  // ============================================================
  // 不可容错路径：无中文引号的非法 JSON
  // ============================================================
  it('throws on invalid JSON without Chinese quotes', () => {
    expect(() => parseJsonLenient('{not valid}')).toThrow(SyntaxError);
  });

  it('throws on truncated JSON without Chinese quotes', () => {
    expect(() => parseJsonLenient('{"key":')).toThrow(SyntaxError);
  });

  it('throws on invalid JSON even with Chinese quotes (structural error remains)', () => {
    // 中文引号替换后仍然是结构性错误（缺值）
    const raw = '{\u201Ckey\u201D:}';
    expect(() => parseJsonLenient(raw)).toThrow(SyntaxError);
  });

  it('throws on empty string', () => {
    expect(() => parseJsonLenient('')).toThrow(SyntaxError);
  });

  it('throws on non-JSON text', () => {
    expect(() => parseJsonLenient('hello world')).toThrow(SyntaxError);
  });

  // ============================================================
  // 边界场景
  // ============================================================
  it('preserves Chinese quotes inside string values (no fallback triggered)', () => {
    // 字符串值内的中文引号是合法 JSON 字符，原生解析成功，不进入容错路径
    const raw = '{"msg":"他说\u201C你好\u201D"}';
    const result = parseJsonLenient(raw) as { msg: string };
    expect(result.msg).toBe('他说\u201C你好\u201D');
  });

  it('handles whitespace-only input', () => {
    expect(() => parseJsonLenient('   ')).toThrow(SyntaxError);
  });

  it('handles very large valid JSON', () => {
    const items = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `item${i}` }));
    const raw = JSON.stringify(items);
    const result = parseJsonLenient(raw) as Array<{ id: number; name: string }>;
    expect(result).toHaveLength(1000);
    expect(result[999].id).toBe(999);
  });
});

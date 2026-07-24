/**
 * JSON 解析容错工具
 *
 * 来源: P4-008 四层 smoke test 发现——DeepSeek 偶发输出中文引号（“” U+201C/U+201D）
 *       导致 4 个 parser（reviewer/editor/diagnosis/teacher）的 JSON.parse 失败，
 *       进而触发整条链路降级。本工具提供统一容错入口。
 *
 * 设计:
 * - 零开销路径：原生 JSON.parse 成功时直接返回，不额外分配字符串
 * - 容错路径：原生解析失败 + 含中文引号 → 替换后重试
 * - 不可容错路径：原生解析失败 + 无中文引号 → 抛出原始异常，调用方按既有逻辑降级
 *
 * 不做的事:
 * - 不处理中文逗号（，）/中文冒号（：）——这两类字符可能出现在字符串值内，
 *   全局替换会破坏字符串内容；而中文引号在合法 JSON 字符串值内不会以结构性字符出现
 * - 不做 markdown 代码块标记容错——由各 parser 自行处理（保持现有职责划分）
 */

/**
 * 容错 JSON 解析。
 *
 * @param jsonStr 待解析的 JSON 字符串
 * @returns 解析后的值（类型未知，调用方需自行校验）
 * @throws 当 jsonStr 无法解析（即使替换中文引号后仍失败）时抛出 SyntaxError
 */
export function parseJsonLenient(jsonStr: string): unknown {
  try {
    return JSON.parse(jsonStr);
  } catch (originalError) {
    // 容错：LLM 偶发输出中文引号（U+201C 左双引号 / U+201D 右双引号）
    const fixed = jsonStr.replace(/[\u201C\u201D]/g, '"');
    if (fixed === jsonStr) {
      // 没有中文引号可替换，无法容错——抛出原始异常让调用方降级
      throw originalError;
    }
    // 替换后重试；若仍失败，抛出第二次异常让调用方降级
    return JSON.parse(fixed);
  }
}

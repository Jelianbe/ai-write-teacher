/**
 * 训练结果解析
 *
 * 从 AI 回复中解析训练结果（passed/partial/failed）。
 * 从 chat-service.ts 拆出，纯函数无 IO 依赖。
 */

const TRAINING_RESULT_PATTERNS = {
  passed: ['达标', '通过', '很好', '完成', '成功'],
  partial: ['部分达标', '部分正确', '方向对了', '还需要'],
  failed: ['未达标', '未通过', '需要重新', '不太对'],
} as const;

/**
 * 从AI回复中解析训练结果
 */
export function parseTrainingResult(content: string): 'passed' | 'partial' | 'failed' | null {
  // 优先匹配精确短语
  if (content.includes('部分达标')) return 'partial';
  if (content.includes('未达标')) return 'failed';
  if (content.includes('达标')) return 'passed';

  // 其次匹配关键词
  for (const [result, keywords] of Object.entries(TRAINING_RESULT_PATTERNS)) {
    for (const kw of keywords) {
      if (content.includes(kw)) {
        return result as 'passed' | 'partial' | 'failed';
      }
    }
  }

  return null;
}

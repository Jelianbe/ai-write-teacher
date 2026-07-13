/**
 * 图标常量集
 * 统一管理所有 emoji 图标，避免散落导致不一致。
 * 命名约定：功能域_语义
 */

export const icons = {
  // 导航类
  back: '←',
  forward: '→',
  close: '✕',
  chevronDown: '▾',
  chevronRight: '▶',
  chevronDownBold: '▼',

  // 状态类
  check: '✓',
  warning: '⚠',
  warningEmoji: '⚠️',

  // 功能类（Tab/工具）
  chat: '💬',
  bookshelf: '📚',
  search: '🔍',
  sparkle: '✨',
  list: '📋',
  attitude: '🎭',
  edit: '✏️',
  target: '🎯',
  chart: '📊',
  rocket: '🚀',
  link: '🔗',
  bulb: '💡',
  dizzyFace: '😵',

  // 空态图标
  emptyBook: '📚',
  emptyChapter: '📝',
  emptyTrend: '📈',
} as const;

export type IconName = keyof typeof icons;

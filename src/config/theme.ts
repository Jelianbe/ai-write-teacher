/**
 * 设计 Token 集中管理
 * 提取自原 127 处硬编码颜色的高频值，统一严重度配色。
 * 后续新增样式应优先引用本文件，避免再次散落。
 */

export const colors = {
  // 背景层
  bgApp: '#f9f8fb',
  bgCard: '#ffffff',
  bgSubtle: '#f9fafb',
  bgMuted: '#f3f4f6',

  // 文字
  textPrimary: '#1f2937',
  textSecondary: '#374151',
  textTertiary: '#4b5563',
  textMuted: '#6b7280',
  textDisabled: '#9ca3af',

  // 品牌
  brand: '#6366f1',
  brandSoft: '#eef2ff',
  brandBorder: '#e5e7eb',

  // 严重度（统一 L2 为 #f59e0b，消除原 #eab308 / #f59e0b 双值）
  severity: {
    L1: '#22c55e',
    L2: '#f59e0b',
    L3: '#ef4444',
  },
  severityBg: {
    L1: '#dcfce7',
    L2: '#fef3c7',
    L3: '#fee2e2',
  },

  // 状态
  success: '#22c55e',
  warning: '#f59e0b',
  danger: '#ef4444',
  dangerText: '#dc2626',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  info: '#6366f1',

  // 阶段色（保持与 ProgressCard 一致）
  phase: {
    P0_ENGAGE: '#6366f1',
    P1_WORLD: '#f59e0b',
    P2_PRACTICE_LOOP: '#22c55e',
    P3_TRAINING: '#3b82f6',
    P4_REVIEW: '#8b5cf6',
  },

  // 分隔线
  divider: '#f0f0f0',
  border: '#e5e7eb',
  borderSoft: '#f3f4f6',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 14,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 6,
  base: 8,
  md: 10,
  lg: 12,
  xl: 16,
  xxl: 20,
} as const;

export const typography = {
  xs: { fontSize: 11 },
  sm: { fontSize: 12 },
  base: { fontSize: 13 },
  md: { fontSize: 14, fontWeight: '500' as const },
  lg: { fontSize: 15 },
  xl: { fontSize: 16, fontWeight: '600' as const },
  xxl: { fontSize: 18, fontWeight: '600' as const },
  title: { fontSize: 28, fontWeight: '700' as const },
} as const;

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
} as const;

export const animations = {
  duration: {
    fast: 150,
    base: 250,
    slow: 400,
  },
  easing: {
    // React Native Animated.timing 标准缓动字符串
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
  },
} as const;

export type Severity = keyof typeof colors.severity;

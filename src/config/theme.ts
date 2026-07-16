/**
 * TraeWork Design Token 集中管理
 * 提取自 chat-detail.html / bookshelf.html / chat-list.html 设计稿
 * 后续新增样式应优先引用本文件，禁止硬编码颜色值。
 */

export const colors = {
  // ── 背景层 ──
  bgApp: '#FFFFFF',
  bgCard: '#FFFFFF',
  bgSubtle: '#F5F5F5',
  bgMuted: '#E5E5E5',
  bgOverlayL1: 'rgba(115, 115, 115, 0.08)',
  bgOverlayL2: 'rgba(115, 115, 115, 0.12)',
  bgInvert: '#262626',
  bgInvertHover: '#404040',
  bgInvertActive: '#171717',

  // ── 文字 ──
  textPrimary: '#171717',
  textSecondary: '#404040',
  textTertiary: '#737373',
  textMuted: '#404040',
  textDisabled: '#A1A1A1',
  textOnBrand: '#FFFFFF',
  textBrand: '#4B3FE3',

  // ── 品牌色 ──
  brand: '#4B3FE3',
  brandHover: '#6A6FFF',
  brandActive: '#3F31C6',
  brandDisabled: 'rgba(75, 63, 227, 0.22)',
  brandSoft: '#E5EAFF',
  brandBorder: 'rgba(115, 115, 115, 0.12)',

  // ── 严重度 (TraeWork 状态色) ──
  severity: {
    L1: '#15A877',
    L2: '#E27900',
    L3: '#E8463A',
  },
  severityBg: {
    L1: 'rgba(64, 176, 139, 0.12)',
    L2: 'rgba(226, 121, 0, 0.12)',
    L3: 'rgba(232, 70, 58, 0.12)',
  },

  // ── 状态色 ──
  success: '#15A877',
  successHover: '#2FB287',
  successActive: '#1E8B56',
  warning: '#E27900',
  warningHover: '#F39A35',
  warningActive: '#C46F11',
  danger: '#E8463A',
  dangerHover: '#EA574C',
  dangerActive: '#C9382F',
  dangerText: '#E8463A',
  dangerBg: 'rgba(232, 70, 58, 0.12)',
  dangerBorder: 'rgba(232, 70, 58, 0.16)',
  info: '#2F74FF',

  // ── 阶段色 ──
  phase: {
    P0_ENGAGE: '#4B3FE3',
    P1_WORLD: '#E27900',
    P2_PRACTICE_LOOP: '#15A877',
    P3_TRAINING: '#2F74FF',
    P4_REVIEW: '#9570FF',
  },

  // ── 分隔线 / 边框 ──
  divider: 'rgba(115, 115, 115, 0.12)',
  border: 'rgba(115, 115, 115, 0.12)',
  borderStrong: 'rgba(115, 115, 115, 0.18)',
  borderSoft: 'rgba(115, 115, 115, 0.12)',
  borderContrast: '#000000',
} as const;

export const spacing = {
  xs: 2,
  sm: 4,
  sm2: 6,
  md: 8,
  md2: 10,
  base: 12,
  lg: 16,
  lg2: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
  massive: 64,
} as const;

export const radius = {
  xs: 2,
  sm: 4,
  md: 6,
  base: 8,
  xl: 10,
  lg: 12,
  xl2: 16,
  xxl: 20,
  xxxl: 24,
  huge: 32,
  full: 999,
} as const;

export const typography = {
  xs: { fontSize: 10, lineHeight: 14, fontWeight: '400' as const },
  sm: { fontSize: 11, lineHeight: 16, fontWeight: '400' as const },
  md: { fontSize: 12, lineHeight: 18, fontWeight: '400' as const },
  base: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  lg: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  xl: { fontSize: 18, lineHeight: 28, fontWeight: '600' as const },
  xxl: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const },
  headingXs: { fontSize: 13, lineHeight: 20, fontWeight: '600' as const },
  headingSm: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  bodySm: { fontSize: 11, lineHeight: 16 },
  bodyBase: { fontSize: 14, lineHeight: 20 },
} as const;

export const shadows = {
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
} as const;

export const fontFamily = {
  default: '"SF Pro Text", "PingFang SC", system-ui, -apple-system, sans-serif',
  heading: '"SF Pro", "PingFang SC", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
};

export const iconSize = {
  sm: 12,
  md: 14,
  base: 16,
  lg: 20,
  xl: 24,
} as const;

export const animations = {
  duration: {
    fast: 120,
    base: 250,
    slow: 400,
  },
  easing: {
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
  },
} as const;

export type Severity = keyof typeof colors.severity;

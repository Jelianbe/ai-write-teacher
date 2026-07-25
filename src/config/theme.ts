/**
 * TraeWork Design Token 集中管理
 * 提取自 chat-detail.html / bookshelf.html / chat-list.html 设计稿
 * 后续新增样式应优先引用本文件，禁止硬编码颜色值。
 *
 * T-034 暗色模式（批 1：基础设施铺路）：
 * - lightColors：原 colors 重命名，值不变
 * - darkColors：与 lightColors 同结构，暗色对应值
 * - colors：保留为 lightColors 别名，确保批 1 不破坏现有 80 个文件的 import { colors }
 * - ThemeProvider/useThemeColors：批 2-4 业务组件切换到 hook 时使用
 */

import { createElement, createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

// ── 浅色 token（原 colors 重命名，值保持不变）──
export const lightColors = {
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
  // ── 品牌色上的文字/分隔（用于品牌色背景上的次级文字）──
  textOnBrandSecondary: 'rgba(255, 255, 255, 0.7)',
  textOnBrandEmphasis: 'rgba(255, 255, 255, 0.85)',
  textOnBrandMuted: 'rgba(255, 255, 255, 0.6)',
  dividerOnBrand: 'rgba(255, 255, 255, 0.2)',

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
  successSoft: 'rgba(21, 168, 119, 0.12)',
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

  // ── 状态徽章色（章节状态等，与 success/warning 色相不同）──
  statusBadge: {
    draft: '#9CA3AF', // 灰色（草稿）
    revising: '#F59E0B', // amber-500（修改中）
    complete: '#22C55E', // green-500（已完成）
  },

  // ── 软色背景（用于 Banner/Tag）──
  warningSoft: 'rgba(226, 121, 0, 0.12)', // 等同 severityBg.L2
  warningSoftBg: '#FFEDD5', // 练习阶段纯色背景（SubphaseIndicator）
  warningBorder: '#FCD34D',
  infoSoft: '#DBEAFE', // 诊断阶段纯色背景（SubphaseIndicator）
  infoBorder: '#93C5FD',

  // ── 阶段色 ──
  phase: {
    P0_ENGAGE: '#4B3FE3',
    P1_WORLD: '#E27900',
    P2_PRACTICE_LOOP: '#15A877',
    P3_TRAINING: '#2F74FF',
    P4_REVIEW: '#9570FF',
  },

  // ── 卡片专用背景 ──
  bgSoftest: '#F9FAFB',
  bgTint: '#F3F4F6',

  // ── 结果状态背景色（阶段总结/评估报告用）──
  resultBg: {
    passed: '#DCFCE7',
    partial: '#FEF3C7',
    failed: '#FEE2E2',
    default: '#EEF2FF',
  },

  // ── 提示/建议区域 ──
  suggestBg: '#FEFCE8',
  suggestText: '#713F12',
  suggestTitle: '#854D0E',
  suggestBullet: '#CA8A04',

  // ── 练习目标区域 ──
  goalBg: '#ECFDF5',
  goalText: '#065F46',

  // ── 分隔线 / 边框 ──
  divider: 'rgba(115, 115, 115, 0.12)',
  border: 'rgba(115, 115, 115, 0.12)',
  borderStrong: 'rgba(115, 115, 115, 0.18)',
  borderSoft: 'rgba(115, 115, 115, 0.12)',
  borderSolid: '#E5E7EB',
  borderContrast: '#000000',

  // ── 遮罩层（Modal/Sheet 背景） ──
  overlayStrong: 'rgba(0, 0, 0, 0.5)',
  overlayStronger: 'rgba(0, 0, 0, 0.55)',
  overlayMedium: 'rgba(0, 0, 0, 0.4)',
  overlayLight: 'rgba(0, 0, 0, 0.32)',
  overlaySubtle: 'rgba(0, 0, 0, 0.04)',

  // ── 页面背景 / 文字辅助色（progress-detail 等页面用） ──
  bgPageTint: '#F9F8FB',
  textGrayStrong: '#1F2937',
  dangerDeep: '#991B1B',
  indigo: '#6366F1',
} as const;

// ── 暗色 token（与 lightColors 同结构）──
export const darkColors = {
  // ── 背景层（暗色：深灰/黑）──
  bgApp: '#0F0F0F',
  bgCard: '#1A1A1A',
  bgSubtle: '#262626',
  bgMuted: '#404040',
  bgOverlayL1: 'rgba(255, 255, 255, 0.06)',
  bgOverlayL2: 'rgba(255, 255, 255, 0.10)',
  bgInvert: '#F5F5F5',
  bgInvertHover: '#E5E5E5',
  bgInvertActive: '#FFFFFF',

  // ── 文字（暗色：浅色文字）──
  textPrimary: '#F5F5F5',
  textSecondary: '#D4D4D4',
  textTertiary: '#A3A3A3',
  textMuted: '#D4D4D4',
  textDisabled: '#525252',
  textOnBrand: '#FFFFFF',
  textBrand: '#A5A0FF',
  textOnBrandSecondary: 'rgba(255, 255, 255, 0.7)',
  textOnBrandEmphasis: 'rgba(255, 255, 255, 0.85)',
  textOnBrandMuted: 'rgba(255, 255, 255, 0.6)',
  dividerOnBrand: 'rgba(255, 255, 255, 0.2)',

  // ── 品牌色（暗色：保持品牌识别，略调亮）──
  brand: '#6A6FFF',
  brandHover: '#8585FF',
  brandActive: '#5A55E0',
  brandDisabled: 'rgba(106, 111, 255, 0.22)',
  brandSoft: 'rgba(106, 111, 255, 0.15)',
  brandBorder: 'rgba(255, 255, 255, 0.12)',

  // ── 严重度（暗色：略调亮以保证对比度）──
  severity: {
    L1: '#3DD598',
    L2: '#F5A623',
    L3: '#FF6B6B',
  },
  severityBg: {
    L1: 'rgba(61, 213, 152, 0.15)',
    L2: 'rgba(245, 166, 35, 0.15)',
    L3: 'rgba(255, 107, 107, 0.15)',
  },

  // ── 状态色（暗色：略调亮）──
  success: '#3DD598',
  successHover: '#5AE0A8',
  successActive: '#2EB87F',
  successSoft: 'rgba(61, 213, 152, 0.15)',
  warning: '#F5A623',
  warningHover: '#FFB84D',
  warningActive: '#D48818',
  danger: '#FF6B6B',
  dangerHover: '#FF8585',
  dangerActive: '#E05252',
  dangerText: '#FF6B6B',
  dangerBg: 'rgba(255, 107, 107, 0.15)',
  dangerBorder: 'rgba(255, 107, 107, 0.20)',
  info: '#5B9BFF',

  // ── 状态徽章色（暗色：调亮）──
  statusBadge: {
    draft: '#6B7280',
    revising: '#FBBF24',
    complete: '#4ADE80',
  },

  // ── 软色背景 ──
  warningSoft: 'rgba(245, 166, 35, 0.15)',
  warningSoftBg: 'rgba(245, 166, 35, 0.15)', // 练习阶段半透明背景（暗色）
  warningBorder: '#FCD34D',
  infoSoft: 'rgba(91, 155, 255, 0.15)', // 诊断阶段半透明背景（暗色）
  infoBorder: '#93C5FD',

  // ── 阶段色（暗色：调亮）──
  phase: {
    P0_ENGAGE: '#6A6FFF',
    P1_WORLD: '#F5A623',
    P2_PRACTICE_LOOP: '#3DD598',
    P3_TRAINING: '#5B9BFF',
    P4_REVIEW: '#B09CFF',
  },

  // ── 卡片专用背景 ──
  bgSoftest: '#1F1F1F',
  bgTint: '#262626',

  // ── 结果状态背景色（暗色：深色背景）──
  resultBg: {
    passed: 'rgba(61, 213, 152, 0.15)',
    partial: 'rgba(245, 166, 35, 0.15)',
    failed: 'rgba(255, 107, 107, 0.15)',
    default: 'rgba(106, 111, 255, 0.15)',
  },

  // ── 提示/建议区域（暗色）──
  suggestBg: 'rgba(245, 166, 35, 0.10)',
  suggestText: '#FCD34D',
  suggestTitle: '#FBBF24',
  suggestBullet: '#F59E0B',

  // ── 练习目标区域（暗色）──
  goalBg: 'rgba(61, 213, 152, 0.10)',
  goalText: '#3DD598',

  // ── 分隔线 / 边框（暗色：浅色半透明）──
  divider: 'rgba(255, 255, 255, 0.10)',
  border: 'rgba(255, 255, 255, 0.10)',
  borderStrong: 'rgba(255, 255, 255, 0.18)',
  borderSoft: 'rgba(255, 255, 255, 0.10)',
  borderSolid: '#404040',
  borderContrast: '#FFFFFF',

  // ── 遮罩层（暗色：保持不变）──
  overlayStrong: 'rgba(0, 0, 0, 0.7)',
  overlayStronger: 'rgba(0, 0, 0, 0.75)',
  overlayMedium: 'rgba(0, 0, 0, 0.6)',
  overlayLight: 'rgba(0, 0, 0, 0.5)',
  overlaySubtle: 'rgba(0, 0, 0, 0.20)',

  // ── 页面背景 / 文字辅助色 ──
  bgPageTint: '#0A0A0A',
  textGrayStrong: '#F5F5F5',
  dangerDeep: '#FCA5A5',
  indigo: '#818CF8',
} as const;

// ── 向后兼容别名（批 2-4 才会切换业务组件到 useThemeColors）──
export const colors = lightColors;

// ── 主题类型 ──
// 联合类型：保留 as const 字面量，同时允许 light/dark 互换
export type ThemeColors = typeof lightColors | typeof darkColors;

// ── ThemeProvider Context ──
interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: lightColors,
  isDark: false,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const isDark = systemScheme === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: isDark ? darkColors : lightColors,
      isDark,
    }),
    [isDark]
  );

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useThemeColors(): ThemeContextValue {
  return useContext(ThemeContext);
}

export const spacing = {
  xs: 2,
  sm: 4,
  sm2: 6,
  md: 8,
  md2: 10,
  base: 12,
  md3: 14,
  lg: 16,
  lg2: 20,
  xl: 24,
  xl2: 28,
  xxl: 32,
  xxxl: 40,
  huge: 48,
  massive: 64,
} as const;

export const radius = {
  xs: 2,
  sm2: 3,
  sm: 4,
  md: 6,
  base: 8,
  xl: 10,
  xl3: 11,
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
  base2: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  lg: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  xl: { fontSize: 18, lineHeight: 28, fontWeight: '600' as const },
  xxl: { fontSize: 20, lineHeight: 28, fontWeight: '600' as const },
  xxl2: { fontSize: 24, lineHeight: 32, fontWeight: '600' as const },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '700' as const },
  hero: { fontSize: 32, lineHeight: 40, fontWeight: '700' as const },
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
  /** message-card / panel 使用的较大阴影 */
  cardElevated: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  /** 下拉菜单/浮层阴影 */
  dropdown: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  /** 庆典弹窗阴影 */
  celebration: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 16,
  },
} as const;

export const fontFamily = {
  // Android: Roboto / Noto Sans SC（系统默认中文字体）
  // iOS 通过 Expo 自动回退到 SF Pro / PingFang SC
  default: '"Roboto", "Noto Sans SC", system-ui, sans-serif',
  heading: '"Roboto", "Noto Sans SC", system-ui, sans-serif',
  mono: '"Roboto Mono", "JetBrains Mono", ui-monospace, monospace',
};

export const iconSize = {
  sm: 12,
  md: 14,
  base: 16,
  md2: 18,
  lg: 20,
  lg2: 22,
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

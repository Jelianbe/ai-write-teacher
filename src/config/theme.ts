/**
 * 月色竹青 Design Token 集中管理
 *
 * 设计理念：「月笙」= 月色 + 笙（竹制古典乐器）
 * 主色深墨竹青 #2D5A52，呼应品牌名中的「笙」——竹之色。
 * 严重度用矿物色体系：竹绿 / 琥珀金 / 朱砂红，取代 Tailwind 鲜色。
 * 所有中性色微微向青绿倾斜，形成统一的「月下竹林」色温。
 *
 * 暗色模式：月夜竹林意象，深墨青黑底 + 月白文字 + 月色竹青强调。
 */

import { createElement, createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

// ── 浅色 token：月色竹青 ──
export const lightColors = {
  // ── 背景层（冷青灰白系，微微向竹青倾斜）──
  bgApp: '#F7F8F6',
  bgCard: '#FFFFFF',
  bgSubtle: '#F0F2F0',
  bgMuted: '#E5E8E5',
  bgOverlayL1: 'rgba(31, 36, 33, 0.06)',
  bgOverlayL2: 'rgba(31, 36, 33, 0.10)',
  bgInvert: '#1A2421',
  bgInvertHover: '#243530',
  bgInvertActive: '#0F1513',

  // ── 文字（墨青黑系，比纯黑柔和）──
  textPrimary: '#1F2421',
  textSecondary: '#4A5249',
  textTertiary: '#6B7269',
  textMuted: '#6B7269',
  textDisabled: '#A8ACA6',
  textOnBrand: '#FFFFFF',
  textBrand: '#2D5A52',
  textOnBrandSecondary: 'rgba(255, 255, 255, 0.7)',
  textOnBrandEmphasis: 'rgba(255, 255, 255, 0.85)',
  textOnBrandMuted: 'rgba(255, 255, 255, 0.6)',
  dividerOnBrand: 'rgba(255, 255, 255, 0.2)',

  // ── 品牌色：深墨竹青 ──
  brand: '#2D5A52',
  brandHover: '#3A6B62',
  brandActive: '#244943',
  brandDisabled: 'rgba(45, 90, 82, 0.22)',
  brandSoft: '#E8F0ED',
  brandBorder: 'rgba(45, 90, 82, 0.18)',

  // ── 严重度（矿物色系：竹绿 / 琥珀金 / 朱砂红）──
  severity: {
    L1: '#5B8C6F',
    L2: '#B8956E',
    L3: '#C45B5B',
  },
  severityBg: {
    L1: 'rgba(91, 140, 111, 0.12)',
    L2: 'rgba(184, 149, 110, 0.12)',
    L3: 'rgba(196, 91, 91, 0.12)',
  },

  // ── 状态色（统一矿物色系）──
  success: '#5B8C6F',
  successHover: '#6FA082',
  successActive: '#4A7A5E',
  successSoft: 'rgba(91, 140, 111, 0.12)',
  warning: '#B8956E',
  warningHover: '#C9A67E',
  warningActive: '#A6845D',
  danger: '#C45B5B',
  dangerHover: '#D06B6B',
  dangerActive: '#AE4D4D',
  dangerText: '#C45B5B',
  dangerBg: 'rgba(196, 91, 91, 0.12)',
  dangerBorder: 'rgba(196, 91, 91, 0.16)',
  info: '#5B8C8C',

  // ── 状态徽章色 ──
  statusBadge: {
    draft: '#8A9089',
    revising: '#B8956E',
    complete: '#5B8C6F',
  },

  // ── 软色背景 ──
  warningSoft: 'rgba(184, 149, 110, 0.12)',
  warningSoftBg: '#F5EFE6',
  warningBorder: '#D4B896',
  infoSoft: '#E6F0F0',
  infoBorder: '#9CC4C4',

  // ── 阶段色 ──
  phase: {
    P0_ENGAGE: '#2D5A52',
    P1_WORLD: '#B8956E',
    P2_PRACTICE_LOOP: '#5B8C6F',
    P3_TRAINING: '#5B8C8C',
    P4_REVIEW: '#8A7A9E',
  },

  // ── 卡片专用背景 ──
  bgSoftest: '#F7F8F6',
  bgTint: '#F0F2F0',

  // ── 结果状态背景色 ──
  resultBg: {
    passed: '#E8F0ED',
    partial: '#F5EFE6',
    failed: '#F5E6E6',
    default: '#E6F0F0',
  },

  // ── 提示/建议区域 ──
  suggestBg: '#F5EFE6',
  suggestText: '#6B5A3E',
  suggestTitle: '#8A6F4A',
  suggestBullet: '#B8956E',

  // ── 练习目标区域 ──
  goalBg: '#E8F0ED',
  goalText: '#3A6B5E',

  // ── 分隔线 / 边框（青灰系）──
  divider: '#E0E4E0',
  border: 'rgba(31, 36, 33, 0.12)',
  borderStrong: '#C8CFC8',
  borderSoft: '#E0E4E0',
  borderSolid: '#D0D5D0',
  borderContrast: '#000000',

  // ── 遮罩层 ──
  overlayStrong: 'rgba(15, 21, 19, 0.5)',
  overlayStronger: 'rgba(15, 21, 19, 0.55)',
  overlayMedium: 'rgba(15, 21, 19, 0.4)',
  overlayLight: 'rgba(15, 21, 19, 0.32)',
  overlaySubtle: 'rgba(15, 21, 19, 0.04)',

  // ── 页面背景 / 文字辅助色 ──
  bgPageTint: '#F7F8F6',
  textGrayStrong: '#1F2421',
  dangerDeep: '#8A3D3D',
} as const;

// ── 暗色 token：月夜竹林 ──
export const darkColors = {
  // ── 背景层（月夜深墨青黑）──
  bgApp: '#0F1513',
  bgCard: '#1A2421',
  bgSubtle: '#242E2A',
  bgMuted: '#2E3835',
  bgOverlayL1: 'rgba(255, 255, 255, 0.06)',
  bgOverlayL2: 'rgba(255, 255, 255, 0.10)',
  bgInvert: '#E8EFEB',
  bgInvertHover: '#D5DDD8',
  bgInvertActive: '#FFFFFF',

  // ── 文字（月白系）──
  textPrimary: '#E8EFEB',
  textSecondary: '#B8C4BE',
  textTertiary: '#8A968F',
  textMuted: '#6B7269',
  textDisabled: '#4A5249',
  textOnBrand: '#FFFFFF',
  textBrand: '#6B9C8F',
  textOnBrandSecondary: 'rgba(255, 255, 255, 0.7)',
  textOnBrandEmphasis: 'rgba(255, 255, 255, 0.85)',
  textOnBrandMuted: 'rgba(255, 255, 255, 0.6)',
  dividerOnBrand: 'rgba(255, 255, 255, 0.2)',

  // ── 品牌色（月色竹青，暗色调亮）──
  brand: '#6B9C8F',
  brandHover: '#7FAEA2',
  brandActive: '#5A8B7E',
  brandDisabled: 'rgba(107, 156, 143, 0.22)',
  brandSoft: 'rgba(107, 156, 143, 0.15)',
  brandBorder: 'rgba(107, 156, 143, 0.25)',

  // ── 严重度（暗色调亮保证对比度）──
  severity: {
    L1: '#7BAE8F',
    L2: '#D4B896',
    L3: '#D67474',
  },
  severityBg: {
    L1: 'rgba(123, 174, 143, 0.15)',
    L2: 'rgba(212, 184, 150, 0.15)',
    L3: 'rgba(214, 116, 116, 0.15)',
  },

  // ── 状态色 ──
  success: '#7BAE8F',
  successHover: '#8FC0A2',
  successActive: '#6B9C7E',
  successSoft: 'rgba(123, 174, 143, 0.15)',
  warning: '#D4B896',
  warningHover: '#E2C6A8',
  warningActive: '#BFA67E',
  danger: '#D67474',
  dangerHover: '#E28484',
  dangerActive: '#C06262',
  dangerText: '#D67474',
  dangerBg: 'rgba(214, 116, 116, 0.15)',
  dangerBorder: 'rgba(214, 116, 116, 0.20)',
  info: '#7BAEAE',

  // ── 状态徽章色 ──
  statusBadge: {
    draft: '#6B7269',
    revising: '#D4B896',
    complete: '#7BAE8F',
  },

  // ── 软色背景 ──
  warningSoft: 'rgba(212, 184, 150, 0.15)',
  warningSoftBg: 'rgba(212, 184, 150, 0.15)',
  warningBorder: '#D4B896',
  infoSoft: 'rgba(123, 174, 174, 0.15)',
  infoBorder: '#7BAEAE',

  // ── 阶段色 ──
  phase: {
    P0_ENGAGE: '#6B9C8F',
    P1_WORLD: '#D4B896',
    P2_PRACTICE_LOOP: '#7BAE8F',
    P3_TRAINING: '#7BAEAE',
    P4_REVIEW: '#A5A0C8',
  },

  // ── 卡片专用背景 ──
  bgSoftest: '#0F1513',
  bgTint: '#242E2A',

  // ── 结果状态背景色 ──
  resultBg: {
    passed: 'rgba(123, 174, 143, 0.15)',
    partial: 'rgba(212, 184, 150, 0.15)',
    failed: 'rgba(214, 116, 116, 0.15)',
    default: 'rgba(107, 156, 143, 0.15)',
  },

  // ── 提示/建议区域 ──
  suggestBg: 'rgba(212, 184, 150, 0.10)',
  suggestText: '#D4B896',
  suggestTitle: '#E2C6A8',
  suggestBullet: '#D4B896',

  // ── 练习目标区域 ──
  goalBg: 'rgba(123, 174, 143, 0.10)',
  goalText: '#7BAE8F',

  // ── 分隔线 / 边框 ──
  divider: 'rgba(255, 255, 255, 0.10)',
  border: 'rgba(255, 255, 255, 0.10)',
  borderStrong: 'rgba(255, 255, 255, 0.18)',
  borderSoft: 'rgba(255, 255, 255, 0.10)',
  borderSolid: '#2E3835',
  borderContrast: '#FFFFFF',

  // ── 遮罩层 ──
  overlayStrong: 'rgba(0, 0, 0, 0.7)',
  overlayStronger: 'rgba(0, 0, 0, 0.75)',
  overlayMedium: 'rgba(0, 0, 0, 0.6)',
  overlayLight: 'rgba(0, 0, 0, 0.5)',
  overlaySubtle: 'rgba(0, 0, 0, 0.20)',

  // ── 页面背景 / 文字辅助色 ──
  bgPageTint: '#0F1513',
  textGrayStrong: '#E8EFEB',
  dangerDeep: '#D67474',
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
  // 宋体：文学调性标题用（呼应「月笙」品牌，来源 D0 设计真源 colors_and_type.css）
  serif: '"Noto Serif SC", "Source Han Serif SC", "STSong", Georgia, serif',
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

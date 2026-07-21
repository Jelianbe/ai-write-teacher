import { renderHook } from '@testing-library/react-native';
import { ThemeProvider, useThemeColors, lightColors, darkColors } from '../theme';

test('useThemeColors 默认返回浅色', () => {
  const { result } = renderHook(() => useThemeColors(), {
    wrapper: ({ children }) => <ThemeProvider>{children}</ThemeProvider>,
  });
  expect(result.current.colors).toBe(lightColors);
  expect(result.current.isDark).toBe(false);
});

test('colors 向后兼容别名仍指向 lightColors', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { colors } = require('../theme');
  expect(colors).toBe(lightColors);
});

test('darkColors 与 lightColors 结构相同', () => {
  const lightKeys = Object.keys(lightColors);
  const darkKeys = Object.keys(darkColors);
  expect(darkKeys).toEqual(lightKeys);
});

test('darkColors.severity 与 lightColors.severity 结构相同', () => {
  expect(Object.keys(darkColors.severity)).toEqual(Object.keys(lightColors.severity));
});

test('darkColors.severityBg 与 lightColors.severityBg 结构相同', () => {
  expect(Object.keys(darkColors.severityBg)).toEqual(Object.keys(lightColors.severityBg));
});

test('darkColors.statusBadge 与 lightColors.statusBadge 结构相同', () => {
  expect(Object.keys(darkColors.statusBadge)).toEqual(Object.keys(lightColors.statusBadge));
});

test('darkColors.phase 与 lightColors.phase 结构相同', () => {
  expect(Object.keys(darkColors.phase)).toEqual(Object.keys(lightColors.phase));
});

test('darkColors.resultBg 与 lightColors.resultBg 结构相同', () => {
  expect(Object.keys(darkColors.resultBg)).toEqual(Object.keys(lightColors.resultBg));
});

test('lightColors 保留原 colors 值（关键 token 抽样）', () => {
  expect(lightColors.bgApp).toBe('#FFFFFF');
  expect(lightColors.brand).toBe('#4B3FE3');
  expect(lightColors.textPrimary).toBe('#171717');
  expect(lightColors.severity.L1).toBe('#15A877');
  expect(lightColors.phase.P0_ENGAGE).toBe('#4B3FE3');
});

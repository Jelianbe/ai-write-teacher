import { create } from 'zustand';
import {
  getAppearanceSettings,
  saveAppearanceSettings,
  DEFAULT_APPEARANCE,
  type AppearanceSettings,
  type ThemeMode,
} from '../db/dao/appearance-dao';
import { logWarn } from '../services/error-logger';

interface AppearanceState extends AppearanceSettings {
  /** 是否已从 DB 加载完毕 */
  loaded: boolean;
  /** 从 DB 加载偏好 */
  load: () => Promise<void>;
  /** 更新编辑器字号 */
  setEditorFontSize: (size: number) => void;
  /** 更新编辑器行距 */
  setEditorLineHeight: (height: number) => void;
  /** 更新主题模式 */
  setThemeMode: (mode: ThemeMode) => void;
}

export const useAppearanceStore = create<AppearanceState>((set, get) => ({
  ...DEFAULT_APPEARANCE,
  loaded: false,

  load: async () => {
    try {
      const settings = await getAppearanceSettings();
      set({ ...settings, loaded: true });
    } catch (e) {
      logWarn('加载外观设置失败', { context: { error: String(e) } });
      set({ loaded: true });
    }
  },

  setEditorFontSize: (size: number) => {
    const clamped = Math.max(14, Math.min(22, size));
    set({ editorFontSize: clamped });
    persist(get, { editorFontSize: clamped });
  },

  setEditorLineHeight: (height: number) => {
    const clamped = Math.max(20, Math.min(36, height));
    set({ editorLineHeight: clamped });
    persist(get, { editorLineHeight: clamped });
  },

  setThemeMode: (mode: ThemeMode) => {
    set({ themeMode: mode });
    persist(get, { themeMode: mode });
  },
}));

/** 持久化当前状态 + 覆盖字段 */
function persist(
  get: () => AppearanceState,
  overrides: Partial<AppearanceSettings>,
): void {
  const current = get();
  saveAppearanceSettings({
    editorFontSize: current.editorFontSize,
    editorLineHeight: current.editorLineHeight,
    themeMode: current.themeMode,
    ...overrides,
  }).catch((e) => {
    logWarn('保存外观设置失败', { context: { error: String(e) } });
  });
}

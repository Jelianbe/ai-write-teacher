import { getDb, nowSec } from '../index';

const APPEARANCE_KEY = 'appearance_settings';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppearanceSettings {
  /** 编辑器字号（14-22，默认 16） */
  editorFontSize: number;
  /** 编辑器行距（20-36，默认 26） */
  editorLineHeight: number;
  /** 主题模式 */
  themeMode: ThemeMode;
}

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  editorFontSize: 16,
  editorLineHeight: 26,
  themeMode: 'system',
};

export async function getAppearanceSettings(): Promise<AppearanceSettings> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_state WHERE key = ? LIMIT 1`,
    [APPEARANCE_KEY],
  );
  if (!row) return DEFAULT_APPEARANCE;
  try {
    const parsed = JSON.parse(row.value);
    return {
      editorFontSize: clamp(parsed.editorFontSize, 14, 22, DEFAULT_APPEARANCE.editorFontSize),
      editorLineHeight: clamp(parsed.editorLineHeight, 20, 36, DEFAULT_APPEARANCE.editorLineHeight),
      themeMode: ['system', 'light', 'dark'].includes(parsed.themeMode)
        ? parsed.themeMode
        : DEFAULT_APPEARANCE.themeMode,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export async function saveAppearanceSettings(settings: AppearanceSettings): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  const value = JSON.stringify(settings);
  await db.runAsync(
    `INSERT OR REPLACE INTO app_state (key, value, updated_at) VALUES (?, ?, ?)`,
    [APPEARANCE_KEY, value, now],
  );
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

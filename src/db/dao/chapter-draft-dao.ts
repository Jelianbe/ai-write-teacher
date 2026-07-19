import { getDb, nowSec } from '../index';

const DRAFT_KEY_PREFIX = 'chapter_draft:';

export interface ChapterDraft {
  chapterId: string;
  title: string;
  content: string;
  savedAt: number;
}

function draftKey(chapterId: string): string {
  return `${DRAFT_KEY_PREFIX}${chapterId}`;
}

export async function getChapterDraft(chapterId: string): Promise<ChapterDraft | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_state WHERE key = ? LIMIT 1`,
    [draftKey(chapterId)],
  );
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.value);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      chapterId,
      title: String(parsed.title ?? ''),
      content: String(parsed.content ?? ''),
      savedAt: Number(parsed.savedAt ?? 0),
    };
  } catch {
    return null;
  }
}

export async function saveChapterDraft(
  chapterId: string,
  title: string,
  content: string,
): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  const value = JSON.stringify({ title, content, savedAt: now });
  await db.runAsync(
    `INSERT OR REPLACE INTO app_state (key, value, updated_at) VALUES (?, ?, ?)`,
    [draftKey(chapterId), value, now],
  );
}

export async function clearChapterDraft(chapterId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM app_state WHERE key = ?`, [draftKey(chapterId)]);
}

export async function hasChapterDraft(chapterId: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM app_state WHERE key = ?`,
    [draftKey(chapterId)],
  );
  return (row?.cnt ?? 0) > 0;
}

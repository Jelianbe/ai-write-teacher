import { getDb, uuid, nowSec } from '../index';
import { addReference } from './reference-dao';
import type { Manuscript, Chapter, SessionRow, Message, MessageRole, TeachingPhase, MessageType } from '../../types/db';

/**
 * 基础 CRUD 骨架（manuscript / chapter / session / message）。
 * 只放 P0 主路径用得到的方法，够跑通"新建作品→写章节→提交诊断→对话"即可。
 * 多引用关系见 reference-dao.ts。
 */

// ---------- manuscripts ----------
export async function createManuscript(
  input: Partial<Pick<Manuscript, 'title' | 'description' | 'genre' | 'language'>> = {},
): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  await db.runAsync(
    `INSERT INTO manuscripts (id, title, description, genre, language, status, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
    [id, input.title ?? '', input.description ?? '', input.genre ?? '', input.language ?? '中文', now, now],
  );
  return id;
}

export async function getManuscript(id: string): Promise<Manuscript | null> {
  const db = await getDb();
  return db.getFirstAsync<Manuscript>(
    `SELECT * FROM manuscripts WHERE id = ? LIMIT 1`,
    [id],
  );
}

export async function listManuscripts(): Promise<Manuscript[]> {
  const db = await getDb();
  return db.getAllAsync<Manuscript>(
    `SELECT * FROM manuscripts WHERE status = 'active' ORDER BY sort_order, updated_at DESC`,
  );
}

export async function updateManuscript(
  id: string,
  input: Partial<Pick<Manuscript, 'title' | 'description' | 'genre'>>,
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: (string | number)[] = [];
  if (input.title !== undefined) { sets.push('title = ?'); params.push(input.title); }
  if (input.description !== undefined) { sets.push('description = ?'); params.push(input.description); }
  if (input.genre !== undefined) { sets.push('genre = ?'); params.push(input.genre); }
  if (sets.length === 0) return;
  params.push(nowSec(), id);
  await db.runAsync(
    `UPDATE manuscripts SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`,
    params,
  );
}

export async function deleteManuscript(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE manuscripts SET status = 'archived', updated_at = ? WHERE id = ?`, [nowSec(), id]);
}

// ---------- chapters ----------
export async function createChapter(manuscriptId: string, title = '', content = '', index = 0): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  await db.runAsync(
    `INSERT INTO chapters (id, manuscript_id, title, content, word_count, sort_order, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
    [id, manuscriptId, title, content, content.length, index, now, now],
  );
  return id;
}

export async function saveChapterContent(chapterId: string, content: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE chapters SET content = ?, word_count = ?, updated_at = ? WHERE id = ?`,
    [content, content.length, nowSec(), chapterId],
  );
}

export async function listChapters(manuscriptId: string): Promise<Chapter[]> {
  const db = await getDb();
  return db.getAllAsync<Chapter>(
    `SELECT * FROM chapters WHERE manuscript_id = ? ORDER BY sort_order`,
    [manuscriptId],
  );
}

export async function getChapter(chapterId: string): Promise<Chapter | null> {
  const db = await getDb();
  return db.getFirstAsync<Chapter>(
    `SELECT * FROM chapters WHERE id = ? LIMIT 1`,
    [chapterId],
  );
}

export async function updateChapterTitle(chapterId: string, title: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE chapters SET title = ?, updated_at = ? WHERE id = ?`,
    [title, nowSec(), chapterId],
  );
}

export async function updateChapterDiagnosedAt(chapterId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE chapters SET last_diagnosed_at = ?, updated_at = ? WHERE id = ?`,
    [nowSec(), nowSec(), chapterId],
  );
}

export async function createChaptersBatch(
  manuscriptId: string,
  chapters: Array<{ title: string; content: string }>,
): Promise<number> {
  const db = await getDb();
  const now = nowSec();
  const maxSortOrder = await db.getFirstAsync<{ max: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) AS max FROM chapters WHERE manuscript_id = ?`,
    [manuscriptId],
  );
  let nextSortOrder = (maxSortOrder?.max ?? -1) + 1;

  await db.withTransactionAsync(async () => {
    for (const ch of chapters) {
      const id = uuid();
      await db.runAsync(
        `INSERT INTO chapters (id, manuscript_id, title, content, word_count, sort_order, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
        [id, manuscriptId, ch.title, ch.content, ch.content.length, nextSortOrder++, now, now],
      );
    }
  });

  return chapters.length;
}

// ---------- sessions ----------
/**
 * 取或建作品对应会话。P0 UI 是 1:1（一个作品看最近一个会话），
 * 但表层是 M:N，所以新建时把该作品/章节写成会话的「主引用」（session_reference is_primary=1）。
 * 后续在对话里可继续 addReference 挂更多书/章。
 */
export async function getOrCreateSessionForManuscript(
  manuscriptId: string,
  chapterId: string | null = null,
): Promise<string> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM sessions WHERE manuscript_id = ? ORDER BY updated_at DESC LIMIT 1`,
    [manuscriptId],
  );
  if (existing) return existing.id;

  const id = uuid();
  const now = nowSec();
  await db.runAsync(
    `INSERT INTO sessions (id, title, preview, manuscript_id, chapter_id, diagnosis_summary, created_at, updated_at)
     VALUES (?, '新建会话', '', ?, ?, '{}', ?, ?)`,
    [id, manuscriptId, chapterId, now, now],
  );
  // 同步建 teaching_state（1:1）
  await db.runAsync(
    `INSERT OR IGNORE INTO teaching_state (id, session_id, current_phase, updated_at)
     VALUES (?, ?, 'P0_ENGAGE', ?)`,
    [uuid(), id, now],
  );
  // 建主引用：给了章节就以章节为主引用，否则以作品为主引用
  if (chapterId) {
    await addReference(id, 'chapter', chapterId, { isPrimary: true });
  } else {
    await addReference(id, 'manuscript', manuscriptId, { isPrimary: true });
  }
  return id;
}

/** 新建一个空白对话（不预设引用），用于纯聊天入口 */
export async function createBlankSession(title = '新建会话'): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  await db.runAsync(
    `INSERT INTO sessions (id, title, preview, diagnosis_summary, created_at, updated_at)
     VALUES (?, ?, '', '{}', ?, ?)`,
    [id, title, now, now],
  );
  await db.runAsync(
    `INSERT OR IGNORE INTO teaching_state (id, session_id, current_phase, updated_at)
     VALUES (?, ?, 'P0_ENGAGE', ?)`,
    [uuid(), id, now],
  );
  return id;
}

export async function listSessions(): Promise<SessionRow[]> {
  const db = await getDb();
  return db.getAllAsync<SessionRow>(`SELECT * FROM sessions ORDER BY updated_at DESC`);
}

export type SessionWithPhase = SessionRow & { current_phase: TeachingPhase | null };

export async function listSessionsWithPhase(): Promise<SessionWithPhase[]> {
  const db = await getDb();
  return db.getAllAsync<SessionWithPhase>(`
    SELECT s.*, ts.current_phase
    FROM sessions s
    LEFT JOIN teaching_state ts ON s.id = ts.session_id
    ORDER BY s.updated_at DESC
  `);
}

// ---------- messages ----------
export async function addMessage(
  sessionId: string,
  role: MessageRole,
  content: string,
  messageType: MessageType = 'chat',
): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO messages (id, session_id, role, content, timestamp, message_type) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, sessionId, role, content, now, messageType],
    );
    // 仅普通对话消息更新 preview；卡片类（diagnosis_result / phase_upgrade 等）的 content 是 JSON，
    // 不应污染会话列表的预览文案。
    if (messageType === 'chat') {
      await db.runAsync(
        `UPDATE sessions SET preview = ?, updated_at = ? WHERE id = ?`,
        [content.slice(0, 50), now, sessionId],
      );
    } else {
      await db.runAsync(
        `UPDATE sessions SET updated_at = ? WHERE id = ?`,
        [now, sessionId],
      );
    }
  });
  return id;
}

export async function listMessages(sessionId: string): Promise<Message[]> {
  const db = await getDb();
  return db.getAllAsync<Message>(
    `SELECT * FROM messages WHERE session_id = ? ORDER BY timestamp, id`,
    [sessionId],
  );
}

export async function deleteMessage(sessionId: string, messageId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `DELETE FROM messages WHERE session_id = ? AND id = ?`,
    [sessionId, messageId],
  );
}

// ---------- onboarding ----------
export async function getOnboardingCompleted(): Promise<boolean> {
  const db = await getDb();
  const result = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_state WHERE key = 'onboarding_completed' LIMIT 1`,
  );
  return result?.value === 'true';
}

export async function setOnboardingCompleted(completed: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO app_state (key, value, updated_at) VALUES (?, ?, ?)`,
    ['onboarding_completed', completed ? 'true' : 'false', nowSec()],
  );
}

// ---------- app_state 通用 key-value ----------
/**
 * 从 app_state 表读取指定 key 的值。
 * @returns 未找到时返回 null
 */
export async function getAppStateByKey(key: string): Promise<string | null> {
  const db = await getDb();
  const result = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_state WHERE key = ? LIMIT 1`,
    [key],
  );
  return result?.value ?? null;
}

/**
 * 向 app_state 表写入/覆盖指定 key 的值（UPSERT）。
 */
export async function setAppStateByKey(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO app_state (key, value, updated_at) VALUES (?, ?, ?)`,
    [key, value, nowSec()],
  );
}

// ---------- chapter content adoption ----------
export async function adoptContentToChapter(
  chapterId: string,
  newContent: string,
): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  await db.runAsync(
    `UPDATE chapters
     SET previous_content = content,
         content = ?,
         word_count = ?,
         updated_at = ?
     WHERE id = ?`,
    [newContent, newContent.length, now, chapterId],
  );
}



// ---------- path index queries (for @ mention syntax) ----------

/**
 * 按 sort_order 查询作品。
 * 用于解析 @W001 格式（W001 → sort_order = 0）。
 * @param order 从 0 开始的序号
 */
export async function getManuscriptByOrder(order: number): Promise<Manuscript | null> {
  const db = await getDb();
  return db.getFirstAsync<Manuscript>(
    `SELECT * FROM manuscripts WHERE sort_order = ? AND status = 'active' LIMIT 1`,
    [order],
  );
}

/**
 * 按作品 ID + sort_order 查询章节。
 * 用于解析 @W001/C003 格式（C003 → sort_order = 2）。
 * @param manuscriptId 作品 ID
 * @param order 从 0 开始的序号
 */
export async function getChapterByOrder(manuscriptId: string, order: number): Promise<Chapter | null> {
  const db = await getDb();
  return db.getFirstAsync<Chapter>(
    `SELECT * FROM chapters WHERE manuscript_id = ? AND sort_order = ? LIMIT 1`,
    [manuscriptId, order],
  );
}

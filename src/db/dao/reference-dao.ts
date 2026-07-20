import { getDb, uuid, nowSec } from '../index';
import type { RefType, ReferencedItem, ReferencingSession } from '../../types/db';

/**
 * session_reference DAO —— 对话 ↔ 书/章 双向 M:N 导航的核心。
 *
 * 两个方向：
 *   正向（工作区）：对话 → listReferencesOfSession → 它引用的书/章
 *   反向（详情页）：书/章 → listSessionsReferencing → 引用它的对话
 *
 * 主引用（is_primary=1）：每个对话最多一条，作为会话标题/默认上下文来源，
 * 变更时同步写回 sessions.manuscript_id / chapter_id 冗余缓存。
 */

// ---------- 增：给对话添加一条引用 ----------
export async function addReference(
  sessionId: string,
  refType: RefType,
  refId: string,
  opts: { isPrimary?: boolean; excerptRange?: { start: number; end: number } | null } = {},
): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  const excerpt = opts.excerptRange ? JSON.stringify(opts.excerptRange) : null;

  await db.withTransactionAsync(async () => {
    // 幂等插入（唯一索引 uq_session_reference）
    await db.runAsync(
      `INSERT INTO session_reference (id, session_id, ref_type, ref_id, is_primary, excerpt_range, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(session_id, ref_type, ref_id) DO UPDATE SET excerpt_range = excluded.excerpt_range`,
      [id, sessionId, refType, refId, excerpt, now],
    );
    if (opts.isPrimary) {
      await setPrimaryInTx(db, sessionId, refType, refId, now);
    }
  });
  return id;
}

// ---------- 删：移除一条引用 ----------
export async function removeReference(
  sessionId: string,
  refType: RefType,
  refId: string,
): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  await db.withTransactionAsync(async () => {
    const wasPrimary = await db.getFirstAsync<{ is_primary: number }>(
      `SELECT is_primary FROM session_reference WHERE session_id = ? AND ref_type = ? AND ref_id = ?`,
      [sessionId, refType, refId],
    );
    await db.runAsync(
      `DELETE FROM session_reference WHERE session_id = ? AND ref_type = ? AND ref_id = ?`,
      [sessionId, refType, refId],
    );
    // 删掉的是主引用 → 另选一条最早的作为新主引用（没有则清空缓存）
    if (wasPrimary?.is_primary === 1) {
      const next = await db.getFirstAsync<{ ref_type: RefType; ref_id: string }>(
        `SELECT ref_type, ref_id FROM session_reference WHERE session_id = ? ORDER BY created_at LIMIT 1`,
        [sessionId],
      );
      if (next) {
        await setPrimaryInTx(db, sessionId, next.ref_type, next.ref_id, now);
      } else {
        await db.runAsync(
          `UPDATE sessions SET manuscript_id = NULL, chapter_id = NULL, updated_at = ? WHERE id = ?`,
          [now, sessionId],
        );
      }
    }
  });
}

// ---------- 改：设置主引用 ----------
export async function setPrimaryReference(
  sessionId: string,
  refType: RefType,
  refId: string,
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await setPrimaryInTx(db, sessionId, refType, refId, nowSec());
  });
}

/** 事务内：把某条置为主引用（清掉其它 primary），并同步 sessions 冗余缓存 */
async function setPrimaryInTx(
  db: Awaited<ReturnType<typeof getDb>>,
  sessionId: string,
  refType: RefType,
  refId: string,
  now: number,
): Promise<void> {
  if (refType === 'file') {
    throw new Error('素材文件不能设为主引用');
  }
  await db.runAsync(`UPDATE session_reference SET is_primary = 0 WHERE session_id = ?`, [
    sessionId,
  ]);
  await db.runAsync(
    `UPDATE session_reference SET is_primary = 1 WHERE session_id = ? AND ref_type = ? AND ref_id = ?`,
    [sessionId, refType, refId],
  );
  // 同步冗余缓存：主引用是章节则连带回填其所属作品
  if (refType === 'chapter') {
    const ch = await db.getFirstAsync<{ manuscript_id: string }>(
      `SELECT manuscript_id FROM chapters WHERE id = ?`,
      [refId],
    );
    await db.runAsync(
      `UPDATE sessions SET manuscript_id = ?, chapter_id = ?, updated_at = ? WHERE id = ?`,
      [ch?.manuscript_id ?? null, refId, now, sessionId],
    );
  } else {
    await db.runAsync(
      `UPDATE sessions SET manuscript_id = ?, chapter_id = NULL, updated_at = ? WHERE id = ?`,
      [refId, now, sessionId],
    );
  }
}

// ---------- 查·正向：对话引用了哪些书/章（工作区）----------
export async function listReferencesOfSession(sessionId: string): Promise<ReferencedItem[]> {
  const db = await getDb();
  // 用两段 UNION 分别 join manuscripts / chapters 取标题
  return db.getAllAsync<ReferencedItem>(
    `
    SELECT sr.ref_id AS ref_id, sr.ref_type AS ref_type, sr.is_primary AS is_primary,
           m.title AS title, NULL AS manuscript_id
      FROM session_reference sr
      JOIN manuscripts m ON m.id = sr.ref_id
     WHERE sr.session_id = ? AND sr.ref_type = 'manuscript'
    UNION ALL
    SELECT sr.ref_id AS ref_id, sr.ref_type AS ref_type, sr.is_primary AS is_primary,
           c.title AS title, c.manuscript_id AS manuscript_id
      FROM session_reference sr
      JOIN chapters c ON c.id = sr.ref_id
     WHERE sr.session_id = ? AND sr.ref_type = 'chapter'
    UNION ALL
    SELECT sr.ref_id AS ref_id, sr.ref_type AS ref_type, sr.is_primary AS is_primary,
           f.file_name AS title, f.book_id AS manuscript_id
      FROM session_reference sr
      JOIN attached_files f ON f.id = sr.ref_id
     WHERE sr.session_id = ? AND sr.ref_type = 'file'
    ORDER BY is_primary DESC
    `,
    [sessionId, sessionId, sessionId],
  );
}

// ---------- 查·反向：哪些对话引用了这个书/章（详情页反查）----------
export async function listSessionsReferencing(
  refType: RefType,
  refId: string,
): Promise<ReferencingSession[]> {
  const db = await getDb();
  return db.getAllAsync<ReferencingSession>(
    `
    SELECT s.id AS session_id, s.title AS title, s.preview AS preview,
           sr.is_primary AS is_primary, s.updated_at AS updated_at
      FROM session_reference sr
      JOIN sessions s ON s.id = sr.session_id
     WHERE sr.ref_type = ? AND sr.ref_id = ?
     ORDER BY s.updated_at DESC
    `,
    [refType, refId],
  );
}

// ---------- 查：会话主引用（诊断 target 默认值来源）----------
export async function getPrimaryReference(
  sessionId: string,
): Promise<{ ref_type: RefType; ref_id: string } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ ref_type: RefType; ref_id: string }>(
    `SELECT ref_type, ref_id FROM session_reference WHERE session_id = ? AND is_primary = 1 LIMIT 1`,
    [sessionId],
  );
  return row ?? null;
}


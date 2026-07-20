import { getDb, uuid, nowSec } from '../index';
import type { AttachedFile, FileRole } from '../../types/db';

/**
 * attached_files DAO —— 书籍附属文件 CRUD。
 *
 * 文件统一挂载在书籍（manuscripts）下，通过 file_role 区分用途：
 *   outline  - 大纲规划/结构文件
 *   material - 参考素材/设定/人物表
 *   general  - 通用文件/笔记/灵感
 *
 * 与 chapters 完全独立：chapters = 作品结构，attached_files = 附属资料。
 */

// ---------- 增：创建附属文件 ----------
export async function createAttachedFile(params: {
  bookId: string;
  fileName: string;
  fileRole?: FileRole;
  mimeType?: string;
  content: string;
  byteSize?: number;
}): Promise<AttachedFile> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  const fileRole = params.fileRole || 'general';
  const mimeType = params.mimeType || 'text/plain';
  const size = params.byteSize ?? params.content.length;

  await db.runAsync(
    `INSERT INTO attached_files (id, book_id, file_name, file_role, mime_type, content, byte_size, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [id, params.bookId, params.fileName, fileRole, mimeType, params.content, size, now, now],
  );

  return {
    id,
    book_id: params.bookId,
    file_name: params.fileName,
    file_role: fileRole,
    mime_type: mimeType,
    content: params.content,
    byte_size: size,
    sort_order: 0,
    created_at: now,
    updated_at: now,
  };
}

// ---------- 删：移除附属文件 ----------
// T-003: 硬删 file 必须同步清理 session_reference 里的孤儿行
// 否则 listReferencesOfSession 的 JOIN attached_files f ON f.id = sr.ref_id 会静默丢行
// UI 引用列表会莫名缺失（file 永远不能是主引用，无需同步 sessions.manuscript_id/chapter_id）
export async function deleteAttachedFile(fileId: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `DELETE FROM session_reference WHERE ref_type = 'file' AND ref_id = ?`,
      [fileId],
    );
    await db.runAsync(`DELETE FROM attached_files WHERE id = ?`, [fileId]);
  });
}

// ---------- 改：更新文件内容/名称/角色 ----------
export async function updateAttachedFile(
  fileId: string,
  partial: {
    fileName?: string;
    fileRole?: FileRole;
    content?: string;
  },
): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  const sets: string[] = [];
  const params: (string | number)[] = [];

  if (partial.fileName !== undefined) { sets.push('file_name = ?'); params.push(partial.fileName); }
  if (partial.fileRole !== undefined) { sets.push('file_role = ?'); params.push(partial.fileRole); }
  if (partial.content !== undefined) {
    sets.push('content = ?');
    sets.push('byte_size = ?');
    params.push(partial.content);
    params.push(partial.content.length);
  }

  if (sets.length === 0) return;

  sets.push('updated_at = ?');
  params.push(now);
  params.push(fileId);

  await db.runAsync(
    `UPDATE attached_files SET ${sets.join(', ')} WHERE id = ?`,
    params,
  );
}

// ---------- 查·列表：某本书的全部文件（按 sort_order, created_at）----------
export async function listAttachedFiles(bookId: string): Promise<AttachedFile[]> {
  const db = await getDb();
  return db.getAllAsync<AttachedFile>(
    `SELECT * FROM attached_files WHERE book_id = ? ORDER BY sort_order, created_at DESC`,
    [bookId],
  );
}

// ---------- 查·单条 ----------
export async function getAttachedFile(fileId: string): Promise<AttachedFile | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<AttachedFile>(
    `SELECT * FROM attached_files WHERE id = ?`,
    [fileId],
  );
  return row ?? null;
}

// ---------- 查·按角色过滤 ----------
export async function listAttachedFilesByRole(bookId: string, role: FileRole): Promise<AttachedFile[]> {
  const db = await getDb();
  return db.getAllAsync<AttachedFile>(
    `SELECT * FROM attached_files WHERE book_id = ? AND file_role = ? ORDER BY sort_order, created_at DESC`,
    [bookId, role],
  );
}

// ---------- 查·按 sort_order（用于 @W001/F002 路径解析）----------

/**
 * 按作品 ID + sort_order 查询素材文件。
 * 用于解析 @W001/F002 格式（F002 → sort_order = 1）。
 * @param bookId 作品 ID
 * @param order 从 0 开始的序号
 */
export async function getFileByOrder(bookId: string, order: number): Promise<AttachedFile | null> {
  const db = await getDb();
  return db.getFirstAsync<AttachedFile>(
    `SELECT * FROM attached_files WHERE book_id = ? AND sort_order = ? LIMIT 1`,
    [bookId, order],
  );
}

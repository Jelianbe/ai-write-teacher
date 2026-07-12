import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { runMigrations } from './migrations';

/**
 * DB 初始化入口。
 * 关键：
 *  - WAL 模式（并发读写、移动端性能）
 *  - foreign_keys = ON（PRD 的级联删除依赖它，SQLite 默认是 OFF！）
 *  - 增量迁移（user_version 驱动）
 * 单例：全局只 open 一次。
 */

const DB_NAME = 'yuesheng.db';
let _db: SQLiteDatabase | null = null;

export async function getDb(): Promise<SQLiteDatabase> {
  if (_db) return _db;

  const db = await openDatabaseAsync(DB_NAME);

  // PRAGMA 必须在建表/迁移之前设置。
  // 注意：journal_mode=WAL 需在事务外单独执行。
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  await runMigrations(db);

  _db = db;
  return db;
}

/** 测试/登出时重置（关闭连接，清空单例） */
export async function closeDb(): Promise<void> {
  if (_db) {
    await _db.closeAsync();
    _db = null;
  }
}

// ---------- JSON 字段兜底工具 ----------

/** parse 失败返回 fallback，绝不 throw（DB 里 JSON 字段可能脏） */
export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (raw == null || raw === '') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/** 生成 UUID v4（RN 无 crypto.randomUUID 时的兜底实现） */
export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** 当前 unix 秒 */
export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

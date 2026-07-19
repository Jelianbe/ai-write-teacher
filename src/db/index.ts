import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { runMigrations } from './migrations';
import { perf } from '../services/performance';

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
let _dbInitPromise: Promise<SQLiteDatabase> | null = null;

async function openAndConfigureDb(): Promise<SQLiteDatabase> {
  const db = await openDatabaseAsync(DB_NAME);
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await runMigrations(db);
  return db;
}

async function verifyDbConnection(db: SQLiteDatabase): Promise<boolean> {
  try {
    await db.getFirstAsync('SELECT 1 AS ok');
    return true;
  } catch {
    return false;
  }
}

export async function getDb(): Promise<SQLiteDatabase> {
  if (_db) {
    const isHealthy = await verifyDbConnection(_db);
    if (isHealthy) return _db;
    if (__DEV__) {
      console.warn('[db] 检测到连接失效，正在重建数据库连接...');
    }
    try {
      await _db.closeAsync();
    } catch {
      // ignore close errors
    }
    _db = null;
  }

  if (_dbInitPromise) return _dbInitPromise;

  _dbInitPromise = (async () => {
    try {
      const db = await openAndConfigureDb();
      _db = db;
      return db;
    } finally {
      _dbInitPromise = null;
    }
  })();

  return _dbInitPromise;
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

// ---------- DB 性能监控 ----------

function getQueryType(sql: string): string {
  const upper = sql.trim().toUpperCase();
  if (upper.startsWith('SELECT')) return 'select';
  if (upper.startsWith('INSERT')) return 'insert';
  if (upper.startsWith('UPDATE')) return 'update';
  if (upper.startsWith('DELETE')) return 'delete';
  if (upper.startsWith('PRAGMA')) return 'pragma';
  if (upper.startsWith('BEGIN')) return 'begin';
  if (upper.startsWith('COMMIT')) return 'commit';
  return 'other';
}

function getTableName(sql: string): string {
  const match = sql.trim().match(/^(SELECT|INSERT|UPDATE|DELETE)\s+(?:\*\s+FROM|INTO|FROM|)\s+(\w+)/i);
  return match ? match[2] : 'unknown';
}

export async function queryWithPerf<T>(
  fn: () => Promise<T>,
  sql: string,
): Promise<T> {
  const startTime = performance.now();
  const type = getQueryType(sql);
  const table = getTableName(sql);
  try {
    const result = await fn();
    const duration = performance.now() - startTime;
    perf.record(`db:${type}:${table}`, duration);
    if (__DEV__ && duration > 50) {
      console.warn(`[perf] DB 查询耗时超过 50ms: ${duration.toFixed(1)}ms - ${sql.slice(0, 80)}`);
    }
    return result;
  } catch (error) {
    const duration = performance.now() - startTime;
    perf.record(`db:${type}:${table}:error`, duration);
    throw error;
  }
}

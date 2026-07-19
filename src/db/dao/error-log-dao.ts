import { getDb } from '../index';
import { TIME_CONSTANTS, ERROR_LOG_DEFAULTS } from '@/config/shared-constants';

export type ErrorLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';
export type ErrorCategory = 'general' | 'api' | 'database' | 'render' | 'network' | 'skill' | 'validation';

export interface ErrorLogEntry {
  id: string;
  level: ErrorLevel;
  category: ErrorCategory;
  message: string;
  stack?: string | null;
  context?: Record<string, unknown> | null;
  device_info?: Record<string, unknown> | null;
  created_at: number;
}

export interface ErrorLogQuery {
  level?: ErrorLevel;
  category?: ErrorCategory;
  limit?: number;
  offset?: number;
  since?: number;
}

function generateId(): string {
  return `err_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function insertErrorLog(
  entry: Omit<ErrorLogEntry, 'id' | 'created_at'>
): Promise<string> {
  const id = generateId();
  const now = Math.floor(Date.now() / 1000);

  const db = await getDb();
  await db.runAsync(
    `INSERT INTO error_logs (id, level, category, message, stack, context, device_info, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    entry.level,
    entry.category,
    entry.message,
    entry.stack ?? null,
    entry.context ? JSON.stringify(entry.context) : null,
    entry.device_info ? JSON.stringify(entry.device_info) : null,
    now
  );

  return id;
}

export async function queryErrorLogs(
  query: ErrorLogQuery = {}
): Promise<ErrorLogEntry[]> {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (query.level) {
    conditions.push('level = ?');
    params.push(query.level);
  }
  if (query.category) {
    conditions.push('category = ?');
    params.push(query.category);
  }
  if (query.since) {
    conditions.push('created_at >= ?');
    params.push(query.since);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = query.limit ?? 100;
  const offset = query.offset ?? 0;

  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    level: ErrorLevel;
    category: ErrorCategory;
    message: string;
    stack: string | null;
    context: string | null;
    device_info: string | null;
    created_at: number;
  }>(
    `SELECT * FROM error_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset
  );

  return rows.map(row => ({
    ...row,
    stack: row.stack,
    context: row.context ? JSON.parse(row.context) : null,
    device_info: row.device_info ? JSON.parse(row.device_info) : null,
  }));
}

export async function getErrorLogStats(
  since?: number
): Promise<{ level: ErrorLevel; count: number }[]> {
  const where = since ? 'WHERE created_at >= ?' : '';
  const params = since ? [since] : [];

  const db = await getDb();
  return await db.getAllAsync<{ level: ErrorLevel; count: number }>(
    `SELECT level, COUNT(*) as count FROM error_logs ${where} GROUP BY level ORDER BY count DESC`,
    ...params
  );
}

export async function deleteOldErrorLogs(
  olderThanDays: number = ERROR_LOG_DEFAULTS.DEFAULT_OLD_DAYS
): Promise<number> {
  const cutoff = Math.floor(Date.now() / 1000) - olderThanDays * TIME_CONSTANTS.SECONDS_PER_DAY;
  const db = await getDb();
  const result = await db.runAsync(
    'DELETE FROM error_logs WHERE created_at < ?',
    cutoff
  );
  return result.changes ?? 0;
}

export async function clearAllErrorLogs(): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync('DELETE FROM error_logs');
  return result.changes ?? 0;
}

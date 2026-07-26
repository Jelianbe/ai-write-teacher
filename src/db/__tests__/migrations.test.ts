/**
 * migrations v11 / v12 测试
 *
 * 覆盖：
 * - v11 (P2-v3 B1)：SCHEMA_V1 修复 + teaching_focus 列
 * - v12 (DB-FIX-001)：teaching_state.beginner_level 列
 * - migration 在空数据库上执行（SCHEMA_V1 + v2-v11 + v12）
 * - migration 后表结构正确（新增列 + CHECK 约束扩展）
 * - migration 数据完整性（teaching_state 数据不丢失）
 * - migration 幂等性（连续执行两次不报错）
 */

import type { SQLiteDatabase } from 'expo-sqlite';

// ---------- 内存 SQLite mock（支持 migration 测试需要的 SQL 子集）----------

class MigrationTestDb {
  private tables = new Map<
    string,
    {
      columns: Array<{ name: string; type: string }>;
      sql: string;
      rows: Array<Record<string, unknown>>;
    }
  >();
  userVersion = 0;

  async execAsync(sql: string): Promise<void> {
    // 去除单行注释
    const cleaned = sql.replace(/--[^\n]*/g, '').trim();
    if (!cleaned) return;
    const stmts = cleaned.split(';').map((s) => s.trim()).filter(Boolean);
    for (const stmt of stmts) {
      this.executeDdl(stmt);
    }
  }

  async getAllAsync<T>(sql: string): Promise<T[]> {
    // PRAGMA table_info(name)
    const m = sql.match(/^PRAGMA\s+table_info\(\s*(\w+)\s*\)$/i);
    if (m) {
      const table = this.tables.get(m[1]);
      if (table) {
        return table.columns.map((c) => ({
          name: c.name,
          type: c.type,
        })) as unknown as T[];
      }
      return [] as unknown as T[];
    }
    return [] as unknown as T[];
  }

  async getFirstAsync<T>(sql: string): Promise<T | null> {
    // SELECT sql FROM sqlite_master WHERE type='table' AND name='name'
    let m = sql.match(
      /^SELECT\s+sql\s+FROM\s+sqlite_master\s+WHERE\s+type='table'\s+AND\s+name='(\w+)'/i,
    );
    if (m) {
      const table = this.tables.get(m[1]);
      if (table) {
        return { sql: table.sql } as unknown as T;
      }
      return null;
    }
    // PRAGMA user_version
    m = sql.match(/^PRAGMA\s+user_version$/i);
    if (m) {
      return { user_version: this.userVersion } as unknown as T;
    }
    return null;
  }

  async runAsync(): Promise<{ lastInsertRowId: number; changes: number }> {
    return { lastInsertRowId: 1, changes: 1 };
  }

  async withTransactionAsync<T>(fn: () => Promise<T>): Promise<T> {
    return await fn();
  }

  // ---------- 内部 DDL 执行器 ----------

  private executeDdl(stmt: string): void {
    let m: RegExpMatchArray | null;

    // CREATE TABLE [IF NOT EXISTS] name (columns)
    m = stmt.match(/^CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(\w+)\s*\(([\s\S]*)\)$/i);
    if (m) {
      const [, tableName, colsSql] = m;
      if (!this.tables.has(tableName)) {
        const columns = this.parseColumns(colsSql);
        this.tables.set(tableName, { columns, sql: stmt, rows: [] });
      }
      return;
    }

    // ALTER TABLE name ADD COLUMN col_def
    m = stmt.match(
      /^ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(\w+)\s+(TEXT|INTEGER|REAL|BLOB|NUMERIC)/i,
    );
    if (m) {
      const [, tableName, colName, colType] = m;
      const table = this.tables.get(tableName);
      if (table && !table.columns.find((c) => c.name === colName)) {
        table.columns.push({ name: colName, type: colType });
        table.sql += ' ' + stmt;
      }
      return;
    }

    // ALTER TABLE name RENAME TO new_name
    m = stmt.match(/^ALTER\s+TABLE\s+(\w+)\s+RENAME\s+TO\s+(\w+)$/i);
    if (m) {
      const [, oldName, newName] = m;
      const table = this.tables.get(oldName);
      if (table) {
        this.tables.delete(oldName);
        this.tables.set(newName, table);
      }
      return;
    }

    // DROP TABLE name
    m = stmt.match(/^DROP\s+TABLE\s+(\w+)$/i);
    if (m) {
      this.tables.delete(m[1]);
      return;
    }

    // CREATE INDEX [IF NOT EXISTS] / CREATE UNIQUE INDEX — 忽略
    if (/^CREATE\s+(?:UNIQUE\s+)?INDEX/i.test(stmt)) return;

    // INSERT INTO dest (cols) SELECT cols FROM src
    m = stmt.match(
      /^INSERT\s+INTO\s+(\w+)\s*\(([^)]+)\)\s*SELECT\s+([\s\S]+?)\s+FROM\s+(\w+)\s*$/i,
    );
    if (m) {
      const [, destName, destCols, srcCols, srcName] = m;
      const src = this.tables.get(srcName);
      const dest = this.tables.get(destName);
      if (src && dest) {
        const srcColNames = srcCols.split(',').map((s) => s.trim());
        const destColNames = destCols.split(',').map((s) => s.trim());
        for (const row of src.rows) {
          const newRow: Record<string, unknown> = {};
          for (let i = 0; i < destColNames.length; i++) {
            newRow[destColNames[i]] = row[srcColNames[i]] ?? null;
          }
          dest.rows.push(newRow);
        }
      }
      return;
    }

    // PRAGMA user_version = N
    m = stmt.match(/^PRAGMA\s+user_version\s*=\s*(\d+)$/i);
    if (m) {
      this.userVersion = parseInt(m[1], 10);
      return;
    }

    // 忽略其他语句（INSERT VALUES、UPDATE、DELETE 等）
  }

  private parseColumns(colsSql: string): Array<{ name: string; type: string }> {
    const columns: Array<{ name: string; type: string }> = [];
    const parts = this.splitColumns(colsSql);
    for (const part of parts) {
      const m = part.match(/^\s*(\w+)\s+(TEXT|INTEGER|REAL|BLOB|NUMERIC)/i);
      if (m) {
        columns.push({ name: m[1], type: m[2] });
      }
    }
    return columns;
  }

  private splitColumns(colsSql: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let current = '';
    for (const ch of colsSql) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (ch === ',' && depth === 0) {
        parts.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current);
    return parts;
  }

  // ---------- 测试辅助方法 ----------

  /** 模拟 v10 执行后的数据库状态（用于测试 v11 升级） */
  presetV10State(): void {
    // teaching_state：旧 CHECK 约束（3 个 phase），有 1 行数据
    this.tables.set('teaching_state', {
      columns: [
        { name: 'id', type: 'TEXT' },
        { name: 'session_id', type: 'TEXT' },
        { name: 'current_phase', type: 'TEXT' },
        { name: 'current_subphase', type: 'TEXT' },
        { name: 'attitude_level', type: 'TEXT' },
        { name: 'updated_at', type: 'INTEGER' },
      ],
      sql: "CREATE TABLE teaching_state (current_phase CHECK(current_phase IN ('P0_ENGAGE','P1_WORLD','P2_PRACTICE_LOOP')))",
      rows: [
        {
          id: 'ts-1',
          session_id: 's1',
          current_phase: 'P0_ENGAGE',
          current_subphase: null,
          attitude_level: null,
          updated_at: 1700000000,
        },
      ],
    });

    // active_problem：v10 已添加 confirmation_status + confirmed_at
    this.tables.set('active_problem', {
      columns: [
        { name: 'id', type: 'TEXT' },
        { name: 'session_id', type: 'TEXT' },
        { name: 'syndrome_id', type: 'TEXT' },
        { name: 'syndrome_name', type: 'TEXT' },
        { name: 'severity', type: 'TEXT' },
        { name: 'status', type: 'TEXT' },
        { name: 'confirmation_status', type: 'TEXT' },
        { name: 'confirmed_at', type: 'INTEGER' },
        { name: 'created_at', type: 'INTEGER' },
        { name: 'resolved_at', type: 'INTEGER' },
      ],
      sql: 'CREATE TABLE active_problem (...)',
      rows: [],
    });

    // diagnosis_results：v10 状态（无 current_teaching_focus_id / focus_reason）
    this.tables.set('diagnosis_results', {
      columns: [
        { name: 'id', type: 'TEXT' },
        { name: 'session_id', type: 'TEXT' },
        { name: 'message_id', type: 'TEXT' },
        { name: 'syndromes', type: 'TEXT' },
        { name: 'suggested_actions', type: 'TEXT' },
        { name: 'root_cause_analysis', type: 'TEXT' },
        { name: 'next_focus', type: 'TEXT' },
        { name: 'confidence', type: 'REAL' },
        { name: 'teaching_progress', type: 'TEXT' },
        { name: 'target_ref_type', type: 'TEXT' },
        { name: 'target_ref_id', type: 'TEXT' },
        { name: 'timestamp', type: 'INTEGER' },
        { name: 'created_at', type: 'INTEGER' },
      ],
      sql: 'CREATE TABLE diagnosis_results (...)',
      rows: [],
    });

    this.userVersion = 10;
  }

  /** 模拟 v11 执行后的数据库状态（用于测试 v12 升级） */
  presetV11State(): void {
    // teaching_state：v11 已扩展 CHECK 为 5 个 phase，但尚未添加 beginner_level 列
    this.tables.set('teaching_state', {
      columns: [
        { name: 'id', type: 'TEXT' },
        { name: 'session_id', type: 'TEXT' },
        { name: 'current_phase', type: 'TEXT' },
        { name: 'current_subphase', type: 'TEXT' },
        { name: 'attitude_level', type: 'TEXT' },
        { name: 'updated_at', type: 'INTEGER' },
      ],
      sql: "CREATE TABLE teaching_state (current_phase CHECK(current_phase IN ('P0_ENGAGE','P1_WORLD','P2_PRACTICE_LOOP','P3_TRAINING','P4_REVIEW')))",
      rows: [
        {
          id: 'ts-1',
          session_id: 's1',
          current_phase: 'P0_ENGAGE',
          current_subphase: null,
          attitude_level: null,
          updated_at: 1700000000,
        },
      ],
    });

    this.userVersion = 11;
  }

  getTableColumns(tableName: string): string[] {
    const table = this.tables.get(tableName);
    return table ? table.columns.map((c) => c.name) : [];
  }

  getTableSql(tableName: string): string {
    const table = this.tables.get(tableName);
    return table?.sql ?? '';
  }

  getTableRowCount(tableName: string): number {
    const table = this.tables.get(tableName);
    return table?.rows.length ?? 0;
  }

  getFirstTableRow(tableName: string): Record<string, unknown> | null {
    const table = this.tables.get(tableName);
    return table?.rows[0] ?? null;
  }
}

// ---------- 测试 ----------

import { MIGRATIONS, runMigrations, TARGET_VERSION } from '../migrations';
import { SCHEMA_V1 } from '../schema';

describe('migrations v11 / v12', () => {
  let db: MigrationTestDb;

  beforeEach(() => {
    db = new MigrationTestDb();
  });

  // 辅助：执行从 v1 到 TARGET_VERSION 的所有 migration
  async function runAllMigrations(testDb: MigrationTestDb): Promise<void> {
    await runMigrations(testDb as unknown as SQLiteDatabase);
  }

  describe('B1.4 验收：v11 migration 基础功能', () => {
    test('TARGET_VERSION 至少为 v12', () => {
      expect(TARGET_VERSION).toBe(12);
    });

    test('v11 migration 存在于 MIGRATIONS 数组', () => {
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      expect(v11).toBeDefined();
      expect(v11?.name).toBe('add_teaching_focus_and_fix_schema_v1');
    });

    test('新装数据库执行全部 migration 后，diagnosis_results 有 current_teaching_focus_id 列', async () => {
      await runAllMigrations(db);
      const cols = db.getTableColumns('diagnosis_results');
      expect(cols).toContain('current_teaching_focus_id');
    });

    test('新装数据库执行全部 migration 后，diagnosis_results 有 focus_reason 列', async () => {
      await runAllMigrations(db);
      const cols = db.getTableColumns('diagnosis_results');
      expect(cols).toContain('focus_reason');
    });

    test('新装数据库执行全部 migration 后，active_problem 有 confirmation_status 列', async () => {
      await runAllMigrations(db);
      const cols = db.getTableColumns('active_problem');
      expect(cols).toContain('confirmation_status');
    });

    test('新装数据库执行全部 migration 后，active_problem 有 confirmed_at 列', async () => {
      await runAllMigrations(db);
      const cols = db.getTableColumns('active_problem');
      expect(cols).toContain('confirmed_at');
    });

    test('新装数据库 teaching_state.current_phase CHECK 约束包含 P3_TRAINING', async () => {
      await runAllMigrations(db);
      const sql = db.getTableSql('teaching_state');
      expect(sql).toContain('P3_TRAINING');
    });

    test('新装数据库 teaching_state.current_phase CHECK 约束包含 P4_REVIEW', async () => {
      await runAllMigrations(db);
      const sql = db.getTableSql('teaching_state');
      expect(sql).toContain('P4_REVIEW');
    });
  });

  describe('B1.4 验收：v11 migration 数据完整性', () => {
    test('已有 v10 数据库执行 v11 后，teaching_state 数据完整（行数相同）', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      expect(v11).toBeDefined();
      await v11!.up(db as unknown as SQLiteDatabase);

      expect(db.getTableRowCount('teaching_state')).toBe(1);
      const row = db.getFirstTableRow('teaching_state');
      expect(row).not.toBeNull();
      expect(row?.id).toBe('ts-1');
      expect(row?.session_id).toBe('s1');
      expect(row?.current_phase).toBe('P0_ENGAGE');
    });

    test('已有 v10 数据库执行 v11 后，teaching_state CHECK 约束扩展为 5 个 phase', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      await v11!.up(db as unknown as SQLiteDatabase);

      const sql = db.getTableSql('teaching_state');
      expect(sql).toContain('P3_TRAINING');
      expect(sql).toContain('P4_REVIEW');
    });

    test('已有 v10 数据库执行 v11 后，teaching_state 数据字段值一致', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      await v11!.up(db as unknown as SQLiteDatabase);

      const row = db.getFirstTableRow('teaching_state');
      expect(row).not.toBeNull();
      expect(row?.current_subphase).toBeNull();
      expect(row?.attitude_level).toBeNull();
      expect(row?.updated_at).toBe(1700000000);
    });
  });

  describe('B1.4 验收：v11 migration 幂等性', () => {
    test('v11 migration 幂等：连续执行两次不报错', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      // 第一次执行
      await v11!.up(db as unknown as SQLiteDatabase);
      // 第二次执行（幂等）
      await expect(
        v11!.up(db as unknown as SQLiteDatabase),
      ).resolves.not.toThrow();
      // 数据仍然完整
      expect(db.getTableRowCount('teaching_state')).toBe(1);
    });

    test('v11 migration 幂等：diagnosis_results 列不重复添加', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      await v11!.up(db as unknown as SQLiteDatabase);
      const colsAfterFirst = db
        .getTableColumns('diagnosis_results')
        .filter((c) => c === 'current_teaching_focus_id');
      expect(colsAfterFirst).toHaveLength(1);

      // 第二次执行
      await v11!.up(db as unknown as SQLiteDatabase);
      const colsAfterSecond = db
        .getTableColumns('diagnosis_results')
        .filter((c) => c === 'current_teaching_focus_id');
      expect(colsAfterSecond).toHaveLength(1);
    });

    test('v11 migration 幂等：active_problem 列不重复添加', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      await v11!.up(db as unknown as SQLiteDatabase);
      const colsAfterFirst = db
        .getTableColumns('active_problem')
        .filter((c) => c === 'confirmation_status');
      expect(colsAfterFirst).toHaveLength(1);

      await v11!.up(db as unknown as SQLiteDatabase);
      const colsAfterSecond = db
        .getTableColumns('active_problem')
        .filter((c) => c === 'confirmation_status');
      expect(colsAfterSecond).toHaveLength(1);
    });

    test('v11 migration 幂等：teaching_state 表不重复重建（CHECK 已扩展时不重建）', async () => {
      db.presetV10State();
      const v11 = MIGRATIONS.find((m) => m.version === 11);
      // 第一次执行：重建表
      await v11!.up(db as unknown as SQLiteDatabase);
      const sqlAfterFirst = db.getTableSql('teaching_state');
      expect(sqlAfterFirst).toContain('P3_TRAINING');

      // 第二次执行：CHECK 已包含 P3_TRAINING，不应重建
      await v11!.up(db as unknown as SQLiteDatabase);
      const sqlAfterSecond = db.getTableSql('teaching_state');
      expect(sqlAfterSecond).toBe(sqlAfterFirst);
      // 数据仍然完整
      expect(db.getTableRowCount('teaching_state')).toBe(1);
    });
  });

  describe('B1.4 验收：SCHEMA_V1 一致性', () => {
    test('SCHEMA_V1 teaching_state CHECK 约束包含 5 个 phase', () => {
      expect(SCHEMA_V1).toContain('P0_ENGAGE');
      expect(SCHEMA_V1).toContain('P1_WORLD');
      expect(SCHEMA_V1).toContain('P2_PRACTICE_LOOP');
      expect(SCHEMA_V1).toContain('P3_TRAINING');
      expect(SCHEMA_V1).toContain('P4_REVIEW');
    });

    test('SCHEMA_V1 active_problem 包含 confirmation_status 列定义', () => {
      expect(SCHEMA_V1).toContain('confirmation_status');
      expect(SCHEMA_V1).toContain('suspected');
      expect(SCHEMA_V1).toContain('confirmed');
      expect(SCHEMA_V1).toContain('rejected');
      expect(SCHEMA_V1).toContain('ignored');
    });

    test('SCHEMA_V1 active_problem 包含 confirmed_at 列定义', () => {
      expect(SCHEMA_V1).toContain('confirmed_at');
    });

    test('SCHEMA_V1 active_problem confirmation_status CHECK 包含 4 种状态', () => {
      // 提取 confirmation_status 的 CHECK 约束
      const checkMatch = SCHEMA_V1.match(
        /confirmation_status[^]*?CHECK\(([^)]+)\)/,
      );
      expect(checkMatch).not.toBeNull();
      const checkClause = checkMatch![1];
      expect(checkClause).toContain('suspected');
      expect(checkClause).toContain('confirmed');
      expect(checkClause).toContain('rejected');
      expect(checkClause).toContain('ignored');
    });
  });

  describe('B1.4 验收：版本连续性', () => {
    test('MIGRATIONS 版本号连续（1 到 12，无跳号）', () => {
      const versions = MIGRATIONS.map((m) => m.version);
      expect(versions).toHaveLength(12);
      for (let i = 0; i < 12; i++) {
        expect(versions[i]).toBe(i + 1);
      }
    });
  });

  describe('DB-FIX-001 验收：v12 migration 基础功能', () => {
    test('v12 migration 存在于 MIGRATIONS 数组', () => {
      const v12 = MIGRATIONS.find((m) => m.version === 12);
      expect(v12).toBeDefined();
      expect(v12?.name).toBe('add_beginner_level_to_teaching_state');
    });

    test('新装数据库执行全部 migration 后，teaching_state 有 beginner_level 列', async () => {
      await runAllMigrations(db);
      const cols = db.getTableColumns('teaching_state');
      expect(cols).toContain('beginner_level');
    });

    test('已有 v11 数据库执行 v12 后，teaching_state 有 beginner_level 列', async () => {
      db.presetV11State();
      const v12 = MIGRATIONS.find((m) => m.version === 12);
      expect(v12).toBeDefined();
      await v12!.up(db as unknown as SQLiteDatabase);

      const cols = db.getTableColumns('teaching_state');
      expect(cols).toContain('beginner_level');
    });

    test('已有 v11 数据库执行 v12 后，teaching_state 原有数据完整', async () => {
      db.presetV11State();
      const v12 = MIGRATIONS.find((m) => m.version === 12);
      await v12!.up(db as unknown as SQLiteDatabase);

      expect(db.getTableRowCount('teaching_state')).toBe(1);
      const row = db.getFirstTableRow('teaching_state');
      expect(row).not.toBeNull();
      expect(row?.id).toBe('ts-1');
      expect(row?.session_id).toBe('s1');
      expect(row?.current_phase).toBe('P0_ENGAGE');
    });
  });

  describe('DB-FIX-001 验收：v12 migration 幂等性', () => {
    test('v12 migration 幂等：连续执行两次不报错', async () => {
      db.presetV11State();
      const v12 = MIGRATIONS.find((m) => m.version === 12);
      // 第一次执行
      await v12!.up(db as unknown as SQLiteDatabase);
      // 第二次执行（幂等）
      await expect(
        v12!.up(db as unknown as SQLiteDatabase),
      ).resolves.not.toThrow();
      // 数据仍然完整
      expect(db.getTableRowCount('teaching_state')).toBe(1);
    });

    test('v12 migration 幂等：beginner_level 列不重复添加', async () => {
      db.presetV11State();
      const v12 = MIGRATIONS.find((m) => m.version === 12);
      await v12!.up(db as unknown as SQLiteDatabase);
      const colsAfterFirst = db
        .getTableColumns('teaching_state')
        .filter((c) => c === 'beginner_level');
      expect(colsAfterFirst).toHaveLength(1);

      // 第二次执行
      await v12!.up(db as unknown as SQLiteDatabase);
      const colsAfterSecond = db
        .getTableColumns('teaching_state')
        .filter((c) => c === 'beginner_level');
      expect(colsAfterSecond).toHaveLength(1);
    });
  });

  describe('DB-FIX-001 验收：SCHEMA_V1 一致性（beginner_level）', () => {
    test('SCHEMA_V1 teaching_state 包含 beginner_level 列定义', () => {
      expect(SCHEMA_V1).toContain('beginner_level');
    });

    test('SCHEMA_V1 beginner_level CHECK 约束包含 5 种 N 阶段', () => {
      // 提取 beginner_level 的 CHECK 约束
      const checkMatch = SCHEMA_V1.match(
        /beginner_level[^]*?CHECK\(([^)]+)\)/,
      );
      expect(checkMatch).not.toBeNull();
      const checkClause = checkMatch![1];
      expect(checkClause).toContain('N0_ENGAGE');
      expect(checkClause).toContain('N1_ELEMENTS');
      expect(checkClause).toContain('N2_SCENE');
      expect(checkClause).toContain('N3_DIAGNOSE');
      expect(checkClause).toContain('N4_INDEPENDENT');
    });

    test('v12 migration ALTER 语句包含与 SCHEMA_V1 一致的 CHECK 约束', async () => {
      // 通过执行 v12 migration 间接验证 SQL 文本（mock 不执行 CHECK，
      // 但 ALTER 语句的 sql 字段会被记录到 table.sql 上）
      db.presetV11State();
      const v12 = MIGRATIONS.find((m) => m.version === 12);
      await v12!.up(db as unknown as SQLiteDatabase);
      const sql = db.getTableSql('teaching_state');
      expect(sql).toContain('beginner_level');
      expect(sql).toContain('N0_ENGAGE');
      expect(sql).toContain('N4_INDEPENDENT');
    });
  });
});

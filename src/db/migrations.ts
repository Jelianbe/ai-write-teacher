import type { SQLiteDatabase } from 'expo-sqlite';
import { SCHEMA_V1 } from './schema';

/**
 * 增量迁移机制（基于 PRAGMA user_version）
 * - 每条迁移是 { version, up }，version 从 1 递增，不允许跳号/重排。
 * - runMigrations 读取当前 user_version，只执行 > 当前版本的迁移，
 *   每条迁移在独立事务内执行，执行成功后把 user_version 提到该版本。
 * - 新增表/改字段一律追加新迁移，禁止改动已发布的历史迁移。
 */

export interface Migration {
  version: number;
  name: string;
  up: (db: SQLiteDatabase) => Promise<void>;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'init_schema_v1_8tables',
    up: async (db) => {
      await db.execAsync(SCHEMA_V1);
    },
  },
  {
    version: 2,
    name: 'add_last_diagnosed_at_to_chapters',
    up: async (db) => {
      await db.execAsync(`ALTER TABLE chapters ADD COLUMN last_diagnosed_at INTEGER DEFAULT NULL`);
    },
  },
  {
    version: 3,
    name: 'add_message_type_to_messages',
    up: async (db) => {
      await db.execAsync(`ALTER TABLE messages ADD COLUMN message_type TEXT DEFAULT 'chat'`);
      await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_messages_type ON messages(message_type)`);
    },
  },
  {
    version: 4,
    name: 'add_onboarding_data_to_student_model',
    up: async (db) => {
      await db.execAsync(`ALTER TABLE student_model ADD COLUMN onboarding_data TEXT DEFAULT NULL`);
    },
  },
  {
    version: 5,
    name: 'add_attached_files_table',
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS attached_files (
          id            TEXT PRIMARY KEY,
          book_id       TEXT NOT NULL REFERENCES manuscripts(id) ON DELETE CASCADE,
          file_name     TEXT NOT NULL DEFAULT '',
          file_role     TEXT NOT NULL DEFAULT 'general'
                        CHECK(file_role IN ('outline','material','general')),
          mime_type     TEXT NOT NULL DEFAULT 'text/plain',
          content       TEXT NOT NULL DEFAULT '',
          byte_size     INTEGER NOT NULL DEFAULT 0,
          sort_order    INTEGER NOT NULL DEFAULT 0,
          created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
          updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
        );
        CREATE INDEX IF NOT EXISTS idx_attached_files_book ON attached_files(book_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_attached_files_role ON attached_files(book_id, file_role);
      `);
    },
  },
  {
    version: 6,
    name: 'add_language_to_manuscripts',
    up: async (db) => {
      // SCHEMA_V1 已包含 language 列；幂等处理：仅在列不存在时添加
      const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(manuscripts)`);
      const hasLanguage = rows.some((r) => r.name === 'language');
      if (!hasLanguage) {
        await db.execAsync(`ALTER TABLE manuscripts ADD COLUMN language TEXT DEFAULT '中文'`);
      }
    },
  },
  {
    version: 7,
    name: 'add_previous_content_to_chapters',
    up: async (db) => {
      const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(chapters)`);
      const hasPreviousContent = rows.some((r) => r.name === 'previous_content');
      if (!hasPreviousContent) {
        await db.execAsync(`ALTER TABLE chapters ADD COLUMN previous_content TEXT DEFAULT NULL`);
      }
    },
  },
  {
    version: 8,
    name: 'add_teacher_suggestion_table',
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS teacher_suggestion (
          id                   TEXT PRIMARY KEY,
          session_id           TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
          message_id           TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
          source               TEXT NOT NULL CHECK(source IN ('editor','diagnosis')),
          teaching_decision    TEXT NOT NULL CHECK(teaching_decision IN ('guide','train')),
          target_syndrome_id   TEXT DEFAULT NULL,
          target_dimension     TEXT DEFAULT NULL,
          task_type            TEXT NOT NULL CHECK(task_type IN ('rewrite','analyze','compare','generate')),
          task_description     TEXT NOT NULL,
          difficulty           TEXT NOT NULL CHECK(difficulty IN ('easy','medium','hard')),
          evaluation_criteria  TEXT NOT NULL DEFAULT '[]',
          status               TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','resolved')),
          created_at           INTEGER NOT NULL DEFAULT (unixepoch()),
          resolved_at          INTEGER DEFAULT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_teacher_suggestion_session ON teacher_suggestion(session_id, status);
      `);
    },
  },
  {
    version: 9,
    name: 'add_editor_observation_table',
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS editor_observation (
          id                 TEXT PRIMARY KEY,
          session_id         TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
          message_id         TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
          possible_intent    TEXT NOT NULL,
          intent_confidence  TEXT NOT NULL CHECK(intent_confidence IN ('low','moderate','high')),
          observations       TEXT NOT NULL,
          overall_impression TEXT NOT NULL,
          strengths          TEXT NOT NULL DEFAULT '[]',
          teacher_triggered  INTEGER NOT NULL DEFAULT 0 CHECK(teacher_triggered IN (0,1)),
          pronounced_count   INTEGER NOT NULL DEFAULT 0,
          against_count      INTEGER NOT NULL DEFAULT 0,
          target_ref_type    TEXT DEFAULT NULL CHECK(target_ref_type IS NULL OR target_ref_type IN ('manuscript','chapter')),
          target_ref_id      TEXT DEFAULT NULL,
          timestamp          INTEGER NOT NULL DEFAULT (unixepoch()),
          created_at         INTEGER NOT NULL DEFAULT (unixepoch()),
          UNIQUE(session_id, message_id)
        );
        CREATE INDEX IF NOT EXISTS idx_editor_observation_session ON editor_observation(session_id, timestamp);
        CREATE INDEX IF NOT EXISTS idx_editor_observation_target  ON editor_observation(target_ref_type, target_ref_id);
      `);
    },
  },
  {
    version: 10,
    name: 'add_confirmation_status_to_active_problem',
    up: async (db) => {
      const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(active_problem)`);
      const colNames = new Set(rows.map((r) => r.name));
      if (!colNames.has('confirmation_status')) {
        await db.execAsync(
          `ALTER TABLE active_problem ADD COLUMN confirmation_status TEXT DEFAULT 'suspected'
           CHECK(confirmation_status IN ('suspected','confirmed','rejected','ignored'))`,
        );
      }
      if (!colNames.has('confirmed_at')) {
        await db.execAsync(
          `ALTER TABLE active_problem ADD COLUMN confirmed_at INTEGER DEFAULT NULL`,
        );
      }
    },
  },
  {
    version: 11,
    name: 'add_teaching_focus_and_fix_schema_v1',
    up: async (db) => {
      // ---------- 1. 新增 diagnosis_results 列（current_teaching_focus_id + focus_reason）----------
      const diagnosisCols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(diagnosis_results)`);
      const diagnosisColNames = new Set(diagnosisCols.map((r) => r.name));
      if (!diagnosisColNames.has('current_teaching_focus_id')) {
        await db.execAsync(`ALTER TABLE diagnosis_results ADD COLUMN current_teaching_focus_id TEXT`);
      }
      if (!diagnosisColNames.has('focus_reason')) {
        await db.execAsync(`ALTER TABLE diagnosis_results ADD COLUMN focus_reason TEXT`);
      }

      // ---------- 2. 修复 SCHEMA_V1 active_problem 表（幂等：v10 应已加，此处保证）----------
      const activeProblemCols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(active_problem)`);
      const activeProblemColNames = new Set(activeProblemCols.map((r) => r.name));
      if (!activeProblemColNames.has('confirmation_status')) {
        await db.execAsync(
          `ALTER TABLE active_problem ADD COLUMN confirmation_status TEXT DEFAULT 'suspected'
           CHECK(confirmation_status IN ('suspected','confirmed','rejected','ignored'))`,
        );
      }
      if (!activeProblemColNames.has('confirmed_at')) {
        await db.execAsync(`ALTER TABLE active_problem ADD COLUMN confirmed_at INTEGER DEFAULT NULL`);
      }

      // ---------- 3. 修复 SCHEMA_V1 teaching_state.current_phase CHECK 约束 ----------
      // SQLite 无法直接修改 CHECK 约束，需要重建表。
      // 注意：保持 SCHEMA_V1 的表结构（id 主键 + session_id UNIQUE + attitude_level DEFAULT NULL），
      // 只扩展 CHECK 约束为 5 个 phase。若按 handover 文档原始 SQL（session_id 主键、attitude_level
      // NOT NULL DEFAULT 'doubao'）会丢失 id 列并破坏现有 teaching-state-dao.ts，故此处采用 SCHEMA_V1 结构。
      const teachingStateSql = await db.getFirstAsync<{ sql: string }>(
        `SELECT sql FROM sqlite_master WHERE type='table' AND name='teaching_state'`,
      );
      if (teachingStateSql?.sql && !teachingStateSql.sql.includes('P3_TRAINING')) {
        await db.execAsync(`
          CREATE TABLE teaching_state_new (
            id               TEXT PRIMARY KEY,
            session_id       TEXT NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
            current_phase    TEXT NOT NULL DEFAULT 'P0_ENGAGE'
                             CHECK(current_phase IN ('P0_ENGAGE','P1_WORLD','P2_PRACTICE_LOOP','P3_TRAINING','P4_REVIEW')),
            current_subphase TEXT DEFAULT NULL,
            attitude_level   TEXT DEFAULT NULL,
            updated_at       INTEGER NOT NULL DEFAULT (unixepoch())
          );
          INSERT INTO teaching_state_new (id, session_id, current_phase, current_subphase, attitude_level, updated_at)
          SELECT id, session_id, current_phase, current_subphase, attitude_level, updated_at FROM teaching_state;
          DROP TABLE teaching_state;
          ALTER TABLE teaching_state_new RENAME TO teaching_state;
          CREATE INDEX IF NOT EXISTS idx_teaching_state_session ON teaching_state(session_id);
        `);
      }
    },
  },
  {
    version: 12,
    name: 'add_beginner_level_to_teaching_state',
    up: async (db) => {
      // 幂等：仅当 beginner_level 列不存在时添加
      const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(teaching_state)`);
      const colNames = new Set(cols.map((r) => r.name));
      if (!colNames.has('beginner_level')) {
        await db.execAsync(
          `ALTER TABLE teaching_state ADD COLUMN beginner_level TEXT DEFAULT NULL
           CHECK(beginner_level IN ('N0_ENGAGE','N1_ELEMENTS','N2_SCENE','N3_DIAGNOSE','N4_INDEPENDENT'))`,
        );
      }
    },
  },
  {
    version: 13,
    name: 'add_character_cards_tables',
    up: async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS character_cards (
          id            TEXT PRIMARY KEY,
          book_id       TEXT NOT NULL REFERENCES manuscripts(id) ON DELETE CASCADE,
          template_id   TEXT NOT NULL DEFAULT 'character',
          name          TEXT NOT NULL DEFAULT '',
          sort_order    INTEGER NOT NULL DEFAULT 0,
          created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
          updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
        );
        CREATE INDEX IF NOT EXISTS idx_character_cards_book ON character_cards(book_id, sort_order);

        CREATE TABLE IF NOT EXISTS character_card_fields (
          id            TEXT PRIMARY KEY,
          card_id       TEXT NOT NULL REFERENCES character_cards(id) ON DELETE CASCADE,
          field_key     TEXT NOT NULL,
          field_value   TEXT NOT NULL DEFAULT '',
          created_at    INTEGER NOT NULL DEFAULT (unixepoch())
        );
        CREATE INDEX IF NOT EXISTS idx_character_card_fields_card ON character_card_fields(card_id, field_key);
      `);
    },
  },
];

/** 目标版本 = 迁移表里最大的 version */
export const TARGET_VERSION = MIGRATIONS.reduce((m, x) => Math.max(m, x.version), 0);

export async function getUserVersion(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  let current = await getUserVersion(db);
  const pending = MIGRATIONS.filter((m) => m.version > current).sort(
    (a, b) => a.version - b.version,
  );

  for (const m of pending) {
    // 校验连续性：不允许版本跳号
    if (m.version !== current + 1) {
      throw new Error(
        `[db] 迁移版本不连续：期望 ${current + 1}，实际 ${m.version}（${m.name}）`,
      );
    }
    await db.withTransactionAsync(async () => {
      await m.up(db);
      // user_version 不能用参数占位，必须拼字面量（值来自受控迁移表，安全）
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
    });
    current = m.version;
  }
}

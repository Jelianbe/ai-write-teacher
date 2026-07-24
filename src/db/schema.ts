/**
 * 建表语句（13 张表）— 严格对应 PRD-V2.1-数据模型规格.md（含 V2.1.1 增补 session_reference、V2.1.2 app_state/error_logs、P4-008 批 6a teacher_suggestion、R1 editor_observation）。
 * 第 14 张表 attached_files 在 migrations.ts v5 中通过 ALTER 增量建（总表数 14）。
 * 用 TS 字符串常量而非 .sql 文件：RN/Metro 默认不打包 .sql，字符串最省事。
 * 所有 CREATE 都带 IF NOT EXISTS，作为迁移 v1 的内容执行。
 */
export const SCHEMA_V1 = /* sql */ `
CREATE TABLE IF NOT EXISTS manuscripts (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  genre       TEXT NOT NULL DEFAULT '',
  language    TEXT NOT NULL DEFAULT '中文',
  status      TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS chapters (
  id                 TEXT PRIMARY KEY,
  manuscript_id      TEXT NOT NULL REFERENCES manuscripts(id) ON DELETE CASCADE,
  title              TEXT NOT NULL DEFAULT '',
  content            TEXT NOT NULL DEFAULT '',
  word_count         INTEGER NOT NULL DEFAULT 0,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','revising','complete')),
  created_at         INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at         INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_chapters_manuscript_id ON chapters(manuscript_id);
CREATE INDEX IF NOT EXISTS idx_chapters_sort_order    ON chapters(manuscript_id, sort_order);

CREATE TABLE IF NOT EXISTS sessions (
  id                TEXT PRIMARY KEY,
  title             TEXT NOT NULL DEFAULT '新建会话',
  preview           TEXT DEFAULT '',
  manuscript_id     TEXT REFERENCES manuscripts(id) ON DELETE SET NULL,  -- 主引用冗余缓存
  chapter_id        TEXT REFERENCES chapters(id)    ON DELETE SET NULL,  -- 主引用冗余缓存
  diagnosis_summary TEXT DEFAULT '{}',
  created_at        INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at        INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_sessions_manuscript ON sessions(manuscript_id);
CREATE INDEX IF NOT EXISTS idx_sessions_updated_at ON sessions(updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
  content    TEXT NOT NULL,
  timestamp  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, timestamp);

CREATE TABLE IF NOT EXISTS diagnosis_results (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  message_id          TEXT NOT NULL,
  syndromes           TEXT NOT NULL DEFAULT '[]',
  suggested_actions   TEXT NOT NULL DEFAULT '[]',
  root_cause_analysis TEXT,
  next_focus          TEXT,
  feedback_summary    TEXT,
  confidence          REAL NOT NULL DEFAULT 0,
  teaching_progress   TEXT DEFAULT NULL,
  target_ref_type     TEXT DEFAULT NULL CHECK(target_ref_type IS NULL OR target_ref_type IN ('manuscript','chapter')),
  target_ref_id       TEXT DEFAULT NULL,
  timestamp           INTEGER NOT NULL DEFAULT (unixepoch()),
  created_at          INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(session_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_diagnosis_session ON diagnosis_results(session_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_diagnosis_message ON diagnosis_results(message_id);
CREATE INDEX IF NOT EXISTS idx_diagnosis_target  ON diagnosis_results(target_ref_type, target_ref_id);

CREATE TABLE IF NOT EXISTS teaching_state (
  id               TEXT PRIMARY KEY,
  session_id       TEXT NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
  current_phase    TEXT NOT NULL DEFAULT 'P0_ENGAGE'
                     CHECK(current_phase IN ('P0_ENGAGE','P1_WORLD','P2_PRACTICE_LOOP')),
  current_subphase TEXT DEFAULT NULL,
  attitude_level   TEXT DEFAULT NULL,
  updated_at       INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_teaching_state_session ON teaching_state(session_id);

CREATE TABLE IF NOT EXISTS active_problem (
  id            TEXT PRIMARY KEY,
  session_id    TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  syndrome_id   TEXT NOT NULL,
  syndrome_name TEXT NOT NULL DEFAULT '',
  severity      TEXT NOT NULL DEFAULT 'L2' CHECK(severity IN ('L1','L2','L3')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','resolved')),
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  resolved_at   INTEGER DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_active_problem_session ON active_problem(session_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_problem_session_syndrome
  ON active_problem(session_id, syndrome_id);

-- 12. teacher_suggestion：教学建议（任务级，与 active_problem 症候级正交）
-- 只有 guide/train 档位（有 training_task）才写入；encourage/defer 不入库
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

-- 13. editor_observation：Editor 叙事层观察（与 diagnosis_results 技术层诊断正交）
-- Editor 返回 observation 后总是写入，记录 Teacher 触发判断中间状态
CREATE TABLE IF NOT EXISTS editor_observation (
  id                 TEXT PRIMARY KEY,
  session_id         TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  message_id         TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  possible_intent    TEXT NOT NULL,
  intent_confidence  TEXT NOT NULL CHECK(intent_confidence IN ('low','moderate','high')),
  observations       TEXT NOT NULL,        -- JSON 数组（EditorObservation[]）
  overall_impression TEXT NOT NULL,
  strengths          TEXT NOT NULL DEFAULT '[]',  -- JSON 数组（string[]）
  -- Teacher 触发判断中间状态（审计用）
  teacher_triggered  INTEGER NOT NULL DEFAULT 0 CHECK(teacher_triggered IN (0,1)),
  pronounced_count   INTEGER NOT NULL DEFAULT 0,
  against_count      INTEGER NOT NULL DEFAULT 0,
  -- 目标引用（与 diagnosis_results.target_ref_type/id 一致语义）
  target_ref_type    TEXT DEFAULT NULL CHECK(target_ref_type IS NULL OR target_ref_type IN ('manuscript','chapter')),
  target_ref_id      TEXT DEFAULT NULL,
  timestamp          INTEGER NOT NULL DEFAULT (unixepoch()),
  created_at         INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(session_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_editor_observation_session ON editor_observation(session_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_editor_observation_target  ON editor_observation(target_ref_type, target_ref_id);

CREATE TABLE IF NOT EXISTS student_model (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL REFERENCES sessions(id) ON DELETE SET NULL,
  attitude_preference TEXT DEFAULT NULL,
  teaching_history    TEXT NOT NULL DEFAULT '[]',
  created_at          INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at          INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_student_model_session ON student_model(session_id);

-- 9. session_reference：对话 ↔ 书/章 多对多桥表（独立 id，双向导航）
CREATE TABLE IF NOT EXISTS session_reference (
  id            TEXT PRIMARY KEY,
  session_id    TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  ref_type      TEXT NOT NULL CHECK(ref_type IN ('manuscript','chapter')),
  ref_id        TEXT NOT NULL,          -- manuscript.id 或 chapter.id（软引用，跨类型无法用强外键）
  is_primary    INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1)),
  excerpt_range TEXT DEFAULT NULL,      -- JSON {start,end}，P0 不用
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
-- 同一对话对同一目标只引用一次
CREATE UNIQUE INDEX IF NOT EXISTS uq_session_reference
  ON session_reference(session_id, ref_type, ref_id);
-- 正向：对话 → 它引用的书/章（工作区）
CREATE INDEX IF NOT EXISTS idx_session_reference_session ON session_reference(session_id);
-- 反向：某书/章 → 引用它的对话（书/章详情页反查）
CREATE INDEX IF NOT EXISTS idx_session_reference_target  ON session_reference(ref_type, ref_id);

-- 10. app_state：应用级 key-value 存储（FSRS 卡片、配置等跨会话数据）
CREATE TABLE IF NOT EXISTS app_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 11. error_logs：应用错误日志（调试和故障排查）
CREATE TABLE IF NOT EXISTS error_logs (
  id          TEXT PRIMARY KEY,
  level       TEXT NOT NULL DEFAULT 'error' CHECK(level IN ('debug','info','warn','error','fatal')),
  category    TEXT NOT NULL DEFAULT 'general' CHECK(category IN ('general','api','database','render','network','skill','validation')),
  message     TEXT NOT NULL,
  stack       TEXT DEFAULT NULL,
  context     TEXT DEFAULT NULL,    -- JSON：{ sessionId, phase, subphase, component, ... }
  device_info TEXT DEFAULT NULL,    -- JSON：{ platform, version, model }
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_error_logs_level    ON error_logs(level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_category ON error_logs(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_created  ON error_logs(created_at DESC);
`;

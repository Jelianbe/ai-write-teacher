# PRD V2.1 — 数据模型规格（14 张表）

> 用途：作为 Android 端（Expo + RN + expo-sqlite）P0 建表的**唯一权威依据**。补齐 `P0开发任务清单.md` 反复引用但仓库缺失的 "PRD 8.1 节"。
> 打地基来源：旧项目真实建表脚本 `D:\ai-teacher\yuesheng-writing-coach\src\main\db\*.sql` 与 `src/shared/storage/adapters/better-sqlite.adapter.ts`（字段按真身抄，不是凭空造）。
> 对齐决定：数据层第一周先做；表结构按 1:多 建、UI 按 1:1；`diagnosis_summary` 预计算落在 session 表。

---

> **文档结构说明**：正文 §1-8 列前 8 张主表，附录 V2.1.1（§11 session_reference）、V2.1.2（app_state、error_logs）、V2.1.3（attached_files）列后 4 张扩展表，§11.5 teacher_suggestion（P4-008 批 6a 增补）、§11.6 editor_observation（R1 增补），共 14 张。schema.ts SCHEMA_V1 含前 11 张（含 session_reference/app_state/error_logs），第 12 张 attached_files 由 migrations.ts v5 增量建，第 13 张 teacher_suggestion 由 migrations v8 增量建，第 14 张 editor_observation 由 migrations v9 增量建（R2 修正：后加表只放 migration，与 attached_files 模式一致）。

## 0. 通用约定（14 张表统一遵守）

| 约定 | 规则 |
|------|------|
| 主键 | `id TEXT PRIMARY KEY`（UUID v4 字符串，客户端生成），`active_training` 类自增表不在 P0 范围 |
| 时间 | 一律 `INTEGER NOT NULL DEFAULT (unixepoch())`（unix 秒）。**不要用 ISO 文本**——旧项目为此专门做过 018 迁移填坑，别重蹈覆辙 |
| JSON 字段 | 用 `TEXT`，默认 `'[]'` 或 `'{}'`，读写时应用层做 `JSON.parse` 兜底（parse 失败返回默认值，不 crash） |
| 外键 | 全部显式声明 `ON DELETE CASCADE`（子随父删）或 `ON DELETE SET NULL`（弱引用），见各表 |
| PRAGMA | 建库时开 `PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;` |
| 迁移 | `user_version` 版本号 + 增量迁移文件（P0 至少要有机制，不能靠 `IF NOT EXISTS` 裸建） |

**枚举集中定义（应用层常量，DB 用 CHECK 约束）：**
- `manuscripts.status`: `active` | `archived`
- `chapters.status`: `draft` | `revising` | `complete`
- `messages.role`: `user` | `assistant` | `system`
- `teaching_state.current_phase`: `P0_ENGAGE` | `P1_WORLD` | `P2_PRACTICE_LOOP`（PRD 命名，弃用旧项目 `P0_INIT`）
- `active_problem.status`: `active` | `resolved`
- `active_problem.severity`: `L1` | `L2` | `L3`

---

## 1. manuscripts（作品）

```sql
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
```
> 沿用旧项目 `013_manuscripts.sql`。`language` 列由 migrations v6 / SCHEMA_V1 同步引入，默认 '中文'。

---

## 2. chapters（章节）

```sql
CREATE TABLE IF NOT EXISTS chapters (
  id            TEXT PRIMARY KEY,
  manuscript_id TEXT NOT NULL REFERENCES manuscripts(id) ON DELETE CASCADE,
  title         TEXT NOT NULL DEFAULT '',
  content       TEXT NOT NULL DEFAULT '',
  word_count    INTEGER NOT NULL DEFAULT 0,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','revising','complete')),
  last_diagnosed_at INTEGER DEFAULT NULL,               -- 最后一次诊断时间，migrations v2 增列
  previous_content  TEXT DEFAULT NULL,                  -- 修订前内容备份，migrations v7 增列
  created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_chapters_manuscript_id ON chapters(manuscript_id);
CREATE INDEX IF NOT EXISTS idx_chapters_sort_order    ON chapters(manuscript_id, sort_order);
```
> 沿用旧项目 `013_manuscripts.sql`。`word_count` 由编辑器实时写入。

---

## 3. sessions（会话）★ 承载 1:多 与 diagnosis_summary 预计算

```sql
CREATE TABLE IF NOT EXISTS sessions (
  id                TEXT PRIMARY KEY,
  title             TEXT NOT NULL DEFAULT '新建会话',
  preview           TEXT DEFAULT '',                 -- 最后一条消息摘要，列表页展示
  manuscript_id     TEXT REFERENCES manuscripts(id) ON DELETE SET NULL,
  chapter_id        TEXT REFERENCES chapters(id)    ON DELETE SET NULL,
  diagnosis_summary TEXT DEFAULT '{}',               -- ★预计算 JSON，见下方结构
  created_at        INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at        INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_sessions_manuscript ON sessions(manuscript_id);
CREATE INDEX IF NOT EXISTS idx_sessions_updated_at ON sessions(updated_at DESC);
```

**关键决定 1（1:多 vs UI 1:1）：** `manuscript_id` 存在于 session 上 = 表层天然支持"一个作品多次诊断会话"。**P0 的 UI 只暴露 1:1**（一个作品进去只看到最近一个会话），但表结构不锁死，P1 要多会话时**不用改表**。这是刻意为省一次返工做的设计。

**关键决定 2（diagnosis_summary 落在 session）：** 旧项目把 summary 放在 `teaching_state`，本方案按 P0 文档意图放到 `session`，因为成长页/诊断历史要**单表查询、不联表**（移动端性能）。`teaching_state` 只管"跑起来的运行态"，`session.diagnosis_summary` 是给读侧看的快照。**每次诊断写入 diagnosis 表时，必须在同一事务内同步更新此字段。**

**`diagnosis_summary` JSON 结构（写侧每次诊断后覆盖）：**
```json
{
  "latest_diagnosed_at": 1730000000,
  "current_phase": "P2_PRACTICE_LOOP",
  "total_problems": 5,
  "resolved_problems": 2,
  "top_syndromes": [
    { "syndrome_id": "S_TELL_NOT_SHOW", "name": "重叙述轻描写", "severity": "L2" }
  ]
}
```
> R-021 隐性诊断原则沿用：summary 只给分子/分母和轻量标签，不暴露完整症候推理链。

---

## 4. messages（消息）

```sql
CREATE TABLE IF NOT EXISTS messages (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
  content    TEXT NOT NULL,
  message_type TEXT DEFAULT 'chat',                     -- 消息类型，migrations v3 增列
  timestamp  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_messages_type ON messages(message_type);
```
> 沿用旧项目 adapter 里的 messages 定义，`role` 补 CHECK 约束。诊断卡片不单独存消息，通过 `diagnosis_results.message_id` 关联到触发那条 assistant 消息。`message_type` 由 migrations v3 增列（chat/diagnosis_card 等类型）。

---

## 5. diagnosis_results（诊断）

```sql
CREATE TABLE IF NOT EXISTS diagnosis_results (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  message_id          TEXT NOT NULL,                 -- 关联触发诊断的 assistant 消息
  syndromes           TEXT NOT NULL DEFAULT '[]',    -- JSON 数组，见下
  suggested_actions   TEXT NOT NULL DEFAULT '[]',    -- JSON 数组
  root_cause_analysis TEXT,                          -- 根因分析文本，可空
  next_focus          TEXT,                          -- 下一步聚焦点，可空
  feedback_summary    TEXT,                          -- 反馈摘要文本，可空
  confidence          REAL NOT NULL DEFAULT 0,
  teaching_progress   TEXT DEFAULT NULL,             -- JSON {currentStage,resolvedIssues,totalIssues}
  target_ref_type     TEXT DEFAULT NULL CHECK(target_ref_type IS NULL OR target_ref_type IN ('manuscript','chapter')),
  target_ref_id       TEXT DEFAULT NULL,
  timestamp           INTEGER NOT NULL DEFAULT (unixepoch()),
  created_at          INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(session_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_diagnosis_session ON diagnosis_results(session_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_diagnosis_message ON diagnosis_results(message_id);
CREATE INDEX IF NOT EXISTS idx_diagnosis_target  ON diagnosis_results(target_ref_type, target_ref_id);
```

**`syndromes` JSON 结构（诊断解析层产出，写库前经 `validateAndBuildDiagnosis` 白名单校验，不信任 AI 原始输出）：**
```json
[
  {
    "syndrome_id": "S_TELL_NOT_SHOW",
    "name": "重叙述轻描写",
    "severity": "L2",
    "evidence": ["原文片段1", "原文片段2"],
    "explanation": "……"
  }
]
```
> `UNIQUE(session_id, message_id)` 保证一条 AI 消息只对应一份诊断，重试幂等。

---

## 6. teaching_state（教学状态机·P0 简化版）

```sql
CREATE TABLE IF NOT EXISTS teaching_state (
  id               TEXT PRIMARY KEY,
  session_id       TEXT NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
  current_phase    TEXT NOT NULL DEFAULT 'P0_ENGAGE'
                     CHECK(current_phase IN ('P0_ENGAGE','P1_WORLD','P2_PRACTICE_LOOP')),
  current_subphase TEXT DEFAULT NULL,               -- P0 不用，预留字段
  attitude_level   TEXT DEFAULT NULL,               -- 当前态度档位（冗余存一份，切换即写）
  updated_at       INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_teaching_state_session ON teaching_state(session_id);
```

**P0 相比旧项目砍掉的列（全部推迟）：** `completed_actions` / `completed_tasks` / `next_suggested_actions` / `current_task_id` / `locked_syndromes` / `transition_offered` / `focus_area`。P0 只留三阶段 + 预留 subphase。

**关键决定 3（阶段迁移别只靠关键词）：** `current_phase` 的迁移，**优先采用 LLM 每轮结构化输出里回传的 `suggested_phase` 字段**（反正诊断已走结构化输出，顺手带上），客户端只做校验+落库；关键词/轮次判断只作为兜底。避免"该引导时跳练习"的教学事故。

---

## 7. active_problem（活跃问题）

```sql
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
```
> 旧项目把活跃问题塞在 `teaching_state.active_problems` JSON 里；P0 文档要求独立成表——独立表更好查"当前还没解决的问题"，也让 `diagnosis_summary.resolved/total` 的分子分母有可靠来源。诊断写入时，新识别症候 upsert 为 `active`，被判定解决时置 `resolved` + `resolved_at`。`uq_active_problem_session_syndrome` 保证同一会话同一症候只有一条 active 记录。

---

## 8. student_model（学生模型·P0 只存不算）

```sql
CREATE TABLE IF NOT EXISTS student_model (
  id                  TEXT PRIMARY KEY,
  session_id          TEXT NOT NULL REFERENCES sessions(id) ON DELETE SET NULL,
  attitude_preference TEXT DEFAULT NULL,             -- 用户偏好的态度档位
  teaching_history    TEXT NOT NULL DEFAULT '[]',    -- JSON，系统内部字段，不渲染到 UI
  onboarding_data TEXT DEFAULT NULL,                    -- 入门问卷数据 JSON，migrations v4 增列
  created_at          INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at          INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_student_model_session ON student_model(session_id);
```
> 沿用旧项目 `021_teaching_progress.sql`。P0 **只写数据不做推断**：能力等级分类、认知风格推断、跨会话聚合全部 P1 再加。`teaching_history` 先攒着。

---

## 9. 表关系总览

```
manuscripts 1──∞ chapters
manuscripts 1──∞ sessions        (表层 1:多；P0 UI 表现为 1:1)
chapters    0/1─∞ sessions        (会话可关联某章，也可无)
sessions    1──∞ messages
sessions    1──∞ diagnosis_results
sessions    1──1 teaching_state   (UNIQUE session_id)
sessions    1──∞ active_problem
sessions    1──∞ student_model    (P0 实际 1:1)

diagnosis_results.message_id ──→ messages.id (逻辑关联，非强外键)
```

**级联删除链：** 删 manuscript → 级联删 chapters；session 的 manuscript_id/chapter_id 用 SET NULL（作品删了会话记录仍在，避免误删聊天历史）。删 session → 级联删 messages/diagnosis/teaching_state/active_problem。

---

## 10. 写侧事务约定（最容易出 bug 的地方，单独强调）

**一次诊断落库 = 一个事务，顺序如下，任一步失败整体回滚：**
1. `INSERT diagnosis_results`（含 syndromes/suggested_actions）
2. `UPSERT active_problem`（新症候→active；已解决→resolved）
3. `UPDATE sessions SET diagnosis_summary=?, updated_at=?`（重算分子分母 + top_syndromes）
4. `UPDATE teaching_state SET current_phase=?, updated_at=?`（若本轮有阶段迁移）

> 这一节是 `P0开发任务清单-修订版.md` 里 Task 0.2 / Task 1.4 的验收硬标准。

---

# 附录 V2.1.1 增补 — session_reference（对话 ↔ 书/章 多对多）

> 变更缘由：确认「一个对话可引用多个书/章，一个书/章可被多个对话引用」的双向 M:N 需求。
> 原 8 表方案里 `sessions` 只有单个 `manuscript_id/chapter_id`，无法表达"一个对话多引用"，故新增第 9 张桥表。
> 影响：`sessions` 的两个 id 列降级为"主引用冗余缓存"；`diagnosis_results` 增 target_ref 两列；四步诊断事务增加第 0 步解析 target_ref。表数量 8 → 9。
> 后续增补：V2.1.2 加入 `app_state`（FSRS 卡片跨会话存储，第 10 张）、`error_logs`（应用错误日志，第 11 张）；V2.1.3 加入 `attached_files`（章节附属文件，第 12 张）；P4-008 批 6a 加入 `teacher_suggestion`（教学建议，第 13 张）；R1 加入 `editor_observation`（Editor 叙事层观察，第 14 张）。当前总表数 14。

## 11. session_reference（第 9 张表·M:N 桥表）

```sql
CREATE TABLE IF NOT EXISTS session_reference (
  id            TEXT PRIMARY KEY,                    -- 独立 id，两侧靠它互相定位
  session_id    TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  ref_type      TEXT NOT NULL CHECK(ref_type IN ('manuscript','chapter')),
  ref_id        TEXT NOT NULL,                       -- manuscript.id 或 chapter.id（跨类型软引用）
  is_primary    INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1)),
  excerpt_range TEXT DEFAULT NULL,                   -- JSON {start,end}，P0 恒 null（整章级）
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_session_reference       ON session_reference(session_id, ref_type, ref_id);
CREATE INDEX        IF NOT EXISTS idx_session_reference_session ON session_reference(session_id);       -- 正向
CREATE INDEX        IF NOT EXISTS idx_session_reference_target  ON session_reference(ref_type, ref_id); -- 反向
```

**双向导航（两条查询路径）：**
- **正向·工作区**：对话 → `idx_session_reference_session` → 它引用的所有书/章（join manuscripts/chapters 取标题）
- **反向·详情页**：某书/章 → `idx_session_reference_target` → 引用它的所有对话（join sessions）

**主引用规则（Q4 决定）：** 每个对话最多一条 `is_primary=1`，作为会话标题/默认上下文来源。置主引用时同步回写 `sessions.manuscript_id/chapter_id` 冗余缓存（章节主引用连带回填其所属作品）。删除主引用时自动改选最早一条为新主引用，无引用则清空缓存。

**软引用说明：** `ref_id` 因跨 manuscript/chapter 两类，无法用单一强外键。作品/章节删除时需**应用层**或触发器清理对应 session_reference 行（P0 由删除作品/章节的 DAO 负责级联清理，后续可加触发器）。

## 11.2 app_state（第 10 张表·应用级 key-value 存储）

```sql
CREATE TABLE IF NOT EXISTS app_state (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
```
> FSRS 卡片跨会话存储、配置等 key-value 数据。SCHEMA_V1 直接建。

## 11.3 error_logs（第 11 张表·应用错误日志）

```sql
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
```
> 调试和故障排查用。SCHEMA_V1 直接建。`error-logger.ts` 写入。

## 11.4 attached_files（第 12 张表·章节附属文件）

```sql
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
```
> 章节附属文件（大纲/素材/通用）。**由 migrations v5 增量建，不在 SCHEMA_V1 中**。DAO：`src/db/dao/file-dao.ts`。

## 11.5 teacher_suggestion（第 13 张表·教学建议·P4-008 批 6a 增补）

> 变更缘由：Teacher Agent 输出教学建议（guide/train 档位），需持久化任务级建议供 UI 展示与状态跟踪。与 `active_problem`（症候级）正交：一条 active_problem 可能对应多条 teacher_suggestion（不同维度/任务类型）。
> 只有 guide/train 档位（有 training_task）才写入；encourage/defer 不入库。
> **由 migrations v8 增量建，不在 SCHEMA_V1 中**（R2 修正：与 attached_files 模式一致）。
> DAO：`src/db/dao/teacher-suggestion-dao.ts`。Store：`src/store/teacher-suggestion-store.ts`。

```sql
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
```

**字段说明：**
- `source`：建议来源（editor 观察 / diagnosis 诊断）
- `teaching_decision`：教学决策档位（guide 引导 / train 训练）
- `target_syndrome_id` / `target_dimension`：目标症候 ID / 观察维度（可空，encourage/defer 无目标）
- `task_type`：任务类型（rewrite 重写 / analyze 分析 / compare 对比 / generate 生成）
- `evaluation_criteria`：评估标准（JSON 数组字符串）
- `status`：状态（active 活跃 / resolved 已解决）
- `resolved_at`：解决时间（status=resolved 时填入）

## 11.6 editor_observation（第 14 张表·Editor 叙事层观察·R1 增补）

> 变更缘由：P4-007/008 三层架构接入后，Editor observation（叙事层 9 维度观察）仅在内存中使用，Teacher 触发条件依赖 observation 的 pronouncedCount/againstCount，触发后无法事后审计。R1 新增此表，Editor 返回 observation 后总是写入（即使 Teacher 未触发），记录触发判断中间状态（pronounced_count/against_count/teacher_triggered），便于审计阈值与数据校准。
> 与 `diagnosis_results`（技术层诊断）正交：diagnosis_results 记"文本有什么症候"，editor_observation 记"叙事层观察到什么"。
> **由 migrations v9 增量建，不在 SCHEMA_V1 中**（R2 修正：与 attached_files 模式一致）。
> DAO：`src/db/dao/editor-observation-dao.ts`。

```sql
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
```

**字段说明：**
- `possible_intent`：Editor 推断的作者可能意图
- `intent_confidence`：意图置信度（low/moderate/high）
- `observations`：9 维度观察数组（JSON 字符串，含 dimension/phenomenon/evidence/reader_impact/observation_visibility/intent_alignment）
- `overall_impression`：整体印象
- `strengths`：优点数组（JSON 字符串）
- `teacher_triggered`：Teacher 是否被触发（0/1，审计用）
- `pronounced_count`：pronounced visibility 维度数（触发阈值计数）
- `against_count`：against alignment 维度数（触发阈值计数）
- `target_ref_type` / `target_ref_id`：目标引用类型与 id（manuscript/chapter，缺省从 session 主引用解析）
- `UNIQUE(session_id, message_id)`：同一消息的 observation 用 INSERT OR REPLACE 覆盖（保留最新）

## 12. diagnosis_results 增列（诊断归属·Q3 决定）

> 已在 §5 主表 SQL 中并入建表（target_ref_type / target_ref_id 两列 + idx_diagnosis_target 索引）。
> 一次诊断记录"针对哪个引用"，让成长页可按**章节/作品**聚合诊断历史（`listDiagnosesForRef`）。不传时缺省取会话主引用。

## 13. 诊断落库事务更新（第 10 节基础上加第 0 步）

```
0) 解析 target_ref：优先用调用方传入；缺省取会话主引用（getPrimaryReference）
1) INSERT diagnosis_results（含 target_ref_type / target_ref_id）
2) UPSERT active_problem
3) UPDATE sessions.diagnosis_summary
4) UPDATE teaching_state.current_phase（有迁移才写）
```

## 14. 关系总览（更新）

```
sessions  1──∞ session_reference ∞──1 manuscripts   (M:N via 桥表)
sessions  1──∞ session_reference ∞──1 chapters      (M:N via 桥表)
sessions.manuscript_id/chapter_id = is_primary 那条的冗余缓存
diagnosis_results.(target_ref_type,target_ref_id) → 逻辑指向被诊断的书/章
```

## 15. P0 落地边界（Q2 / Q5 决定）
- **schema + DAO 现在就升到 M:N**（表结构改起来贵，一步到位）。
- **UI 层 P0 仍可只展示单一主引用**；"工作区多引用列表 / 书章反查对话"的完整交互放 P1。
- **引用粒度 P0 为整章级**，`excerpt_range` 字段预留，片段引用交互 P1 再做。

## 对应代码骨架
- 桥表 DAO：`src/db/dao/reference-dao.ts`（addReference / removeReference / setPrimaryReference / listReferencesOfSession / listSessionsReferencing / getPrimaryReference）
- 诊断事务：`src/db/dao/diagnosis-dao.ts`（commitDiagnosis 第 0 步 + listDiagnosesForRef）
- 类型：`src/types/db.ts`（SessionReference / RefType / ReferencedItem / ReferencingSession）

---

# 附录 V2.1.2 · 导航与信息架构（IA）规格

> 决议（2026-07-11）：底部采用 **3 Tab = 书架 / 对话 / 应用**；「成长」不设独立 Tab，内嵌进「应用」。

## IA-1 底部主导航（3 Tab）
| Tab | 职责 | P0 内容 |
|-----|------|--------|
| 书架 | 作品/章节管理入口 | 作品列表、章节列表、编辑器、提交诊断 |
| 对话 | 教学对话入口 | 会话列表、对话详情、诊断卡片 |
| 应用 | **工作台 hub** | 成长概览卡 + 工具箱 + 成长详情二级页 |

## IA-2 「应用」= 工作台 hub 结构
```
应用（Tab 根页）
├─ 成长概览卡：画像 + 累计创作/诊断次数/已解决问题 + 「诊断历史·成长详情」入口
├─ 工具箱：
│    P0 → 写作诊断 / 智能续写 / 大纲规划
│    P1 → 训练营 / 能力图谱 / 复盘（占位锁定）
└─ 二级页：成长详情（画像卡 + 诊断历史列表 + 严重度 L1/L2/L3 + 能力雷达 P1 占位）
```

## IA-3 「成长」归属说明（回应内容缺失担忧）
- 「成长」原为 PRD 三 Tab 之一；因「应用」需承载训练/能力图谱/发展路径/复盘等大量 P1+ 功能，且成长数据（诊断统计）本就与之同源，故**成长降为「应用」内的概览卡 + 二级详情页**，内容不丢、且为「应用」扩展留足空间。
- 移动端底部导航保持 ≤5，hub 模式比增设第 4 Tab 更扛得住「应用」后续膨胀。

## IA-4 对应 demo
- 应用工作台首页：`月笙-应用工作台DEMO-v1.html`
- 成长详情二级页：`月笙-成长页DEMO-v1.html`（底部高亮「应用」，navbar 带返回）

# 任务交接：T-061 修正 PRD 与 schema 的脱节

## 基本信息

| 字段 | 值 |
|---|---|
| 任务 ID | T-061 |
| 任务 slug | prd-schema-sync |
| 创建时间 | 2026-07-20 |
| 主对话 session | 当前主对话 |
| 优先级 | high |
| 风险等级 | light（仅文档改动，无代码改动） |
| 关联 roadmap | 系统锐评与整改清单.md 的 P5 部分 |

## 背景上下文

### 这个任务要解决什么问题

整改清单 T-061 指出 [PRD-V2.1-数据模型规格.md](file:///d:/teacher/yuesheng-android/PRD-V2.1-数据模型规格.md) 与代码真源 [src/db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts) + [src/db/migrations.ts](file:///d:/teacher/yuesheng-android/src/db/migrations.ts) 脱节：
- PRD 标称"12 张表"但正文只列 8 张
- 多个 schema 实际有的字段/约束 PRD 没列
- app_state / error_logs / attached_files 三张表只"提到"没给 SQL

### 问题是怎么发现的

整改清单 §6 系统锐评时发现。主对话 T-020/T-021 完成后用户要求复查上一任务，AI 自查时又发现 T-012 有"虚假完成"问题（声称下沉但实际删除），用户指出"自审自批"模式有局限，决定 T-061 走双对话交接机制避免同类问题。

### 不做会有什么后果

- 后续若有人按 PRD 建表会得到与代码不同的 schema
- 新人读 PRD 无法理解完整数据模型
- 违反"真源优先级"原则——文档说一套代码做一套

### 来自哪个高层决策

整改清单 P5 治理文档清理的 T-061。

## 方案详情

### 真源确认（执行对话必须先做）

**代码真源**（不可改）：
- `src/db/schema.ts` — SCHEMA_V1 含 11 张表
- `src/db/migrations.ts` — 7 个增量迁移（v1-v7），其中 v5 加 attached_files（第 12 张表）

**文档真源**（要改）：
- `PRD-V2.1-数据模型规格.md` — 向代码真源对齐

### 要做什么（按文件分步骤）

#### 步骤 1：PRD-V2.1-数据模型规格.md §0 上方加阅读路径说明

在 §0「通用约定」之前（即第 7 行 `---` 之后、第 9 行 `## 0.` 之前），插入：

```markdown
> **文档结构说明**：正文 §1-8 列前 8 张主表，附录 V2.1.1（§11 session_reference）、V2.1.2（app_state、error_logs）、V2.1.3（attached_files）列后 4 张扩展表，共 12 张。schema.ts 含前 11 张，第 12 张 attached_files 由 migrations.ts v5 增量建。
```

#### 步骤 2：§1 manuscripts 补 language 字段

在 `manuscripts` 表 CREATE 语句的 `genre TEXT NOT NULL DEFAULT '',` 之后插入一行：

```sql
  language     TEXT NOT NULL DEFAULT '中文',
```

并在表下方 `> 直接沿用旧项目 013_manuscripts.sql，无改动。` 改为：
```markdown
> 沿用旧项目 `013_manuscripts.sql`。`language` 列由 migrations v6 / SCHEMA_V1 同步引入，默认 '中文'。
```

#### 步骤 3：§2 chapters 补 2 列字段

在 `chapters` 表 CREATE 语句的 `status TEXT NOT NULL DEFAULT 'draft' CHECK(...)` 之后、`created_at` 之前，插入两行：

```sql
  last_diagnosed_at INTEGER DEFAULT NULL,               -- 最后一次诊断时间，migrations v2 增列
  previous_content  TEXT DEFAULT NULL,                  -- 修订前内容备份，migrations v7 增列
```

#### 步骤 4：§4 messages 补 message_type 字段和索引

在 `messages` 表 CREATE 语句的 `content TEXT NOT NULL,` 之后插入：

```sql
  message_type TEXT DEFAULT 'chat',                     -- 消息类型，migrations v3 增列
```

并在 `CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, timestamp);` 之后追加：

```sql
CREATE INDEX IF NOT EXISTS idx_messages_type ON messages(message_type);
```

并在表下方 `> 沿用旧项目 adapter 里的 messages 定义...` 那段追加一句：
```markdown
`message_type` 由 migrations v3 增列（chat/diagnosis_card 等类型）。
```

#### 步骤 5：§5 diagnosis_results 补 feedback_summary 字段

在 `diagnosis_results` 表 CREATE 语句的 `next_focus TEXT,` 之后、`confidence REAL` 之前，插入：

```sql
  feedback_summary    TEXT,                          -- 反馈摘要文本，可空
```

#### 步骤 6：§7 active_problem 补 UNIQUE 索引

在 `CREATE INDEX IF NOT EXISTS idx_active_problem_session ON active_problem(session_id, status);` 之后追加：

```sql
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_problem_session_syndrome
  ON active_problem(session_id, syndrome_id);
```

并在表下方注释段追加一句：
```markdown
`uq_active_problem_session_syndrome` 保证同一会话同一症候只有一条 active 记录。
```

#### 步骤 7：附录 V2.1.2 补 app_state / error_logs 完整 SQL

找到附录 V2.1.2 段（在 §11 session_reference 之后、V2.1.3 之前），在 "后续增补：V2.1.2 加入 app_state..." 这段说明之后，新增两节：

```markdown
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
```

#### 步骤 8：附录 V2.1.3 补 attached_files 完整 SQL

找到附录 V2.1.3 段（"V2.1.3 加入 attached_files..."说明处），在其后新增一节：

```markdown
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
```

#### 步骤 9：§8 student_model 补 onboarding_data 字段

在 `student_model` 表 CREATE 语句的 `teaching_history TEXT NOT NULL DEFAULT '[]',` 之后、`created_at` 之前，插入：

```sql
  onboarding_data TEXT DEFAULT NULL,                    -- 入门问卷数据 JSON，migrations v4 增列
```

#### 步骤 10：整改清单 T-061 标注 ✅

在 [系统锐评与整改清单.md](file:///d:/teacher/yuesheng-android/系统锐评与整改清单.md) 的 T-061 行（约第 647 行）：

把：
```markdown
- [ ] **T-061 修正 PRD 与 schema 的脱节**
  - PRD 标称"8 张表"改为实际表数
  - 补齐 manuscripts.language、diagnosis_results.feedback_summary 等字段
  - 补齐 app_state、error_logs 两张表
```

改为：
```markdown
- [x] **T-061 修正 PRD 与 schema 的脱节** ✅ 已完成（2026-07-20，commit <hash>）
  - PRD 补齐 9 处差异：4 张主表字段（manuscripts.language / chapters.last_diagnosed_at+previous_content / messages.message_type / diagnosis_results.feedback_summary / student_model.onboarding_data）+ 1 个 unique 约束（active_problem）+ 3 张表完整 SQL（app_state / error_logs / attached_files）+ 阅读路径说明
  - 代码真源不动（schema.ts + migrations.ts 是真源，PRD 向真源对齐）
```

### 为什么这样做

1. **代码是真源，文档向代码对齐**——AGENTS.md 真源优先级第 1 条："当前源码、测试、脚本、schema"
2. **不引入新差异**——attached_files 在 migrations v5 里建，PRD 也写明"由 migrations v5 增量建"，不假装它在 schema.ts
3. **保留 PRD 原有结构**——只在原表 SQL 上补字段/索引，不重写章节
4. **附录编号顺延**——附录原只有 §11 session_reference，新增 §11.2/§11.3/§11.4，保留原编号
5. **不动代码**——本任务是文档对齐，不是 schema 变更

### 替代方案

**替代方案 A：重写 PRD 为"完整 12 表规格"**
- 不选，理由：会破坏 PRD 的历史分层（正文 §1-8 是 P0 主表，附录是后续扩展），丢失"什么时候加的表"这个信息

**替代方案 B：在 PRD 顶部加一句"以 schema.ts 为准，PRD 仅作参考"**
- 不选，理由：这是放弃文档维护，违反"文档同步"闸门

## 文件清单

| 文件路径 | 改动类型 | 说明 | 预估行数变化 |
|---|---|---|---|
| PRD-V2.1-数据模型规格.md | 修改 | 9 处补齐（字段/索引/表 SQL/阅读路径说明） | +60 行 |
| 系统锐评与整改清单.md | 修改 | T-061 标注 ✅ | -3 +5 行 |

总计 2 文件改动，预估 +60 行左右。

## 验收标准（可量化）

### 四闸（强制）

- [ ] 闸1 tsc：0 错误（无代码改动，预期通过）
- [ ] 闸2 ESLint：0 errors（无代码改动，预期通过）
- [ ] 闸3 Jest：58 套件 / 1292 测试全绿（无代码改动，预期通过）
- [ ] 闸4 文档同步：通过

### 内容验收（执行对话必须自查，主对话二次验收）

- [ ] PRD §0 上方有"文档结构说明"段（指出正文 8 张 + 附录 4 张 = 12 张）
- [ ] PRD §1 manuscripts 含 `language TEXT NOT NULL DEFAULT '中文'`
- [ ] PRD §2 chapters 含 `last_diagnosed_at` 和 `previous_content` 两列
- [ ] PRD §4 messages 含 `message_type` 列和 `idx_messages_type` 索引
- [ ] PRD §5 diagnosis_results 含 `feedback_summary TEXT` 列
- [ ] PRD §7 active_problem 含 `uq_active_problem_session_syndrome` UNIQUE INDEX
- [ ] PRD §8 student_model 含 `onboarding_data TEXT DEFAULT NULL` 列
- [ ] PRD 附录 V2.1.2 含 app_state 完整 CREATE TABLE SQL
- [ ] PRD 附录 V2.1.2 含 error_logs 完整 CREATE TABLE SQL（含 3 个索引）
- [ ] PRD 附录 V2.1.3 含 attached_files 完整 CREATE TABLE SQL（含 2 个索引），并标注"由 migrations v5 增量建"
- [ ] 整改清单 T-061 标注 ✅，含 commit hash 占位符 `<hash>` 或实际 hash

### 真源对齐验收（核心）

- [ ] PRD §1-8 每张表的字段集合 = schema.ts SCHEMA_V1 同表字段集合
- [ ] PRD 附录每张表的字段集合 = migrations.ts 对应迁移 SQL 字段集合
- [ ] PRD 表数总计 = 12（schema 11 + migrations v5 加 1）

### 范围约束验收

- [ ] 改动文件清单与"文件清单"章节一致（只有 2 个文件被改）
- [ ] 未触碰"约束条件"中列出的任何文件

## 约束条件（不能动什么）

### 禁止修改的文件

- `src/db/schema.ts` — 代码真源，文档向它对齐，不能反向修改
- `src/db/migrations.ts` — 同上
- `AGENTS.md` — 不在本任务范围
- `架构实施真源文档.md` — 不在本任务范围（刚由 T-012 修复动过，避免重复改动）
- `PRODUCT.md` — 不在本任务范围
- `src/` 下任何 .ts/.tsx 文件 — 本任务纯文档改动

### 禁止删除的内容

- PRD 中已有的 §1-8 表定义不能删（只允许追加字段/索引）
- PRD 附录 V2.1.1（session_reference）SQL 不能删
- PRD 中所有 `> 注释段`不能删（保留原设计决策记录）
- 整改清单中 T-060/T-062 等其他任务条目不能动

### 禁止使用的模式

- ❌ 禁止重写 PRD 章节结构（只能原地补齐）
- ❌ 禁止改 schema.ts 或 migrations.ts 一个字符
- ❌ 禁止把 attached_files 写进 PRD §1-8 主表区（必须放在附录 V2.1.3）
- ❌ 禁止用"以代码为准"等含糊话术替代具体字段补齐
- ❌ 禁止 commit 时用 `git add -A`，必须精确添加 2 个文件

## 风险提示

| 风险 | 可能性 | 影响 | 缓解措施 |
|---|---|---|---|
| 漏补某个字段（自查不彻底） | 中 | PRD 仍与 schema 脱节，T-061 假完成 | 主对话二次验收时用 diff 逐字段对照 schema.ts + migrations.ts |
| 附录编号冲突 | 低 | 文档结构混乱 | 已用 §11.2/§11.3/§11.4 顺延，避免与 §11 冲突 |
| SQL 语法错误 | 低 | PRD 误导读者 | 直接从 schema.ts 复制 SQL，不做手写 |
| 整改清单 T-061 标注过早 | 低 | 标注了但没真完成 | 必须四闸全绿 + 主对话验收后才打 ✅ |

## 相关文档链接

- **整改清单**：[系统锐评与整改清单.md](file:///d:/teacher/yuesheng-android/系统锐评与整改清单.md) §P5 T-061（约第 647 行）
- **项目宪法**：[AGENTS.md](file:///d:/teacher/yuesheng-android/AGENTS.md)
- **机制说明**：[handoff/README.md](file:///d:/teacher/yuesheng-android/dev-docs/handoff/README.md)
- **PRD 待修改**：[PRD-V2.1-数据模型规格.md](file:///d:/teacher/yuesheng-android/PRD-V2.1-数据模型规格.md)
- **代码真源 1**：[src/db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts) — SCHEMA_V1 全文
- **代码真源 2**：[src/db/migrations.ts](file:///d:/teacher/yuesheng-android/src/db/migrations.ts) — MIGRATIONS 数组（v1-v7）
- **之前 commit**：`58e8ccb`（T-012 修复工程纪律细则下沉虚假完成）

## 上下文摘要（给执行对话的精简背景）

月笙写作教练是一款 Expo SDK 57 / React Native 0.86 / TypeScript 写作教学 App。当前在 P5 治理文档清理阶段，T-061 是修复 [PRD-V2.1-数据模型规格.md](file:///d:/teacher/yuesheng-android/PRD-V2.1-数据模型规格.md) 与代码真源 [src/db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts) + [src/db/migrations.ts](file:///d:/teacher/yuesheng-android/src/db/migrations.ts) 的脱节。

PRD 标称 12 张表但正文只列 8 张，多处字段/索引/表 SQL 缺失。代码真源不可改，PRD 向代码对齐。

任务共 10 步：4 张主表补字段（manuscripts.language / chapters 两列 / messages.message_type / diagnosis_results.feedback_summary / student_model.onboarding_data）+ 1 个 unique 索引（active_problem）+ 3 张表完整 SQL（app_state / error_logs / attached_files）+ 1 句阅读路径说明 + 整改清单标注。预估 +60 行，纯文档改动，无代码改动。

**关键约束**：
1. 不改 schema.ts / migrations.ts 一个字符
2. 不删 PRD 已有内容，只追加
3. 主对话会二次验收，逐字段对照 schema.ts 检查

## 主对话签名

- 主对话 AI 确认此方案可执行：是
- 方案创建人：主对话
- 方案版本：v1.0
- 最后更新：2026-07-20

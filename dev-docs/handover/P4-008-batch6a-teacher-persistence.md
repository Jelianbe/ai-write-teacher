# P4-008 批 6a：Teacher Suggestion 持久化层

> 类型：关键任务（新建 2 文件 + 修改 5 文件，含 DB schema 变更）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 前置：P4-008 批 4+5 已完成并验收（Teacher 核心工程化 + 接入主流程）
> 设计文档：[teacher-agent-design.md](file:///d:/teacher/yuesheng-android/dev-docs/research/teacher-agent-design.md) 第七章方案 A + 第九章已决策（二态 active/resolved、独立表）

## 一、任务背景

批 5 已将 Teacher 接入主流程，但 Teacher 输出仅 DEV log + 流式展示，不持久化。批 6a 实现 Teacher suggestion 的持久化层：新表 teacher_suggestion + DAO + teacher-service 写入 DB + chat-service 接入写入。

**范围限制**：批 6a 只做持久化层（表 + DAO + 写入），不做训练循环接入（批 6b 做）。

**设计决策**（来自设计文档第九章 + 用户倾向）：
- 独立表 teacher_suggestion（不合并 active_problem，颗粒度不同）
- 二态 active/resolved（先用二态跑通，后续再加 skipped/expired）
- 只有 guide/train 档位（有 training_task）才写入 DB；encourage/defer 不入库
- 限制同 session 同时 active 数量（最多 3 个，防堆积）

## 二、批 6a 文件清单（严格限制）

### 新建（2 文件）
1. `src/db/dao/teacher-suggestion-dao.ts` — DAO（insert/get/update status）
2. `src/db/dao/__tests__/teacher-suggestion-dao.test.ts` — DAO 测试

### 修改（5 文件）
3. `src/db/schema.ts` — 新增 teacher_suggestion 表 DDL
4. `src/db/migrations.ts` — 新增 v8 migration
5. `src/types/db.ts` — 新增 TeacherSuggestion 类型
6. `src/services/teacher-service.ts` — callTeacherStream 返回值含 suggestionId（写入 DB）
7. `src/services/chat-service.ts` — Teacher 完成后写入 DB（传入 sessionId/messageId）

**不修改**：teacher.ts / teacher-parser.ts / teacher-validator.ts / reviewer-* / editor-* / diagnosis-* / chat-service.test.ts（测试改动在 DAO 测试中）

**文档同步**：`dev-docs/architecture.md` 同步 teacher_suggestion 表说明

## 三、执行对话指令

### 步骤 1：只读审计（必做，不改代码）

读以下文件理解现状和模式：
- `src/db/schema.ts`（表 DDL 模式，重点看 active_problem 表行 88-100）
- `src/db/migrations.ts`（migration 模式，重点看 v7 行 83-93 + TARGET_VERSION 行 97）
- `src/db/dao/diagnosis-dao.ts`（DAO 模式：getDb/uuid/nowSec 用法、事务、CRUD）
- `src/db/dao/__tests__/diagnosis-dao.test.ts`（DAO 测试模式：mock getDb）
- `src/types/db.ts`（类型定义模式，重点看 ActiveProblem 接口行 170-179）
- `src/services/teacher-service.ts`（callTeacherStream 现状，返回 TeacherStreamResult）
- `src/services/chat-service.ts` 行 340-420（Editor/Diagnosis 分支 Teacher 调用点）
- `src/db/index.ts`（getDb/uuid/nowSec/stringifyJson 导出）

### 步骤 2：修改 src/db/schema.ts

在 active_problem 表 DDL 后（行 100 附近）新增 teacher_suggestion 表：

```sql
-- 11. teacher_suggestion：教学建议（任务级，与 active_problem 症候级正交）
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
```

**设计说明**：
- `teaching_decision` CHECK 只允许 'guide'/'train'（encourage/defer 不入库）
- `task_type`/`task_description`/`difficulty` NOT NULL（guide/train 必有 training_task）
- `target_syndrome_id`（Diagnosis 分支填）/ `target_dimension`（Editor 分支填）可 null
- `evaluation_criteria` 存 JSON 字符串
- 二态 active/resolved（用户决策）
- 状态机：active → resolved（resolved 时填 resolved_at）

### 步骤 3：修改 src/db/migrations.ts

在 v7 后新增 v8：

```typescript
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
```

### 步骤 4：修改 src/types/db.ts

在 ActiveProblem 接口后（行 179 附近）新增：

```typescript
// ---------- 11. teacher_suggestion ----------
/** teacher_suggestion 表原始行（JSON 字段为字符串） */
export interface TeacherSuggestionRow {
  id: string;
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'guide' | 'train';
  target_syndrome_id: string | null;
  target_dimension: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate';
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  evaluation_criteria: string; // JSON string[]
  status: 'active' | 'resolved';
  created_at: number;
  resolved_at: number | null;
}

/** 反序列化后的 TeacherSuggestion（业务层用） */
export interface TeacherSuggestion {
  id: string;
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'guide' | 'train';
  target_syndrome_id: string | null;
  target_dimension: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate';
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  evaluation_criteria: string[];
  status: 'active' | 'resolved';
  created_at: number;
  resolved_at: number | null;
}
```

### 步骤 5：新建 src/db/dao/teacher-suggestion-dao.ts

参考 diagnosis-dao.ts 模式。导出：

```typescript
import { getDb, uuid, nowSec, stringifyJson } from '../index';
import type { TeacherSuggestionRow, TeacherSuggestion } from '../../types/db';

/** 最大同时 active 数（防堆积，用户决策） */
const MAX_ACTIVE_PER_SESSION = 3;

/**
 * 插入一条 teacher_suggestion。
 * 如果同 session 的 active 数已达 MAX_ACTIVE_PER_SESSION，
 * 自动将最旧的 active 标记为 resolved（FIFO 淘汰）。
 */
export async function insertTeacherSuggestion(params: {
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'guide' | 'train';
  target_syndrome_id?: string | null;
  target_dimension?: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate';
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  evaluation_criteria: string[];
}): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();

  // FIFO 淘汰：如果 active 数已达上限，将最旧的 resolved
  const activeCount = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM teacher_suggestion WHERE session_id = ? AND status = 'active'`,
    [params.session_id],
  );
  if (activeCount && activeCount.count >= MAX_ACTIVE_PER_SESSION) {
    const oldest = await db.getFirstAsync<{ id: string }>(
      `SELECT id FROM teacher_suggestion WHERE session_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1`,
      [params.session_id],
    );
    if (oldest) {
      await db.runAsync(
        `UPDATE teacher_suggestion SET status = 'resolved', resolved_at = ? WHERE id = ?`,
        [now, oldest.id],
      );
    }
  }

  await db.runAsync(
    `INSERT INTO teacher_suggestion
       (id, session_id, message_id, source, teaching_decision,
        target_syndrome_id, target_dimension, task_type, task_description,
        difficulty, evaluation_criteria, status, created_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, NULL)`,
    [id, params.session_id, params.message_id, params.source, params.teaching_decision,
     params.target_syndrome_id ?? null, params.target_dimension ?? null,
     params.task_type, params.task_description, params.difficulty,
     stringifyJson(params.evaluation_criteria), now],
  );
  return id;
}

/** 获取 session 的所有 active suggestion */
export async function getActiveSuggestions(sessionId: string): Promise<TeacherSuggestion[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TeacherSuggestionRow>(
    `SELECT * FROM teacher_suggestion WHERE session_id = ? AND status = 'active' ORDER BY created_at DESC`,
    [sessionId],
  );
  return rows.map(rowToSuggestion);
}

/** 获取 session 的所有 suggestion（含 resolved） */
export async function getAllSuggestions(sessionId: string): Promise<TeacherSuggestion[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TeacherSuggestionRow>(
    `SELECT * FROM teacher_suggestion WHERE session_id = ? ORDER BY created_at DESC`,
    [sessionId],
  );
  return rows.map(rowToSuggestion);
}

/** 标记 suggestion 为 resolved */
export async function resolveSuggestion(id: string): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  await db.runAsync(
    `UPDATE teacher_suggestion SET status = 'resolved', resolved_at = ? WHERE id = ? AND status = 'active'`,
    [now, id],
  );
}

/** 行 → 业务对象（parse JSON 字段） */
function rowToSuggestion(row: TeacherSuggestionRow): TeacherSuggestion {
  return {
    ...row,
    evaluation_criteria: JSON.parse(row.evaluation_criteria || '[]'),
  };
}
```

### 步骤 6：新建 src/db/dao/__tests__/teacher-suggestion-dao.test.ts

参考 diagnosis-dao.test.ts 的 mock 模式。覆盖：
1. insert 成功返回 id
2. insert 后 getActiveSuggestions 能查到
3. FIFO 淘汰：第 4 个 insert 时最旧的被 resolved
4. resolveSuggestion 后 status 变 resolved + resolved_at 非空
5. getActiveSuggestions 只返回 active
6. getAllSuggestions 返回含 resolved
7. evaluation_criteria JSON 序列化/反序列化
8. target_syndrome_id null（Editor 分支）
9. target_dimension null（Diagnosis 分支）

### 步骤 7：修改 src/services/teacher-service.ts

在 callTeacherStream 返回值中新增 suggestionId 字段：

```typescript
export interface TeacherStreamResult {
  displayContent: string;
  teacher: TeacherResult | null;
  suggestionId: string | null;  // 新增：写入 DB 后的 suggestion id，null 表示未入库
}
```

在 callTeacherStream 中，校验通过后，如果 teaching_decision 是 guide/train 且有 training_task，调用 insertTeacherSuggestion。**但 callTeacherStream 不知道 sessionId/messageId**——需要调用方传入。

**修改方案**：TeacherInput 增加 sessionId/messageId 字段：

```typescript
export type TeacherInput =
  | { source: 'editor'; editorResult: EditorResult; chapterContent: string; sessionId: string; messageId: string }
  | { source: 'diagnosis'; diagnosis: TeacherDiagnosisInput; chapterContent: string; sessionId: string; messageId: string };
```

在 callTeacherStream 校验通过后：
```typescript
let suggestionId: string | null = null;
const teacherData = validation.data;
if ((teacherData.teaching_decision === 'guide' || teacherData.teaching_decision === 'train') && teacherData.training_task) {
  try {
    suggestionId = await insertTeacherSuggestion({
      session_id: input.sessionId,
      message_id: input.messageId,
      source: input.source,
      teaching_decision: teacherData.teaching_decision,
      target_syndrome_id: teacherData.training_task.target_syndrome_id ?? null,
      target_dimension: teacherData.training_task.target_dimension ?? null,
      task_type: teacherData.training_task.task_type,
      task_description: teacherData.training_task.task_description,
      difficulty: teacherData.training_task.difficulty,
      evaluation_criteria: teacherData.training_task.evaluation_criteria,
    });
    if (__DEV__) {
      console.log('[callTeacherStream] suggestion 写入 DB, id:', suggestionId);
    }
  } catch (e) {
    if (__DEV__) console.warn('[callTeacherStream] suggestion 写入 DB 失败, 不影响输出', e);
  }
}

return { displayContent, teacher: teacherData, suggestionId };
```

**降级**：DB 写入失败不影响 Teacher 输出（suggestionId = null + DEV warn）。

所有 return 路径都需加 `suggestionId: null`（解析失败/校验失败/catch 降级）。

### 步骤 8：修改 src/services/chat-service.ts

在 Editor 分支和 Diagnosis 分支的 callTeacherStream 调用中，传入 sessionId 和 messageId。

**问题**：callTeacherStream 在 addMessage 之前调用（流式展示），此时还没有 messageId。

**解决方案**：先 addMessage（Editor/Diagnosis 部分），拿到 messageId，再调 Teacher（Teacher 输出追加到 message 或单独 message）。

但批 5 的设计是 Teacher 输出追加流式 + 合并到 combinedContent + 一次 addMessage。

**调整时序**（批 6a）：
- Editor 分支：Editor 完成 → addMessage(editorResult.displayContent) 拿 messageId → 调 Teacher（传 sessionId/messageId）→ Teacher 输出追加流式 → updateMessage 追加 Teacher 部分（或新增一条 message）

实际上，更简单的方案：**Teacher 输出单独 addMessage**，而非合并。这样：
- Editor/Diagnosis 的 message 先 addMessage 拿 messageId
- Teacher 调用时传入该 messageId
- Teacher 输出单独 addMessage（作为对原 message 的补充）

但这改变了批 5 的"合并到 combinedContent"设计。

**保守方案**（不改批 5 时序）：在 callTeacherStream 中不写 DB，改为在 chat-service 中 Teacher 完成后写 DB（此时有 messageId）。

修改 chat-service 的 Teacher 调用点：
```typescript
// Editor 分支
const editorMessageId = await addMessage(sessionId, 'assistant', editorResult.displayContent);
// ... 调 Teacher（不传 messageId，Teacher 不写 DB）
if (teacherResult && teacherResult.training_task) {
  try {
    const suggestionId = await insertTeacherSuggestion({
      session_id: sessionId,
      message_id: editorMessageId,
      source: 'editor',
      teaching_decision: teacherResult.teaching_decision,
      ...
    });
    // 如果 Teacher 输出要追加到 message，updateMessage
    if (teacherDisplayContent) {
      await updateMessage(editorMessageId, editorResult.displayContent + '\n\n' + teacherDisplayContent);
    }
  } catch (e) { ... }
}
```

**决策**：采用保守方案——DB 写入逻辑放 chat-service（不在 teacher-service 中），teacher-service 保持不变（不传 sessionId/messageId）。

这样 teacher-service.ts 不需要修改（批 6a 文件清单减少 1 个）。

**修正批 6a 文件清单**：
- 新建（2 文件）：teacher-suggestion-dao.ts + 测试
- 修改（4 文件）：schema.ts / migrations.ts / db.ts / chat-service.ts
- 不修改：teacher-service.ts（DB 写入逻辑放 chat-service）

### 步骤 8（修正）：修改 src/services/chat-service.ts

在 Editor 分支和 Diagnosis 分支，Teacher 完成后写入 DB：

```typescript
import { insertTeacherSuggestion } from '../db/dao/teacher-suggestion-dao';

// Editor 分支（Teacher 完成后）
if (teacherResult && (teacherResult.teaching_decision === 'guide' || teacherResult.teaching_decision === 'train') && teacherResult.training_task) {
  try {
    await insertTeacherSuggestion({
      session_id: sessionId,
      message_id: messageId,  // addMessage 后拿到的
      source: 'editor',
      teaching_decision: teacherResult.teaching_decision,
      target_syndrome_id: teacherResult.training_task.target_syndrome_id ?? null,
      target_dimension: teacherResult.training_task.target_dimension ?? null,
      task_type: teacherResult.training_task.task_type,
      task_description: teacherResult.training_task.task_description,
      difficulty: teacherResult.training_task.difficulty,
      evaluation_criteria: teacherResult.training_task.evaluation_criteria,
    });
    if (__DEV__) console.log('[TeacherGate] suggestion 写入 DB');
  } catch (e) {
    if (__DEV__) console.warn('[TeacherGate] suggestion 写入 DB 失败', e);
  }
}
```

Diagnosis 分支同理，source 改为 'diagnosis'。

**注意**：messageId 在 addMessage(combinedContent) 后才有。但 Teacher 调用在 addMessage 之前（流式展示）。

**时序矛盾**：Teacher 流式展示在 addMessage 之前，但 DB 写入需要 messageId。

**解决方案**：调整时序——先 addMessage（Editor/Diagnosis 部分），拿 messageId，再调 Teacher（流式追加），Teacher 完成后 updateMessage（追加 Teacher 部分）+ insertTeacherSuggestion。

但这需要 addMessage 后能 updateMessage。检查是否有 updateMessage DAO。

如果没有 updateMessage，则采用另一方案：Teacher 完成后单独 addMessage（Teacher 部分），用该 messageId 关联 suggestion。

**最简方案**（不改批 5 流式逻辑）：
1. Editor/Diagnosis 完成 → addMessage(combinedContent) 拿 messageId
2. Teacher 完成后（此时 combinedContent 已含 Teacher 部分，messageId 已有）
3. 用 messageId 写入 teacher_suggestion

但这要求 Teacher 调用在 addMessage 之前（流式），addMessage 在 Teacher 完成后（合并），DB 写入在 addMessage 后。

**实际批 5 时序**（chat-service Editor 分支）：
```
callEditorStream → callTeacherStream（流式追加）→ 合并 combinedContent → addMessage(combinedContent) → onComplete
```

批 6a 在 addMessage 后加 DB 写入：
```
... → addMessage(combinedContent) 拿 messageId → insertTeacherSuggestion(sessionId, messageId, ...) → onComplete
```

这是可行的！messageId 在 addMessage 时返回，DB 写入在 addMessage 之后。

### 步骤 9：文档同步

修改 `dev-docs/architecture.md`，在数据模型部分新增 teacher_suggestion 表说明。

### 步骤 10：四闸验证

1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/db/schema.ts src/db/migrations.ts src/types/db.ts src/db/dao/teacher-suggestion-dao.ts src/db/dao/__tests__/teacher-suggestion-dao.test.ts src/services/chat-service.ts` — 0 problems
3. `npx.cmd jest src/db/dao/__tests__/teacher-suggestion-dao.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 11：生成完成报告

## 四、验收标准（批 6a）

- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增 DAO 测试）
- [ ] 现有 1490 测试零回归
- [ ] schema.ts 新增 teacher_suggestion 表 DDL
- [ ] migrations.ts 新增 v8 migration
- [ ] db.ts 新增 TeacherSuggestionRow + TeacherSuggestion 类型
- [ ] teacher-suggestion-dao.ts 导出 insert/getActive/getAll/resolve 函数
- [ ] FIFO 淘汰：同 session active 数 >= 3 时最旧的自动 resolved
- [ ] evaluation_criteria JSON 序列化/反序列化正确
- [ ] chat-service Editor 分支 Teacher 完成后写入 DB
- [ ] chat-service Diagnosis 分支 Teacher 完成后写入 DB
- [ ] 只有 guide/train 档位写入 DB（encourage/defer 不入库）
- [ ] DB 写入失败不影响 Teacher 输出（降级 + DEV warn）
- [ ] architecture.md 同步 teacher_suggestion 表说明
- [ ] 不修改 teacher.ts / teacher-parser.ts / teacher-validator.ts / teacher-service.ts / reviewer-* / editor-* / diagnosis-*

## 五、关键约束（铁律）

1. **严格限制在批 6a 文件清单范围内**
2. **DB schema 变更必须同步 schema.ts + migrations.ts + db.ts**（硬约束）
3. **DB 写入失败不影响 Teacher 输出**（降级 + DEV warn）
4. **只有 guide/train 档位写入 DB**（encourage/defer 不入库）
5. **二态 active/resolved**（用户决策，不加 skipped/expired）
6. **FIFO 淘汰**（同 session active 数 >= 3 时最旧的自动 resolved）
7. **不修改 teacher-service.ts**（DB 写入逻辑放 chat-service）
8. **不创建文档文件**（*.md，除 architecture.md 同步）
9. **代码注释用中文**
10. **用 npx.cmd 而非 npx**

## 六、主对话验收指令

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：schema.ts ↔ migrations.ts ↔ db.ts 字段集一致
3. **零回归验证**：现有 1490 测试全通过
4. **FIFO 淘汰验证**：DAO 测试覆盖
5. **guide/train 过滤验证**：encourage/defer 不入库
6. **降级验证**：DB 写入失败不影响 Teacher 输出
7. **生成验收报告**

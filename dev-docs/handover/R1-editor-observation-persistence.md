# R1：Editor Observation 持久化

> 类型：关键任务（新建 3 文件 + 修改 5 文件，含 DB schema 变更）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 前置：P4-008 批 6a 已完成（teacher_suggestion 表 + DAO 模式可参考）
> 来源：P4-001~008 代码评审报告 R1 高优先级风险点

## 一、任务背景

### 1.1 问题

P4-007/008 三层架构接入后，Editor observation（叙事层 9 维度观察）仅在内存中使用：
- [chat-service.ts:392](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts#L392) 注释"observation 暂不入库，仅 DEV log"
- Teacher 触发条件（`pronounced >= 1 || against >= 2`）依赖 observation 的 `pronouncedCount` / `againstCount`
- **后果**：Teacher 触发后无法事后审计"为什么触发/为什么没触发"，无法回溯阈值校准数据

### 1.2 目标

新建 `editor_observation` 表，在 Editor 完成后**总是写入**（即使 Teacher 未触发），并记录触发判断中间状态（pronounced_count / against_count / teacher_triggered）。

### 1.3 设计决策（用户已确认）

| 决策点 | 选择 | 理由 |
|---|---|---|
| 触发中间状态记录 | 只记录计数和触发标志（pronounced_count/against_count/teacher_triggered） | 足够审计，不存阈值快照（避免冗余） |
| DAO 函数范围 | 完整 DAO（8+ 函数） | 与 diagnosis-dao 模式一致 |
| 写入时机 | 总是写入（Editor 返回 observation 后立即写入） | 便于审计"为什么没触发" |
| schema 位置 | 两处都加（SCHEMA_V1 + migrations v9） | 延续 teacher_suggestion 现状（R2 统一问题留待后续） |

## 二、文件清单（严格限制）

### 新建（3 文件）
1. `src/db/dao/editor-observation-dao.ts` — DAO（insert + get + list + count）
2. `src/db/dao/__tests__/editor-observation-dao.test.ts` — DAO 测试
3. `dev-docs/handover/R1-editor-observation-persistence.md` — 本交接文档（已存在，执行对话不改）

### 修改（5 文件）
4. `src/db/schema.ts` — 新增 editor_observation 表 DDL（第 13 张表，注：teacher_suggestion 是第 12 张）
5. `src/db/migrations.ts` — 新增 v9 migration
6. `src/types/db.ts` — 新增 EditorObservationRow / PersistedEditorObservation 类型
7. `src/services/chat-service.ts` — Editor 完成后调用 DAO 写入 observation
8. `src/services/chat-service.test.ts` — 补充 observation 持久化测试（≥ 3 用例）

**不修改**：editor-service.ts / editor-parser.ts / editor-validator.ts / teacher-* / reviewer-* / diagnosis-* / teacher-suggestion-dao.ts / schema.ts 中其他表定义

**文档同步**：`dev-docs/architecture.md` + `PRD-V2.1-数据模型规格.md` 同步 editor_observation 表（表数 13→14）

## 三、执行对话指令

### 步骤 1：只读审计（必做，不改代码）

读以下文件理解现状和模式：
- `src/db/schema.ts`（表 DDL 模式，重点看 teacher_suggestion 表行 102-120）
- `src/db/migrations.ts`（migration 模式，重点看 v8 行 94-118 + TARGET_VERSION 行 122）
- `src/db/dao/teacher-suggestion-dao.ts`（DAO 模式：getDb/uuid/nowSec/stringifyJson 用法、CRUD、FIFO 淘汰）
- `src/db/dao/__tests__/teacher-suggestion-dao.test.ts`（DAO 测试模式：mock getDb）
- `src/db/dao/diagnosis-dao.ts` 行 1-80（commitDiagnosis 事务模式 + target_ref 解析）
- `src/db/dao/reference-dao.ts` 行 174+（getPrimaryReference 函数签名）
- `src/types/db.ts` 行 170-198（ActiveProblem + TeacherSuggestionRow 类型模式）
- `src/services/chat-service.ts` 行 340-430（Editor 分支接入点 + Teacher 触发判断 + suggestion 写入）
- `src/services/editor-validator.ts`（EditorResult 类型 + EditorObservation 类型）
- `src/db/index.ts`（getDb/uuid/nowSec/stringifyJson 导出）

### 步骤 2：修改 src/db/schema.ts

在 teacher_suggestion 表 DDL 后（行 120 附近）新增 editor_observation 表：

```sql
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
```

**同步更新 schema.ts 头部注释**：表数 12→13（注：teacher_suggestion 是第 12 张，editor_observation 是第 13 张，attached_files 在 migration v5 中建，总表数 14）

### 步骤 3：修改 src/db/migrations.ts

在 v8 后新增 v9：

```typescript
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
```

### 步骤 4：修改 src/types/db.ts

在 TeacherSuggestion 类型后新增：

```typescript
// ---------- 13. editor_observation ----------
/** editor_observation 表原始行（JSON 字段为字符串） */
export interface EditorObservationRow {
  id: string;
  session_id: string;
  message_id: string;
  possible_intent: string;
  intent_confidence: 'low' | 'moderate' | 'high';
  observations: string;        // JSON EditorObservation[]
  overall_impression: string;
  strengths: string;           // JSON string[]
  teacher_triggered: number;   // 0 或 1
  pronounced_count: number;
  against_count: number;
  target_ref_type: 'manuscript' | 'chapter' | null;
  target_ref_id: string | null;
  timestamp: number;
  created_at: number;
}

/** 反序列化后的 Editor observation 持久化记录（业务层用） */
export interface PersistedEditorObservation {
  id: string;
  session_id: string;
  message_id: string;
  possible_intent: string;
  intent_confidence: 'low' | 'moderate' | 'high';
  observations: EditorObservation[];  // 从 src/services/editor-validator 导入
  overall_impression: string;
  strengths: string[];
  teacher_triggered: boolean;
  pronounced_count: number;
  against_count: number;
  target_ref_type: 'manuscript' | 'chapter' | null;
  target_ref_id: string | null;
  timestamp: number;
  created_at: number;
}
```

**注意**：`EditorObservation` 类型从 `src/services/editor-validator.ts` 导入。如果 `types/db.ts` 不应依赖 `services/`，可在 `types/db.ts` 内重新定义一个等价类型（参考 DiagnosisResult 中 Syndrome 的处理方式）。

### 步骤 5：新建 src/db/dao/editor-observation-dao.ts

参考 `teacher-suggestion-dao.ts` + `diagnosis-dao.ts` 模式。导出：

```typescript
import { getDb, uuid, nowSec, stringifyJson } from '../index';
import { getPrimaryReference } from './reference-dao';
import type { EditorObservationRow, PersistedEditorObservation, RefType } from '../../types/db';
import type { EditorResult, EditorObservation } from '../../services/editor-validator';

/**
 * 插入一条 editor_observation。
 * 同一 (session_id, message_id) 已存在时用 INSERT OR REPLACE 覆盖。
 *
 * @param params.editorResult Editor 校验通过的结果
 * @param params.teacher_triggered Teacher 是否被触发（0/1）
 * @param params.pronounced_count pronounced visibility 维度数
 * @param params.against_count against alignment 维度数
 * @param params.target_ref_type 可选，缺省时从 session 主引用解析
 * @param params.target_ref_id 可选，缺省时从 session 主引用解析
 * @returns 插入的 observation id
 */
export async function insertEditorObservation(params: {
  session_id: string;
  message_id: string;
  editorResult: EditorResult;
  teacher_triggered: boolean;
  pronounced_count: number;
  against_count: number;
  target_ref_type?: RefType | null;
  target_ref_id?: string | null;
}): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();

  // 解析 target_ref（缺省时从 session 主引用取）
  let targetType: RefType | null = params.target_ref_type ?? null;
  let targetId: string | null = params.target_ref_id ?? null;
  if (!targetType || !targetId) {
    const primary = await getPrimaryReference(params.session_id);
    targetType = primary?.ref_type ?? null;
    targetId = primary?.ref_id ?? null;
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO editor_observation
       (id, session_id, message_id, possible_intent, intent_confidence,
        observations, overall_impression, strengths,
        teacher_triggered, pronounced_count, against_count,
        target_ref_type, target_ref_id, timestamp, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, params.session_id, params.message_id,
      params.editorResult.possible_intent,
      params.editorResult.intent_confidence,
      stringifyJson(params.editorResult.observations),
      params.editorResult.overall_impression,
      stringifyJson(params.editorResult.strengths),
      params.teacher_triggered ? 1 : 0,
      params.pronounced_count,
      params.against_count,
      targetType, targetId, now, now,
    ],
  );
  return id;
}

/** 获取 session 的最近 N 条 observation（默认 20） */
export async function getRecentObservations(
  sessionId: string,
  limit = 20,
): Promise<PersistedEditorObservation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE session_id = ? ORDER BY timestamp DESC LIMIT ?`,
    [sessionId, limit],
  );
  return rows.map(rowToObservation);
}

/** 获取 session 的全部 observation（含时间正序，用于审计） */
export async function getAllObservations(
  sessionId: string,
): Promise<PersistedEditorObservation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE session_id = ? ORDER BY timestamp ASC`,
    [sessionId],
  );
  return rows.map(rowToObservation);
}

/** 根据 message_id 获取单条 observation */
export async function getObservationByMessage(
  messageId: string,
): Promise<PersistedEditorObservation | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE message_id = ? LIMIT 1`,
    [messageId],
  );
  return row ? rowToObservation(row) : null;
}

/** 根据 id 获取单条 observation */
export async function getObservationById(
  id: string,
): Promise<PersistedEditorObservation | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE id = ? LIMIT 1`,
    [id],
  );
  return row ? rowToObservation(row) : null;
}

/** 按 target_ref 聚合查询（用于成长页按书/章聚合） */
export async function getObservationsByTarget(
  refType: RefType,
  refId: string,
  limit = 50,
): Promise<PersistedEditorObservation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation
     WHERE target_ref_type = ? AND target_ref_id = ?
     ORDER BY timestamp DESC LIMIT ?`,
    [refType, refId, limit],
  );
  return rows.map(rowToObservation);
}

/** 统计 session 的 observation 总数 */
export async function countObservations(sessionId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM editor_observation WHERE session_id = ?`,
    [sessionId],
  );
  return row?.count ?? 0;
}

/** 统计 session 中 Teacher 触发的 observation 数 */
export async function countTriggeredObservations(sessionId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM editor_observation
     WHERE session_id = ? AND teacher_triggered = 1`,
    [sessionId],
  );
  return row?.count ?? 0;
}

/** 删除 session 的所有 observation（级联删除由 FK 处理，此函数仅作显式清理用） */
export async function deleteObservationsBySession(sessionId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `DELETE FROM editor_observation WHERE session_id = ?`,
    [sessionId],
  );
}

/** 行 → 业务对象（parse JSON 字段） */
function rowToObservation(row: EditorObservationRow): PersistedEditorObservation {
  return {
    id: row.id,
    session_id: row.session_id,
    message_id: row.message_id,
    possible_intent: row.possible_intent,
    intent_confidence: row.intent_confidence,
    observations: JSON.parse(row.observations || '[]'),
    overall_impression: row.overall_impression,
    strengths: JSON.parse(row.strengths || '[]'),
    teacher_triggered: row.teacher_triggered === 1,
    pronounced_count: row.pronounced_count,
    against_count: row.against_count,
    target_ref_type: row.target_ref_type,
    target_ref_id: row.target_ref_id,
    timestamp: row.timestamp,
    created_at: row.created_at,
  };
}
```

**函数清单（9 个，满足"完整 DAO 8+"要求）**：
1. `insertEditorObservation`
2. `getRecentObservations`
3. `getAllObservations`
4. `getObservationByMessage`
5. `getObservationById`
6. `getObservationsByTarget`
7. `countObservations`
8. `countTriggeredObservations`
9. `deleteObservationsBySession`

### 步骤 6：新建 src/db/dao/__tests__/editor-observation-dao.test.ts

参考 `teacher-suggestion-dao.test.ts` 的 mock 模式。覆盖：
1. insert 成功返回 id
2. insert 后 getObservationByMessage 能查到
3. INSERT OR REPLACE 覆盖同 (session_id, message_id)
4. observations JSON 序列化/反序列化（含 evidence 数组）
5. strengths JSON 序列化/反序列化
6. teacher_triggered = true 时存为 1，反查为 true
7. teacher_triggered = false 时存为 0，反查为 false
8. pronounced_count / against_count 正确存取
9. target_ref 缺省时从 getPrimaryReference 解析（mock getPrimaryReference）
10. target_ref 显式传入时不调 getPrimaryReference
11. getRecentObservations 按 timestamp DESC 排序 + limit 生效
12. getAllObservations 按 timestamp ASC 排序
13. getObservationsByTarget 按 target_ref 过滤
14. countObservations 返回正确总数
15. countTriggeredObservations 只统计 teacher_triggered=1
16. deleteObservationsBySession 删除后 count 为 0
17. rowToObservation 的 JSON parse 降级（空字符串 → 空数组）

### 步骤 7：修改 src/services/chat-service.ts

#### 7.1 新增 import

```typescript
import { insertEditorObservation } from '../db/dao/editor-observation-dao';
```

#### 7.2 修改 Editor 分支（行 340-430 附近）

**当前逻辑**（行 344-398）：
```typescript
const editorResult = await callEditorStream(chapterContent, callbacks.onStream, options.abortSignal);

// P4-008 批 5：Editor observation 满足条件时触发 Teacher
let teacherDisplayContent = '';
let teacherResult = null;
if (editorResult.observation && shouldTriggerTeacherForEditor(editorResult.observation)) {
  // ... 调 Teacher ...
}

const combinedContent = editorResult.displayContent + (teacherDisplayContent ? '\n\n' + teacherDisplayContent : '');

if (combinedContent.trim()) {
  const messageId = await addMessage(sessionId, 'assistant', combinedContent);
  // observation 暂不入库（批 2 不做 DB schema 变更），仅 DEV log
  if (editorResult.observation && __DEV__) {
    console.log('[EditorGate] 观察到', editorResult.observation.observations.length, '个维度');
  }
  // ... Teacher suggestion 写入 ...
}
```

**修改后逻辑**：
```typescript
const editorResult = await callEditorStream(chapterContent, callbacks.onStream, options.abortSignal);

// P4-008 批 5：Editor observation 满足条件时触发 Teacher
let teacherDisplayContent = '';
let teacherResult = null;
let teacherTriggered = false;
let pronouncedCount = 0;
let againstCount = 0;

if (editorResult.observation) {
  pronouncedCount = editorResult.observation.observations.filter(
    (o) => o.observation_visibility === 'pronounced',
  ).length;
  againstCount = editorResult.observation.observations.filter(
    (o) => o.intent_alignment === 'against',
  ).length;
  teacherTriggered = shouldTriggerTeacherForEditor(editorResult.observation);

  if (teacherTriggered) {
    try {
      const teacherStream = await callTeacherStream(
        { source: 'editor', editorResult: editorResult.observation, chapterContent },
        callbacks.onStream,
        options.abortSignal,
      );
      teacherDisplayContent = teacherStream.displayContent;
      teacherResult = teacherStream.teacher;
      // ... DEV log 不变 ...
    } catch (e) {
      if (__DEV__) console.warn('[TeacherGate] Teacher 失败, 不影响 Editor 输出', e);
    }
  }
}

const combinedContent = editorResult.displayContent + (teacherDisplayContent ? '\n\n' + teacherDisplayContent : '');

if (combinedContent.trim()) {
  const messageId = await addMessage(sessionId, 'assistant', combinedContent);

  // R1：Editor observation 持久化（总是写入，即使 Teacher 未触发，便于审计阈值）
  if (editorResult.observation) {
    try {
      await insertEditorObservation({
        session_id: sessionId,
        message_id: messageId,
        editorResult: editorResult.observation,
        teacher_triggered: teacherTriggered,
        pronounced_count: pronouncedCount,
        against_count: againstCount,
      });
      if (__DEV__) {
        console.log('[EditorGate] observation 写入 DB, teacher_triggered:', teacherTriggered);
      }
    } catch (e) {
      if (__DEV__) console.warn('[EditorGate] observation 写入 DB 失败, 不影响输出', e);
    }
  }

  // ... Teacher suggestion 写入逻辑不变 ...
}
```

**关键改动点**：
1. 把 `pronouncedCount` / `againstCount` 计算从 `shouldTriggerTeacherForEditor` 内部提到外部（因为要存 DB）
2. 新增 `teacherTriggered` 变量记录是否触发
3. addMessage 拿到 messageId 后，调用 `insertEditorObservation` 写入
4. **降级**：DB 写入失败不影响 Editor/Teacher 输出（DEV warn + 跳过）

#### 7.3 可选优化：抽取 shouldTriggerTeacherForEditor 的计数逻辑

**当前**：`shouldTriggerTeacherForEditor` 内部计算 pronouncedCount/againstCount 后只返回 boolean。

**建议**：新增辅助函数返回计数 + 触发标志，避免外部重复计算：

```typescript
interface EditorTriggerAnalysis {
  triggered: boolean;
  pronouncedCount: number;
  againstCount: number;
}

function analyzeEditorTrigger(observation: EditorResult): EditorTriggerAnalysis {
  const pronouncedCount = observation.observations.filter(
    (o) => o.observation_visibility === 'pronounced',
  ).length;
  const againstCount = observation.observations.filter(
    (o) => o.intent_alignment === 'against',
  ).length;
  return {
    triggered: pronouncedCount >= TEACHER_GATE.EDITOR_PRONOUNCED_THRESHOLD ||
               againstCount >= TEACHER_GATE.EDITOR_AGAINST_THRESHOLD,
    pronouncedCount,
    againstCount,
  };
}
```

**执行对话可自行决定**：是否新增此辅助函数。如果新增，保留 `shouldTriggerTeacherForEditor` 作为对外 API（内部调 `analyzeEditorTrigger`）；如果不新增，在 chat-service 调用点重复计算即可（可接受）。

### 步骤 8：修改 src/services/chat-service.test.ts

补充 ≥ 3 个 observation 持久化测试：

1. **Editor 返回 observation → 调 insertEditorObservation**：mock callEditorStream 返回有效 observation，验证 insertEditorObservation 被调用且 teacher_triggered 正确
2. **Editor observation 持久化失败降级**：mock insertEditorObservation 抛错，验证 Editor/Teacher 输出不受影响
3. **Teacher 未触发时 observation 仍写入**（teacher_triggered=false）：mock callEditorStream 返回全 subtle observation，验证 insertEditorObservation 仍被调用且 teacher_triggered=false

### 步骤 9：四闸验证

依次运行（用 npx.cmd）：
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/db/dao/editor-observation-dao.ts src/db/dao/__tests__/editor-observation-dao.test.ts src/db/schema.ts src/db/migrations.ts src/types/db.ts src/services/chat-service.ts src/services/chat-service.test.ts` — 0 problems
3. `npx.cmd jest src/db/dao/__tests__/editor-observation-dao.test.ts --silent` — 全通过
4. `npx.cmd jest src/services/chat-service.test.ts --silent` — 全通过
5. `npx.cmd jest --silent` — 全量全通过（零回归）
6. `node scripts/check-doc-sync.js` — 通过（表数 13→14）

### 步骤 10：文档同步

- `dev-docs/architecture.md`：新增 editor_observation 表说明
- `PRD-V2.1-数据模型规格.md`：新增 §11.6 editor_observation 表完整 SQL + 字段说明，表数 13→14

### 步骤 11：生成完成报告

逐项对照验收标准验证。

## 四、验收标准

### 4.1 四闸
- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增 DAO 测试 + chat-service 测试）
- [ ] 现有 1530 测试零回归
- [ ] 文档同步通过（表数 13→14）

### 4.2 DAO
- [ ] editor-observation-dao 导出 9 个函数（insert/getRecent/getAll/getByMessage/getById/getByTarget/count/countTriggered/deleteBySession）
- [ ] insert 使用 INSERT OR REPLACE（同 session+message 覆盖）
- [ ] observations/strengths JSON 序列化/反序列化正确
- [ ] teacher_triggered 正确存为 0/1，反查为 boolean
- [ ] pronounced_count/against_count 正确存取
- [ ] target_ref 缺省时从 getPrimaryReference 解析
- [ ] target_ref 显式传入时不调 getPrimaryReference
- [ ] rowToObservation 的 JSON parse 降级（空字符串 → 空数组）
- [ ] DAO 失败不 crash（降级到调用方处理）

### 4.3 chat-service 接入
- [ ] Editor 返回 observation 后总是调用 insertEditorObservation（即使 Teacher 未触发）
- [ ] teacher_triggered 字段正确反映 shouldTriggerTeacherForEditor 结果
- [ ] pronounced_count/against_count 正确计算
- [ ] DB 写入失败降级（DEV warn + 不影响 Editor/Teacher 输出）
- [ ] 不修改 editor-service.ts / editor-parser.ts / editor-validator.ts

### 4.4 schema/migrations
- [ ] schema.ts 新增 editor_observation 表 DDL（第 13 张表）
- [ ] migrations.ts 新增 v9 migration
- [ ] schema.ts 头部注释表数更新
- [ ] SCHEMA_V1 与 v9 migration 字段定义一致

### 4.5 类型
- [ ] types/db.ts 新增 EditorObservationRow / PersistedEditorObservation 类型
- [ ] PersistedEditorObservation.observations 类型为 EditorObservation[]（反序列化后）
- [ ] PersistedEditorObservation.teacher_triggered 类型为 boolean

### 4.6 文档
- [ ] architecture.md 新增 editor_observation 表说明
- [ ] PRD-V2.1 新增 §11.6 editor_observation 表（表数 13→14）
- [ ] PRD 字段定义与 schema.ts 一致

## 五、关键约束（铁律）

1. **严格限制在文件清单范围内**（3 新 + 5 改）
2. **不修改 editor-service.ts / editor-parser.ts / editor-validator.ts**
3. **不修改 teacher-* / reviewer-* / diagnosis-***
4. **不修改 teacher-suggestion-dao.ts**（observation 与 suggestion 是正交表）
5. **DB 写入失败不影响 Editor/Teacher 已有输出**（降级：DEV warn + 跳过）
6. **总是写入**（即使 Teacher 未触发，也要写入 observation + teacher_triggered=false）
7. **不创建文档文件**（*.md），除本交接文档外（architecture.md / PRD 是修改不是创建）
8. **代码注释用中文**
9. **用 npx.cmd 而非 npx**
10. **DAO 遵循 teacher-suggestion-dao 模式**：getDb/uuid/nowSec/stringifyJson、纯函数不 throw、降级返回
11. **测试覆盖 ≥ 17 用例**（DAO 测试）+ ≥ 3 用例（chat-service 测试）
12. **schema.ts 和 migrations.ts 两处都加**（延续 teacher_suggestion 现状，R2 统一问题留待后续）

## 六、主对话验收指令

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：对照文件清单，确认未超范围
3. **零回归验证**：现有 1530 测试全通过
4. **DAO 函数清单核对**：9 个函数全部导出
5. **接入点核对**：chat-service.ts 中 insertEditorObservation 调用位置正确（addMessage 后）
6. **降级验证**：mock DB 失败时 Editor/Teacher 输出不受影响
7. **审计能力验证**：observation 写入后，可通过 getRecentObservations / countTriggeredObservations 查询历史触发数据
8. **类型一致性**：PersistedEditorObservation 与 EditorResult 字段对齐

## 七、风险点

1. **types/db.ts 依赖 services/editor-validator**：如果项目分层约束不允许 types/ 依赖 services/，需在 types/db.ts 内重新定义 EditorObservation 等价类型。执行对话需审查现有 types/db.ts 是否已从 services/ 导入类型（如 DiagnosisResult 中的 Syndrome 处理方式）。

2. **chat-service.ts 行数继续增长**：当前 830 行，R1 新增约 30 行。R4（chat-service 拆分）留待后续。

3. **Editor observation 体积**：单条 observation 含 9 维度，JSON 序列化后约 2-4 KB。按每 session 100 条估算约 200-400 KB，SQLite 可承受。如需压缩，可在 DAO 层加 gzip，但当前不必要。

4. **INSERT OR REPLACE 语义**：同 (session_id, message_id) 会覆盖。如果 Editor 被重试（同一 message_id 多次调用），后写的 observation 覆盖先写的。这是期望行为（保留最新）。

## 八、参考位置

| 内容 | 路径 |
|---|---|
| teacher_suggestion 表 DDL | `src/db/schema.ts` 行 102-120 |
| teacher_suggestion DAO | `src/db/dao/teacher-suggestion-dao.ts` |
| teacher_suggestion DAO 测试 | `src/db/dao/__tests__/teacher-suggestion-dao.test.ts` |
| diagnosis_dao 事务模式 | `src/db/dao/diagnosis-dao.ts` 行 1-80 |
| getPrimaryReference | `src/db/dao/reference-dao.ts` 行 174+ |
| EditorResult 类型 | `src/services/editor-validator.ts` 行 72-78 |
| EditorObservation 类型 | `src/services/editor-validator.ts` 行 62-70 |
| chat-service 接入点 | `src/services/chat-service.ts` 行 340-430 |
| TEACHER_GATE 配置 | `src/config/shared-constants.ts` |
| 项目宪法 | `AGENTS.md` |

# Teacher Agent 设计规范 v1

> 定位：三层架构（Reviewer → Editor/Diagnosis → **Teacher**）的第三层
> 状态：设计阶段（待用户确认后工程化）
> 前置：批 1+2+3 已完成（Reviewer + Editor + Diagnosis 工程化并接入主流程）

## 一、问题背景

### 1.1 现状

三层架构的前两层已工程化：
- **Reviewer**（审稿门控）：判 PASS/FAIL
- **Editor**（叙事层观察）：PASS 时输出 `[YS_EDITOR]` 观察
- **Diagnosis**（技术层诊断）：FAIL 时输出 `[YS_DIAGNOSIS]` 症候

**教学层仍是"软触发"模式**：30+ 个教学 skills（teaching-strategy / training-templates / coaching-actions / training-loop / training-evaluation / beginner-path / ...）由 `buildSystemPromptV2` 根据 phase+attitude 注入 system prompt，LLM 自主选用。这是经过多轮迭代的成熟体系，不应重写。

### 1.2 矛盾

三层架构引入后，前两层是"硬路由"（代码决定调哪个 LLM），但教学层仍是"软触发"（LLM 自主教学）。存在两个断层：

1. **Editor 输出未驱动教学**：Editor observation（叙事层观察）目前仅 DEV log，不进入下一轮教学决策
2. **Diagnosis 输出与教学层割裂**：Diagnosis syndromes 写入 DB，但教学层 skills 在 system prompt 中并不知道本轮诊断了什么（除非 LLM 从对话历史推断）

### 1.3 Teacher Agent 的角色

**不是替代现有教学层 skills**，而是作为三层架构的第三层入口：
- 接收 Editor observation 或 Diagnosis syndromes 作为结构化输入
- 根据输入选择性地注入相关教学 skills（如命中 P003 → 注入 training-templates 的 P003 模板）
- 输出针对性教学方案 + 训练任务卡片
- 与现有 skill 装载系统**共存**：现有 skills 仍是知识库，Teacher 是"前置路由器"

## 二、触发模式三方案（已决策：方案 A）

### 方案 A：代码层条件触发（推荐）

**机制**：Editor/Diagnosis 完成后，代码根据规则决定是否调 Teacher LLM
- Editor 分支：`observations.some(o => o.observation_visibility === 'pronounced')` 或 `observations.filter(o => o.intent_alignment === 'against').length >= 2`
- Diagnosis 分支：`syndromes.some(s => s.severity === 'L2' || s.severity === 'L3')` 或 `syndromes.length >= 3`
- **前置失败保护**：Editor/Diagnosis LLM 调用失败或解析失败时，不触发 Teacher（详见第八章风险"前置失败"）

> 注：severity 用枚举检查（`=== 'L2' || === 'L3'`）而非字典序（`>= 'L2'`），避免未来新增 L4 时语义歧义。

**优点**：可控、可灰度、成本可预测、规则可测试
**缺点**：规则需维护，可能漏判边界情况
**适合**：保守演进，与 Reviewer 门控模式一致

### 方案 B：LLM 输出 needs_teacher flag

**机制**：Editor/Diagnosis 在输出末尾附 `needs_teacher: boolean`，代码根据 flag 决定
- Editor 输出加字段：`needs_teacher: boolean`
- Diagnosis 输出加字段：`needs_teacher: boolean`

**优点**：与 Reviewer 的 needs_editor 模式一致，LLM 自主判断更灵活
**缺点**：需改 Editor/Diagnosis 输出 schema（动已验收的 validator），增加 LLM 输出复杂度
**适合**：模式统一性优先

### 方案 C：总是触发 + LLM 自主决定教学内容

**机制**：Editor/Diagnosis 完成后总是调 Teacher，Teacher LLM 根据输入自主决定教学深度（可输出"无需教学"）

**优点**：最简单，无规则维护
**缺点**：成本高（每次都调 LLM），可能过度教学
**适合**：教学覆盖率优先

### 推荐：方案 A

理由：
1. 与 Reviewer 门控模式一致（代码层规则触发）
2. 不动已验收的 Editor/Diagnosis schema
3. 成本可控，可灰度
4. 规则可测试，符合"防假完成"铁律

## 三、输入格式

### 3.1 Editor 分支输入

```json
{
  "source": "editor",
  "editor_result": {
    "possible_intent": "作者可能想...",
    "observations": [
      {
        "dimension": "character_agency",
        "phenomenon": "现象描述",
        "evidence": ["原文片段"],
        "reader_impact": "读者可能...",
        "observation_visibility": "moderate",
        "intent_alignment": "against"
      }
    ],
    "strengths": ["优点1", "优点2"]
  }
}
```

### 3.2 Diagnosis 分支输入

```json
{
  "source": "diagnosis",
  "diagnosis_result": {
    "syndromes": [
      {
        "syndrome_id": "P003",
        "name": "情绪标签化",
        "severity": "L2",
        "evidence": ["原文片段"],
        "explanation": "为什么是问题"
      }
    ],
    "suggested_actions": ["A001"],
    "confidence": 0.85,
    "feedback_summary": "总体诊断摘要"
  }
}
```

### 3.3 上下文输入（两分支共用）

- `teaching_state`：当前阶段（P0-P4）+ 态度档位（doubao/yuesheng/sensei）+ N 阶段（可选）
  - **P0-P4**：五阶段教学状态机（P0_ENGAGE 引导 / P1_WORLD 世界观 / P2_PRACTICE_LOOP 练习循环 / P3_TRAINING 训练 / P4_REVIEW 复盘）
  - **N 阶段**：零基础教学路径（N0_ENGAGE 接触 / N1_ELEMENTS 元素 / N2_SCENE 场景 / N3_DIAGNOSE 诊断 / N4_INDEPENDENT 独立），与 P 系正交，仅当学员处于零基础路径时有效。详见 [beginner-path.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts) 和 [phase-mapper.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/phase-mapper.ts)
- `student_profile`：学员画像（跨会话症候聚合 + 教学历史）
- `chapter_meta`：章节元信息（标题/字数/类型）

## 四、输出格式

### 4.1 [YS_TEACHER] JSON 结构

```
[YS_TEACHER]
{
  "teaching_decision": "encourage | guide | train | defer",
  "teaching_reason": "为什么选这个教学动作",
  "natural_language": "给学员的自然语言反馈（含态度档位话术）",
  "training_task": {                      // 可选：encourage/defer 时省略，guide/train 时必填
    "target_syndrome_id": "P003 | null",  // Diagnosis 分支填症候 ID；Editor 分支填 null
    "target_dimension": "character_agency | null",  // Editor 分支填观察维度；Diagnosis 分支填 null
    "task_type": "rewrite | analyze | compare | generate",
    "task_description": "具体任务描述",
    "difficulty": "easy | medium | hard",
    "evaluation_criteria": ["评估标准1", "评估标准2"]
  }
}
[/YS_TEACHER]
```

> 注：`next_step_hint` 字段已移出 JSON。如需内部调试信息，由 Teacher service 在 LLM 调用后单独 DEV log，不污染结构化输出 schema。

### 4.2 teaching_decision 四档

| decision | 触发条件 | 行为 | training_task |
|---|---|---|---|
| encourage | Editor 观察 visibility 全 subtle + 无 against | 鼓励+强化优点，不布置任务 | 省略 |
| guide | Editor 观察 moderate + 部分 against | 引导性提问，轻量任务 | 必填 |
| train | Diagnosis 命中 L2+ 症候 | 针对性训练任务（rewrite/analyze/compare/generate）| 必填 |
| defer | 文本太短/学员在 N0/状态不适合教学 | 延后教学，仅自然语言反馈 | 省略 |

### 4.3 training_task 字段说明（仅 guide/train 档位）

- **target_syndrome_id**：Diagnosis 分支填症候 ID；Editor 分支填 null
- **target_dimension**：Editor 分支填观察维度；Diagnosis 分支填 null
- **task_type**：四类训练任务
  - `rewrite`：重写指定片段
  - `analyze`：分析范例文本
  - `compare`：对比好差写法
  - `generate`：生成新片段
- **evaluation_criteria**：训练评估标准（供下一轮训练评估用）

## 五、与现有教学层 skills 的重构整合策略

### 5.1 核心原则

**不重写 skills，不删除内容**。Teacher Agent 作为"前置路由器"，根据 Editor/Diagnosis 输出**选择性注入**相关 skills 片段。

### 5.2 三类整合

> **关键前提**：Teacher LLM 是**独立调用**，使用**独立 system prompt**，**不复用 buildSystemPromptV2**。因此 Teacher service 注入的 skills 与主对话 buildSystemPromptV2 注入的 skills 是两套独立注入，分别给两个不同的 LLM 调用，**不会重复**。这与 Editor service 的模式一致（Editor 用 editorContent 独立 system prompt，不调 buildSystemPromptV2）。

#### 类型 1：全量注入（Teacher LLM 自主选用）

以下 skills 的内容由 Teacher LLM 自主选用，Teacher prompt 中引用：
- `teaching-strategy`（轨道B四种方式：苏格拉底/镜像/认知冲突/直接告知）
- `coaching-actions`（A001-A011 教学动作）
- `coaching-rhythm`（教练对话节奏）
- `attitude-*`（态度档位话术）

**实现**：Teacher service 根据当前 attitude + phase，注入对应 skills 到 Teacher 的独立 system prompt。不与主对话的 buildSystemPromptV2 共享。

#### 类型 2：按需检索注入（ID 匹配注入）

以下 skills 内容大，不应全量注入，按 Editor/Diagnosis 输出**按需检索**：
- `training-templates`（11[^1] 症候×3 级难度，全量太大）→ 命中 P003 时只注入 P003 模板
- `genre-guide`（体裁专项指南）→ 按文本类型注入对应段落
- `technique-library`（技法库）→ 按目标症候注入对应技法

[^1]: 症候总数 11 为当前 P003-P013 范围，后续可能调整，以 [skill-ids.ts](file:///d:/teacher/yuesheng-android/src/config/skill-ids.ts) 的 SYNDROME_IDS 为准。

**实现**：Teacher service 内置检索逻辑（批 4 先做简单 ID 匹配，批 7 升级，见第六章批 7 演进路径）。**fallback 策略**：检索不到对应 ID 时注入空（不阻塞 Teacher 调用），DEV warn 记录未命中 ID。

#### 类型 3：保持现状不动（不接入 Teacher）

以下 skills 继续由现有 skill 装载系统注入主对话，**不接入 Teacher**：
- `core-iron-triangle`（核心铁三角）
- `core-product-identity`（产品身份）
- `writing-anchors`（写作认知锚点）
- `phase-mapper`（N/P 阶段映射）
- `scenario-rules` / `validation-rules`（场景/验证规则）
- `beginner-path`（零基础路径）
- `training-loop` / `training-evaluation`（训练循环运行时——这些是执行层，不是决策层）
- `diagnosis-confirmation`（诊断确认机制）
- `advanced-phases`（高级阶段）

**理由**：这些是基础设施或执行层，与 Teacher 的"教学决策"职责正交。

### 5.3 重构边界

**本期不做**：
- 不删除任何现有 skills
- 不修改 skills 文件内容
- 不改 buildSystemPromptV2（主对话流仍用现有 skill 装载）
- 不动 training-loop / training-evaluation（训练执行层不变）

**本期只做**：
- 新建 teacher skill（教学决策规范）
- 新建 teacher-service（路由+检索+调用）
- 新建 teacher-parser / teacher-validator
- 接入 chat-service（Editor/Diagnosis 完成后条件触发）

## 六、工程化分批计划

### 批 4：Teacher Agent 核心工程化（本期）

**文件清单**：
1. `src/assets/skills/teacher.ts`（新建）— Teacher skill（教学决策规范 + JSON 输出格式）
2. `src/services/teacher-service.ts`（新建）— callTeacherStream 封装（含 skills 检索注入）
3. `src/services/teacher-parser.ts`（新建）— 解析 `[YS_TEACHER]` JSON
4. `src/services/teacher-validator.ts`（新建）— zod schema + 业务校验
5. `src/services/teacher-parser.test.ts`（新建）
6. `src/services/teacher-validator.test.ts`（新建）
7. `src/assets/skills/index.ts`（修改）— 注册 teacher skill
8. `src/config/shared-constants.ts`（修改）— 新增 `TEACHER_GATE.ENABLED`（默认 false）

**不做**：
- 不接入 chat-service（批 5 做）
- 不做 DB schema 变更
- 不动现有 skills

**批 4 验收标准**：
- tsc 0 errors / ESLint 0 problems / Jest 全通过（含新增 teacher 测试）
- teacher skill content token 数 ≤ 1500（与 editor-observation 同量级）
- teacher-parser 测试覆盖：无标记/有效解析/markdown 包裹/缺结束标记/JSON 无效/字段不足/pending marker（≥ 10 用例）
- teacher-validator 测试覆盖：schema 校验/teaching_decision 四档/training_task 可选性/字段类型（≥ 15 用例）
- 现有 1425+ 测试零回归
- `TEACHER_GATE.ENABLED` 默认 false（不影响现有流程）
- **灰度策略**：批 4 不接入主流程，仅单元测试验证；批 5 接入后 `TEACHER_GATE.ENABLED` 默认 false，__DEV__ 模式手动开启实测，稳定后再灰度全量
- **回滚条件**：Teacher 调用失败率 > 10% / Teacher 解析失败率 > 5% / 用户反馈教学过度 → 关闭 `TEACHER_GATE.ENABLED`
- **性能阈值**（批 5 接入后监控）：Teacher LLM 调用 P95 延迟 ≤ 8s（与 Editor 同量级）；单次 Teacher 调用 token ≤ 3000（system prompt + user prompt + 输出）

### 批 5：Teacher 接入主流程

**文件清单**：
1. `src/services/chat-service.ts`（修改）— Editor/Diagnosis 完成后条件触发 Teacher
2. `src/services/chat-service.test.ts`（修改）— 补充 Teacher 路由测试

**触发规则**（方案 A）[^2]：
- Editor 分支：`observations.some(o => o.observation_visibility === 'pronounced')` 或 `observations.filter(o => o.intent_alignment === 'against').length >= 2`
- Diagnosis 分支：`syndromes.some(s => s.severity === 'L2' || s.severity === 'L3')` 或 `syndromes.length >= 3`
- **前置失败保护**：Editor observation 为 null 或 Diagnosis syndromes 为空时不触发

[^2]: 触发阈值（pronounced/2 个 against/L2+/3 个症候）为经验初值，待批 5 灰度后用实际数据校准。

**降级**：Teacher 失败 → 不影响 Editor/Diagnosis 已有输出，仅 DEV warn

### 批 6（后续）：训练任务卡片持久化 + 训练循环接入

- DB schema 变更：新表或复用 active_problem（取决于第七章持久化方案评审结果）
- Teacher 输出的 training_task 写入 DB
- 接入 training-loop 执行训练
- 接入 training-evaluation 评估训练结果
- **临时卡片迁移**：批 4+5 的临时卡片（message content JSON）是否回填到正式表，需在批 6 设计时决策

### 批 7（后续）：skills 检索升级

**演进路径**（三阶段）：
1. **批 4（当前）**：简单 ID 匹配（in-memory map）——命中 P003 直接 map.get('P003') 取模板，O(1)
2. **批 7a**：结构化规则检索——training-templates 内部按 (症候 ID + 难度) 二级索引；genre-guide 按类型字段过滤
3. **批 7b（可选）**：向量检索——若结构化规则覆盖不足（如"角色动机缺失"无法精确 ID 匹配），引入 embedding 相似度检索，需评估向量库引入成本

**批 7 决策点**（批 6 完成后评估）：
- 结构化规则检索的命中率是否够？（批 5 灰度数据）
- 是否需要跨 skill 联合检索？（如同时命中 P003 + 武侠类型）
- 向量检索的 ROI 是否合理？（引入向量库 vs 提升的召回率）

## 七、持久化方案分析（待上级 AI 评审）

> **TL;DR**：本章详列 4 个持久化方案的 DB schema 代码和优缺点对比。**如果只想看核心问题，直接跳到 [7.5 待上级 AI 评审的问题](#75-待上级-ai-评审的问题)**。7.2-7.4 是支撑细节（现有 schema 现状 + 各方案 SQL/DAO/migration 代码 + 对比表）。

### 7.1 矛盾说明

用户选择"直接生成训练任务卡片"。训练任务卡片通常需要持久化驱动训练循环，但是否在本期（批 4+5）就做 DB 变更存疑。本章列出所有持久化方案的详细代码情况，供上级 AI 评审。

### 7.2 现有 DB schema 详细代码情况

#### 7.2.1 active_problem 表（schema.ts 行 88-100）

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

**特点**：
- 症候导向：`syndrome_id` 必填，唯一索引 `(session_id, syndrome_id)`
- 状态机：`active` → `resolved`（二态，无 pending/skipped）
- 写入方：`commitDiagnosis`（diagnosis-dao.ts 行 101-111）UPSERT
- 解决方：`resolveSyndromesBatch`（diagnosis-dao.ts 行 219-232）批量 UPDATE

#### 7.2.2 messages 表 + message_type（schema.ts 行 47-53 + migration v3）

```sql
-- 基础表（schema.ts）
CREATE TABLE IF NOT EXISTS messages (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
  content    TEXT NOT NULL,
  timestamp  INTEGER NOT NULL DEFAULT (unixepoch())
);

-- migration v3
ALTER TABLE messages ADD COLUMN message_type TEXT DEFAULT 'chat';
CREATE INDEX IF NOT EXISTS idx_messages_type ON messages(message_type);
```

**db.ts 中 MessageType 枚举**：
```typescript
export type MessageType =
  | 'chat'              // 普通对话消息
  | 'phase_upgrade'     // 阶段升级卡片
  | 'partial_agreement' // 部分认同卡片
  | 'phase_summary'     // 阶段总结卡片
  | 'diagnosis_failed'  // 诊断失败卡片
  | 'diagnosis_result'  // 诊断结果卡片
  | 'practice_task'     // 练习任务卡片
  | 'reference_change'; // 引用变更卡片
```

**特点**：
- `message_type` 已有 `'practice_task'` 枚举值，但**当前代码库中无任何地方写入此类型**（Grep 确认）
- message_type 是可选字段（`?`），默认 'chat'
- content 是 TEXT，可存 JSON

#### 7.2.3 diagnosis_results 表（schema.ts 行 56+）

记录诊断结果，关联 message_id。Teacher 输出如果持久化，可参考此模式（关联 message_id）。

#### 7.2.4 training-loop.ts / training-evaluation.ts（skills，非执行代码）

Grep 确认：这两个 skill 文件**不直接引用 active_problem 或 practice_task**。它们是注入 system prompt 的知识库，LLM 自主选用。训练循环的执行逻辑实际上分散在 chat-service + diagnosis-service 中，没有独立的"训练执行引擎"。

### 7.3 持久化方案详细分析

#### 方案 A：分期——批 6 才持久化（原计划）

**批 4**：Teacher 核心工程化（不持久化）
**批 5**：接入主流程（不持久化，临时卡片）
**批 6**：新表 `teacher_suggestion` + 持久化 + 状态追踪 + 训练循环接入

**批 4+5 的临时卡片处理**：
- Teacher 输出的 `training_task` 仅存 message content（JSON 字符串）
- message_type = 'practice_task'（复用现有枚举）
- 不写 active_problem，不追踪状态
- 下一轮对话不保留训练状态

**优点**：
- 保守、低风险，符合"分批验证"铁律
- 批 4+5 工作量小，快速验证三层联动
- 不动 schema，不影响现有用户

**缺点**：
- 临时卡片用户体验割裂（看到任务但系统不追踪）
- 两期间隔（批 4+5 到批 6）可能较长
- 训练闭环不完整

**适合**：优先验证三层架构路由正确性，持久化后置

---

#### 方案 B：提前——批 4 就做持久化

**批 4**：Teacher 核心 + 新表 `teacher_suggestion` + DAO + schema 变更 + migration + PRD 同步
**批 5**：接入主流程并写入 DB

**新表 teacher_suggestion 设计**：

```sql
CREATE TABLE IF NOT EXISTS teacher_suggestion (
  id                   TEXT PRIMARY KEY,
  session_id           TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  message_id           TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  source               TEXT NOT NULL CHECK(source IN ('editor','diagnosis')),
  teaching_decision    TEXT NOT NULL CHECK(teaching_decision IN ('encourage','guide','train','defer')),
  target_syndrome_id   TEXT DEFAULT NULL,     -- Diagnosis 分支填
  target_dimension     TEXT DEFAULT NULL,     -- Editor 分支填
  task_type            TEXT DEFAULT NULL CHECK(task_type IN ('rewrite','analyze','compare','generate')),
  task_description     TEXT NOT NULL,
  difficulty           TEXT DEFAULT NULL CHECK(difficulty IN ('easy','medium','hard')),
  evaluation_criteria  TEXT NOT NULL DEFAULT '[]',  -- JSON string[]
  status               TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','skipped','expired')),
  created_at           INTEGER NOT NULL DEFAULT (unixepoch()),
  completed_at         INTEGER DEFAULT NULL,
  expires_at           INTEGER DEFAULT NULL    -- 可选：过期自动清理
);
CREATE INDEX IF NOT EXISTS idx_teacher_suggestion_session ON teacher_suggestion(session_id, status);
CREATE INDEX IF NOT EXISTS idx_teacher_suggestion_syndrome ON teacher_suggestion(target_syndrome_id) WHERE target_syndrome_id IS NOT NULL;
```

**DAO 代码示例（teacher-suggestion-dao.ts）**：

```typescript
export interface TeacherSuggestionRow {
  id: string;
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'encourage' | 'guide' | 'train' | 'defer';
  target_syndrome_id: string | null;
  target_dimension: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate' | null;
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard' | null;
  evaluation_criteria: string; // JSON
  status: 'pending' | 'completed' | 'skipped' | 'expired';
  created_at: number;
  completed_at: number | null;
  expires_at: number | null;
}

export async function insertTeacherSuggestion(row: Omit<TeacherSuggestionRow, 'id' | 'created_at' | 'status' | 'completed_at'>): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  await db.runAsync(
    `INSERT INTO teacher_suggestion
       (id, session_id, message_id, source, teaching_decision,
        target_syndrome_id, target_dimension, task_type, task_description,
        difficulty, evaluation_criteria, status, created_at, completed_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, ?)`,
    [id, row.session_id, row.message_id, row.source, row.teaching_decision,
     row.target_syndrome_id, row.target_dimension, row.task_type, row.task_description,
     row.difficulty, row.evaluation_criteria, now, row.expires_at],
  );
  return id;
}

export async function updateSuggestionStatus(id: string, status: 'completed' | 'skipped' | 'expired'): Promise<void> {
  const db = await getDb();
  const completedAt = status === 'completed' ? nowSec() : null;
  await db.runAsync(
    `UPDATE teacher_suggestion SET status = ?, completed_at = ? WHERE id = ?`,
    [status, completedAt, id],
  );
}

export async function getPendingSuggestions(sessionId: string): Promise<TeacherSuggestionRow[]> {
  const db = await getDb();
  return db.getAllAsync<TeacherSuggestionRow>(
    `SELECT * FROM teacher_suggestion WHERE session_id = ? AND status = 'pending' ORDER BY created_at DESC`,
    [sessionId],
  );
}
```

**migration 代码**：

```typescript
// migrations.ts 新增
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
        teaching_decision    TEXT NOT NULL CHECK(teaching_decision IN ('encourage','guide','train','defer')),
        target_syndrome_id   TEXT DEFAULT NULL,
        target_dimension     TEXT DEFAULT NULL,
        task_type            TEXT DEFAULT NULL CHECK(task_type IN ('rewrite','analyze','compare','generate')),
        task_description     TEXT NOT NULL,
        difficulty           TEXT DEFAULT NULL CHECK(difficulty IN ('easy','medium','hard')),
        evaluation_criteria  TEXT NOT NULL DEFAULT '[]',
        status               TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','skipped','expired')),
        created_at           INTEGER NOT NULL DEFAULT (unixepoch()),
        completed_at         INTEGER DEFAULT NULL,
        expires_at           INTEGER DEFAULT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_teacher_suggestion_session ON teacher_suggestion(session_id, status);
      CREATE INDEX IF NOT EXISTS idx_teacher_suggestion_syndrome ON teacher_suggestion(target_syndrome_id) WHERE target_syndrome_id IS NOT NULL;
    `);
  },
},
```

**优点**：
- 一次性完成持久化，训练闭环完整
- 状态机四态（pending/completed/skipped/expired）支持完整生命周期
- Editor 和 Diagnosis 两分支统一表

**缺点**：
- 批 4 工作量大幅增加（schema + migration + DAO + PRD 同步）
- 需更新 PRD 文档（schema.ts 和 migrations.ts 字段集对齐，硬约束）
- 状态机引入复杂度（pending 任务过期处理、completed 任务追踪）
- 训练循环接入（training-loop skill 如何读取 pending suggestion）需额外设计

**适合**：追求完整训练闭环，可接受批 4 工作量增加

---

#### 方案 C：折中——批 5 复用 active_problem（仅 Diagnosis 分支）

**批 4**：Teacher 核心工程化（不持久化）
**批 5**：接入主流程 + Diagnosis 分支复用 active_problem 持久化，Editor 分支临时展示
**批 6**：新表统一两分支

**批 5 的复用逻辑**：

Diagnosis 分支 Teacher 输出 `target_syndrome_id` 非 null 时，利用 active_problem 表：
- commitDiagnosis 已经写入了 active_problem（Diagnosis 阶段）
- Teacher 不重复写入 active_problem
- Teacher 的 training_task 存入 message content（message_type='practice_task'）
- message 关联的 active_problem 通过 (session_id, syndrome_id) 隐式关联

**问题**：
- active_problem 没有任务描述字段，无法存 task_description / task_type / evaluation_criteria
- 需要在 message content 中存 JSON，前端解析渲染
- Editor 分支无 syndrome_id，无法用 active_problem

**优点**：
- Diagnosis 分支早闭环（批 5）
- 不改 schema（复用现有表）
- Editor 分支等批 6

**缺点**：
- 两分支不对称（Diagnosis 持久化，Editor 临时）
- 任务详情存在 message content 是反模式（content 应是展示文本）
- active_problem 的 status 只有 active/resolved，无 pending/skipped，无法表达训练任务状态
- 批 6 仍需新表统一，重复工作

**适合**：优先 Diagnosis 闭环，接受两分支不对称

---

#### 方案 D：先讨论持久化设计，再决定分批

不预先决定分批，先完成持久化的详细设计（表结构/状态机/与 training-loop 关系/与 active_problem 关系），再根据设计复杂度决定分批。

**需讨论的设计问题**：
1. teacher_suggestion 与 active_problem 的关系：独立表 / 合并 / 关联？
2. 状态机：pending/completed/skipped/expired 四态是否够？需要 reactivate 吗？
3. 训练循环接入：training-loop skill 如何感知 pending suggestion？
4. 过期策略：未完成的 suggestion 如何处理？
5. 多 suggestion 共存：一个 session 可能有多个 pending suggestion 吗？
6. 与 FSRS 调度的关系：训练完成的 suggestion 是否进入 FSRS 复习？

**优点**：设计充分，避免返工
**缺点**：延迟工程化，三层架构落地推迟

**适合**：设计严谨性优先

### 7.4 各方案对比

| 维度 | 方案 A（分期）| 方案 B（提前）| 方案 C（折中）| 方案 D（先讨论）|
|---|---|---|---|---|
| 批 4 工作量 | 小 | 大 | 小 | 无（纯设计）|
| 训练闭环 | 批 6 才完整 | 批 5 完整 | Diagnosis 批 5 / Editor 批 6 | 待定 |
| schema 变更 | 批 6 | 批 4 | 无（批 6）| 待定 |
| 风险 | 低 | 中 | 中 | 低 |
| 两分支一致性 | 统一临时 → 统一持久 | 统一持久 | 不对称 | 待定 |
| 用户体验 | 割裂（批 4+5）| 完整 | Diagnosis 完整 / Editor 割裂 | 待定 |

### 7.5 待上级 AI 评审的问题

1. **训练任务卡片的本质**：是"建议"（可忽略）还是"任务"（需完成）？这决定状态机设计
2. **与 active_problem 的关系**：Teacher suggestion 是 active_problem 的下钻（针对某症候的训练任务），还是独立实体？
3. **Editor 分支的训练任务**：Editor 观察的是"维度"不是"症候"，训练任务如何与 active_problem（症候导向）关联？
4. **状态机复杂度**：四态（pending/completed/skipped/expired）是否过度设计？二态（active/resolved）是否够？
5. **多 suggestion 共存**：一个 session 同时有多个 pending 训练任务是否合理？如何防止任务堆积？
6. **与现有 training-loop skill 的关系**：training-loop 是知识库（注入 prompt），Teacher suggestion 是数据（存 DB），两者如何协作？

## 八、风险评估

| 风险 | 等级 | 缓解 |
|---|---|---|
| Teacher 输出过度教学（每次都布置任务） | 中 | teaching_decision 含 'encourage'/'defer' 档位，prompt 强调"不总是训练" |
| skills 检索注入 token 超限 | 中 | 批 4 只注入 1-2 个 skills 片段，监控 token；批 7 升级检索 |
| 与现有 skill 装载系统冲突 | 低 | Teacher 用独立 system prompt，不调 buildSystemPromptV2（与 Editor 模式一致）|
| Teacher 失败影响主流程 | 低 | 降级策略：Teacher 失败不影响 Editor/Diagnosis 已有输出 |
| 持久化方案选择错误导致返工 | 中 | 先经上级 AI 评审再决定（见第七章）|
| **前置失败（Editor/Diagnosis 失败）误触发 Teacher** | 中 | 触发规则显式检查前置输出存在性：Editor observation 为 null 或 Diagnosis syndromes 为空时不触发（见第二章方案 A）|
| **Teacher 与 Editor/Diagnosis 输出顺序竞争** | 中 | Teacher 是 Editor/Diagnosis **完成后**的串行调用（非并发），不存在流式标签竞争。Teacher 的 `[YS_TEACHER]` 在独立 LLM 调用中产出，与 `[YS_EDITOR]`/`[YS_DIAGNOSIS]` 物理隔离 |
| **批 4 临时卡片 → 批 6 正式表的迁移** | 中 | 批 4+5 临时卡片存 message content（JSON 字符串），批 6 新表 teacher_suggestion 上线时需写迁移脚本回填历史 pending 卡片；或明确"批 6 前的卡片不回填，仅新卡片入表"——需在批 6 设计时决策 |
| **skills 检索 fallback** | 低 | 检索不到对应 ID 时注入空（不阻塞），DEV warn 记录未命中 ID（见 5.2 类型 2）|
| **Teacher LLM 模型选择** | 中 | 批 4 默认复用 Editor/Diagnosis 同款模型（deepseek-chat）验证链路；批 5 灰度后评估是否换更轻模型（教学决策相对模式化，可能用 deepseek-chat 即可，无需更贵模型）|
| **`[YS_TEACHER]` 与现有标签正则冲突** | 低 | parser 用 `[YS_TEACHER]...[/YS_TEACHER]` 闭合标签匹配，natural_language 中若含 `[YS_` 前缀词（如"[YS 开头的引文"）不会误判——闭合标签要求成对出现，且 Teacher parser 只在 Teacher LLM 输出中解析，不与其他 parser 混用 |

## 九、已决策项

1. **触发模式**：✅ 方案 A（代码层条件触发）
   - Editor 分支：`observations.some(o => o.observation_visibility === 'pronounced')` 或 `observations.filter(o => o.intent_alignment === 'against').length >= 2`
   - Diagnosis 分支：`syndromes.some(s => s.severity === 'L2' || s.severity === 'L3')` 或 `syndromes.length >= 3`
2. **持久化方案**：✅ 方案 A（分期）——批 4+5 不持久化（临时卡片存 message content），批 6 新表 teacher_suggestion + 持久化 + 训练循环接入
   - 理由：批 4 工作量最小化，先跑通 Teacher LLM 三层联动；active_problem 是症候导向硬约束，Editor 分支无 syndrome_id 不对称；practice_task 枚举当前无人用，临时卡片风险可控

## 十、待上级 AI 评审项（含用户倾向）

1. **teaching_decision 四档**（encourage/guide/train/defer）是否合理？
   - 用户倾向：合理，不动
2. **training_task 字段**（target_syndrome_id/target_dimension/task_type/task_description/difficulty/evaluation_criteria）是否完整？
   - 用户倾向：够用
3. **teacher_suggestion 表结构**（方案 B）是否合理？字段是否够？状态机四态是否过度设计？
   - 用户倾向：字段没问题，但四态过度，**建议先用二态（active/resolved）跑通再加 skipped/expired**
4. **与 active_problem 的关系**：独立表 / 合并 / 关联？
   - 用户倾向：独立表，别合并。active_problem 是"症候级"，teacher_suggestion 是"任务级"，颗粒度不同
5. **与现有 training-loop skill 的关系**：training-loop 是知识库（注入 prompt），Teacher suggestion 是数据（存 DB），两者如何协作？
6. **多 suggestion 共存**：一个 session 同时有多个 pending 训练任务是否合理？如何防止任务堆积？
   - 用户倾向：限制同 session 同时 pending 数量（如最多 3 个），防堆积
7. **批 4 文件清单**是否需要调整？（批 4 已完成，此条关闭）

## 十一、下一步

1. ✅ 持久化方案已决策（方案 A 分期）
2. ⏳ 用户将本文档交上级 AI 评审（第十章）
3. 批 4 已完成（Teacher 核心工程化）
4. 批 5：Teacher 接入主流程（Editor/Diagnosis 完成后条件触发 Teacher，不持久化）
5. 批 6：新表 teacher_suggestion + 持久化 + 训练循环接入（状态机用二态 active/resolved）
6. 批 7：skills 检索升级

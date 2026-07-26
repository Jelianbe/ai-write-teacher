# DESIGN-002 B1 完成报告

> **任务 ID**：DESIGN-002-B1
> **任务名称**：AI 输出 `suggested_beginner_level` + `suggested_phase` 落库实现
> **执行日期**：2026-07-26
> **执行模式**：双对话机制（执行对话 + 主对话验收）
> **基于**：DESIGN-002 范围审计报告 + 用户决策（Q1=A 分批、Q2=A AI 输出、Q3=A 一并修复 P 系）
> **状态**：已完成（待主对话验收）

---

## 一、任务执行摘要

本任务接通 N0-N4 + P0-P4 阶段迁移写入链路。审计发现 DB-FIX-001 虽修复了 `beginner_level` 列存储层，但**写入链路完全缺失**：`updateBeginnerLevel` 在生产路径从未被调用，`diagnosis-parser.ts:133` 解析的 `suggested_phase` 也被解析后丢弃。整个阶段迁移机制在生产中**完全失效**。

本批次（批次 1）目标：**接通写入链路**。AI 输出 `suggested_beginner_level` 和 `suggested_phase` → parser 解析 → validator 校验 → chat-service 调用 `updateBeginnerLevel` / `updatePhase` 落库。

- **修改文件数**：7 个（与交接文档一致）
- **新增测试用例**：12 个（3 validator schema + 2 validator 映射 + 3 parser 解析 + 4 chat-service 落库）
- **四闸验证**：tsc / eslint / jest 全部通过
- **铁律遵守**：未修改 phase-mapper 决策矩阵实现、未修改 training-evaluator、未修改 schema/migrations、未修改 N0-N2 单元完成标志判定、未实现迁移合法性校验（属批次 3）

---

## 二、修改文件清单

| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 1 | `src/types/db.ts` | 修改 | `DiagnosisResult` 接口新增 `suggested_beginner_level?: BeginnerLevel` 字段 |
| 2 | `src/services/diagnosis-validator.ts` | 修改 | 新增 `VALID_BEGINNER_LEVELS` 常量 + `DiagnosisSchema` 新增 zod 字段 + `validateDiagnosisOutput` 映射 + 导入 `BeginnerLevel` 类型 |
| 3 | `src/services/diagnosis-parser.ts` | 修改 | 新增 `VALID_BEGINNER_LEVELS` 常量 + `validateDiagnosis` 新增解析逻辑 + 返回值新增字段 + 导入 `BeginnerLevel` 类型 |
| 4 | `src/services/chat-service.ts` | 修改 | line 617 后插入 `updatePhase` / `updateBeginnerLevel` 调用（独立 try/catch） + 扩展 import |
| 5 | `src/assets/skills/teaching-strategy.ts` | 修改 | JSON 字段说明新增 `suggested_beginner_level` 字段文档 |
| 6 | `src/services/diagnosis-validator.test.ts` | 修改 | 新增 5 个测试用例（3 schema 校验 + 2 映射） |
| 7 | `src/services/diagnosis-parser.test.ts` | 修改 | 新增 3 个测试用例（合法值/非法值/缺失） |
| 8 | `src/services/chat-service.test.ts` | 修改 | 扩展 mock + 新增 4 个测试用例（落库调用断言） |

**文件总数**：8 个（交接文档预估 6-7 个，实际 8 个——测试文件拆为 3 个，符合交接文档"视测试文件组织而定"的说明）。

---

## 三、修改详情

### 3.1 types/db.ts — DiagnosisResult 接口扩展

**修改**：在 `suggested_phase` 字段后新增 `suggested_beginner_level` 字段（line 153-158）。

```typescript
  /** LLM 结构化输出建议的阶段，用于驱动状态机迁移（PRD 决定 3） */
  suggested_phase?: TeachingPhase;
  /**
   * LLM 结构化输出建议的零基础教学路径阶段（N0-N4）。
   * 用于驱动 beginner_level 写入（DESIGN-002 B1）。
   * 仅在 N0-N2 阶段由 AI 输出；N3+ 阶段由 P 系 suggested_phase 驱动。
   */
  suggested_beginner_level?: BeginnerLevel;
```

**设计说明**：字段可选（`?`），与 `suggested_phase` 风格一致。注释明确"仅在 N0-N2 阶段由 AI 输出"为批次 2 prompt 修改预留接口。

### 3.2 diagnosis-validator.ts — zod schema 扩展

**修改 1**：导入 `BeginnerLevel` 类型（line 2）

**修改 2**：新增 `VALID_BEGINNER_LEVELS` 常量（line 8）

**修改 3**：`DiagnosisSchema` 新增 `suggested_beginner_level` zod 字段（line 34）

```typescript
  suggested_phase: z.enum(VALID_PHASES as [string, ...string[]]).optional().nullable(),
  suggested_beginner_level: z.enum(VALID_BEGINNER_LEVELS as [string, ...string[]]).optional().nullable(),
  teaching_mode: z.enum(VALID_TEACHING_MODES as [string, ...string[]]).optional().nullable(),
```

**修改 4**：`validateDiagnosisOutput` 函数中 `diagnosis` 对象新增映射（line 170）

```typescript
      suggested_phase: (jsonValidation.data.suggested_phase as TeachingPhase) ?? undefined,
      suggested_beginner_level: (jsonValidation.data.suggested_beginner_level as BeginnerLevel) ?? undefined,
      teaching_mode: (jsonValidation.data.teaching_mode as TeachingMode) ?? undefined,
```

### 3.3 diagnosis-parser.ts — validateDiagnosis 函数扩展

**修改 1**：导入 `BeginnerLevel` 类型（line 1）

**修改 2**：新增 `VALID_BEGINNER_LEVELS` 常量（line 10）

**修改 3**：`validateDiagnosis` 函数新增 `suggested_beginner_level` 解析（line 140-146）

```typescript
  // DESIGN-002 B1: 解析 AI 输出的 suggested_beginner_level（N0-N4）
  // 仅做白名单校验，不做迁移合法性校验（属批次 3 phase-mapper-resolver 范畴）
  const suggested_beginner_level =
    typeof obj.suggested_beginner_level === 'string' &&
    VALID_BEGINNER_LEVELS.includes(obj.suggested_beginner_level as BeginnerLevel)
      ? (obj.suggested_beginner_level as BeginnerLevel)
      : undefined;
```

**修改 4**：返回值新增 `suggested_beginner_level` 字段（line 194）

### 3.4 chat-service.ts — 落库调用插入

**修改 1**：扩展 import（line 15）

```typescript
import { getTeachingState, persistAttitudeTx, updateSubphase, updatePhase, updateBeginnerLevel } from '../db/dao/teaching-state-dao';
```

**修改 2**：line 617 `commitDiagnosisWithHistory` 后插入落库调用（line 619-640）

```typescript
        // DESIGN-002 B1: 阶段迁移写入链路接通
        // - suggested_phase: P0-P4 阶段迁移（仅白名单校验，不做单向递进校验，属批次 3）
        // - suggested_beginner_level: N0-N4 零基础路径迁移（仅白名单校验，不做单向递进校验，属批次 3）
        // 两者独立写入，互不干扰；phase-mapper 决策矩阵的代码侧落地属批次 3 范畴
        if (diagnosis.suggested_phase) {
          try {
            await updatePhase(sessionId, diagnosis.suggested_phase);
          } catch (e) {
            if (__DEV__) {
              console.warn('[PhaseMigration] updatePhase 失败', e);
            }
          }
        }
        if (diagnosis.suggested_beginner_level) {
          try {
            await updateBeginnerLevel(sessionId, diagnosis.suggested_beginner_level);
          } catch (e) {
            if (__DEV__) {
              console.warn('[PhaseMigration] updateBeginnerLevel 失败', e);
            }
          }
        }
```

**设计说明**：
- 插入位置在 `commitDiagnosisWithHistory` 之后：确保诊断已提交、`autoCheckAndUnlock` 已执行（在 `commitDiagnosisWithHistory` 内部），基于完整状态做阶段迁移
- 独立 try/catch：阶段迁移失败不影响诊断提交（已 commit）和后续流程（message-card 插入等）
- 仅 `__DEV__` warn：生产环境静默失败，避免日志噪音
- 不做合法性校验：符合"批次 1 仅接通链路"的设计原则
- 不修改 `commitDiagnosisWithHistory` 内部：保持单一职责

### 3.5 teaching-strategy.ts — prompt 输出协议扩展

**修改**：在 `suggested_phase` 字段说明后新增 `suggested_beginner_level` 字段说明（line 241）

```
- suggested_beginner_level (string): **可选**。零基础教学路径阶段迁移建议。仅当学员处于 N0-N2 阶段且检测到推进信号时填（如 N0→N1 学员完成首个三句话练习；N1→N2 学员完成单元5段落形成；N2→N3 学员完成单元10完整小场景）。N3/N4 阶段不填此字段（由 suggested_phase 驱动 P 系迁移）。取值 N0_ENGAGE / N1_ELEMENTS / N2_SCENE / N3_DIAGNOSE / N4_INDEPENDENT。首次检测到零基础学员（学员说"从没写过"/"不知道怎么写"）时填 N0_ENGAGE 激活零基础路径。
```

**设计说明**：
- 字段说明遵循现有 `suggested_phase` 的格式：可选、何时填、取值范围
- 明确"N3/N4 阶段不填此字段"：避免 AI 在 N3+ 阶段输出冲突的 `suggested_beginner_level`
- 推进信号描述基于 `beginner-path.ts` 的单元完成标志：为批次 2 prompt 细化预留接口
- 不修改现有 `suggested_phase` 描述：仅新增字段

### 3.6 测试新增

**diagnosis-validator.test.ts**（5 个测试用例）：
- `accepts valid suggested_beginner_level` — 合法值 'N0_ENGAGE' 通过校验
- `rejects invalid suggested_beginner_level` — 非法值 'N5_INVALID' 校验失败
- `accepts undefined suggested_beginner_level` — 缺失字段时通过校验且 data 中为 undefined
- `maps suggested_beginner_level to diagnosis output` — validateDiagnosisOutput 正确映射
- `sets suggested_beginner_level to undefined when missing` — 缺失时映射为 undefined

**diagnosis-parser.test.ts**（3 个测试用例）：
- `accepts optional suggested_beginner_level when valid` — 合法值 'N0_ENGAGE' 解析正确
- `rejects invalid suggested_beginner_level` — 非法值 'N5_INVALID' 解析为 undefined
- `sets suggested_beginner_level to undefined when missing` — 缺失时返回 undefined

**chat-service.test.ts**（4 个测试用例 + mock 扩展）：
- 扩展 `jest.mock('../db/dao/teaching-state-dao')` 加入 `updatePhase` / `updateBeginnerLevel`
- 新增 import `updatePhase` / `updateBeginnerLevel` 和 mock 引用
- `diagnosis 含 suggested_phase 时调用 updatePhase` — 验证 P 系落库
- `diagnosis 含 suggested_beginner_level 时调用 updateBeginnerLevel` — 验证 N 系落库
- `diagnosis 不含阶段字段时不调用 updatePhase / updateBeginnerLevel` — 验证无副作用
- `updatePhase 失败时不影响后续流程（诊断已 commit）` — 验证降级策略

---

## 四、四闸验证结果

| 闸 | 标准 | 命令 | 结果 |
|---|---|---|---|
| TypeScript | 0 errors | `npx tsc --noEmit` | ✅ 通过（exit 0） |
| ESLint | 0 problems | `npx eslint src/ --max-warnings 0` | ✅ 通过（exit 0） |
| Jest | 全部通过 | `npx jest` | ✅ 通过（73 suites, 1478 tests） |
| 文档同步 | 完成报告已生成 | 人工检查 | ✅ 本报告 |

**Jest 测试数量变化**：
- 基线（批次 1 前）：73 suites / 1466 tests
- 批次 1 后：73 suites / 1478 tests
- 增加：12 个 test（5 validator + 3 parser + 4 chat-service），与新增测试用例数一致

**ESLint 说明**：输出中的 `[boundaries][warning]: Detected legacy selector syntax` 是 eslint-plugin-boundaries 插件自身的配置层提示（v5→v6 迁移），非源代码 warning/error，不影响 `--max-warnings 0` 闸门。

---

## 五、验收标准核对

### 5.1 功能验收（交接文档 §4.1）

| # | 验收项 | 真源验证结果 |
|---|---|---|
| 1 | `DiagnosisResult.suggested_beginner_level` 字段已添加 | ✅ types/db.ts:158 命中 |
| 2 | `DiagnosisSchema` 含 `suggested_beginner_level` zod 校验 | ✅ diagnosis-validator.ts:34 命中 |
| 3 | `validateDiagnosis` 解析 `suggested_beginner_level` | ✅ diagnosis-parser.ts:142 命中 |
| 4 | chat-service 调用 `updatePhase` | ✅ chat-service.ts:625 命中（在 commitDiagnosisWithHistory 之后） |
| 5 | chat-service 调用 `updateBeginnerLevel` | ✅ chat-service.ts:634 命中（在 commitDiagnosisWithHistory 之后） |
| 6 | teaching-strategy.ts prompt 含 `suggested_beginner_level` 说明 | ✅ teaching-strategy.ts:241 命中 |
| 7 | `BeginnerLevel` 类型导入正确 | ✅ tsc 通过 |
| 8 | `updatePhase` / `updateBeginnerLevel` 从 teaching-state-dao 导入 | ✅ chat-service.ts:15 命中 |

### 5.2 禁止事项验收（交接文档 §1.4）

- ✅ 未修改 phase-mapper 决策矩阵代码侧实现
- ✅ 未修改 training-evaluator 状态接入
- ✅ 未修改 schema / migrations（DB-FIX-001 已完成存储层）
- ✅ 未修改 N0-N2 单元完成标志判定逻辑
- ✅ 未修改 prompt 中已有的 `suggested_phase` 描述（仅新增 `suggested_beginner_level` 描述）
- ✅ 未"顺手优化"其他代码
- ✅ 未修改 P2-v3 / SKILL-FIX-001 / DB-FIX-001 / CLEANUP-001/002/003 已完成文件
- ✅ 未用 `// @ts-ignore` 或 `as any` 绕过 tsc 错误

---

## 六、设计决策说明

### 6.1 不做迁移合法性校验

交接文档 §1.5 明确"批次 1 不做迁移合法性校验"。理由：
- 迁移合法性校验涉及 phase-mapper 决策矩阵（属批次 3）
- 本批次只接通链路，让 AI 输出能落库
- 后续批次 3 会实现 phase-mapper-resolver，在 `updatePhase` / `updateBeginnerLevel` 调用前加合法性校验

### 6.2 `suggested_phase` 和 `suggested_beginner_level` 独立写入

两个字段独立 if 判断 + 独立 try/catch。理由：
- 互不干扰：一个失败不影响另一个
- phase-mapper 决策矩阵的 N 系/P 系互斥规则属批次 3，本批次不实现
- 现阶段允许两者同时存在（如 AI 同时输出 `suggested_phase=P1_WORLD` 和 `suggested_beginner_level=N1_ELEMENTS`），批次 3 会加互斥校验

### 6.3 落库失败降级策略

`updatePhase` / `updateBeginnerLevel` 失败时：
- 仅 `__DEV__` warn
- 不影响后续流程（诊断已 commit，message-card 插入等继续执行）
- 理由：阶段迁移是"软状态"，失败不致命；下次诊断时 AI 可再次输出

### 6.4 测试 mock 策略调整

初版测试用空 `syndromes: []` 触发 `parseDiagnosis`，但 `parseDiagnosis` 严格要求 `syndromes` 是非空数组（`if (!Array.isArray(obj.syndromes)) return null;`）。修复为输出含有效占位症候的 `[YS_DIAGNOSIS]` JSON，让 `parseDiagnosis` 返回非 null，再由 mock 的 `validateDiagnosisOutput` 返回测试需要的 diagnosis 对象。

---

## 七、待主对话确认事项

1. **批次 2 启动时机**：本批次接通了写入链路，但 AI 尚未"知道"何时该输出 `suggested_beginner_level`（prompt 只在 teaching-strategy.ts 中描述了字段，未在 beginner-path.ts 中细化推进信号）。批次 2 应在 beginner-path.ts 中补充推进信号描述，让 AI 能正确判断 N0→N1→N2 的推进时机。

2. **端到端验证**：本批次仅单元测试验证。建议主对话在真机或集成测试环境中端到端验证：
   - AI 输出含 `suggested_beginner_level: "N0_ENGAGE"` 的诊断 → `teaching_state.beginner_level` 列被写入 'N0_ENGAGE'
   - 下一轮对话时 `chat-service.ts:176` 的 `isBeginner` 返回 true
   - `progress-service.ts:60` 的 `beginnerLevel` 返回 'N0_ENGAGE'

3. **phase-mapper 决策矩阵（批次 3）**：本批次未实现 N 系/P 系互斥规则。当前允许 AI 同时输出 `suggested_phase` 和 `suggested_beginner_level`，可能导致 N0-N2 阶段 P 系 phase 也被写入。批次 3 应实现 phase-mapper-resolver 加互斥校验。

---

## 八、提交信息

- **commit message**：`DESIGN-002-B1: wire up suggested_beginner_level and suggested_phase persistence`
- **添加方式**：精确 `git add <file1> <file2> ...`（未使用 `git add .` 或 `git add -A`）
- **添加文件**：
  - `src/types/db.ts`
  - `src/services/diagnosis-validator.ts`
  - `src/services/diagnosis-parser.ts`
  - `src/services/chat-service.ts`
  - `src/assets/skills/teaching-strategy.ts`
  - `src/services/diagnosis-validator.test.ts`
  - `src/services/diagnosis-parser.test.ts`
  - `src/services/chat-service.test.ts`
  - `dev-docs/handover/reports/DESIGN-002-B1-completion-report.md`

---

任务 ID：**DESIGN-002-B1**
执行状态：**已完成（待主对话验收）**

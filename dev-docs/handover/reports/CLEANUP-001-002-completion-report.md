# CLEANUP-001/002 完成报告

> **任务 ID**：CLEANUP-001 + CLEANUP-002（联合执行）
> **任务名称**：删除 `validateLockPrecondition` 与 `formatLockedSyndromesForPrompt` 死代码
> **执行日期**：2026-07-26
> **执行模式**：双对话机制（执行对话 + 主对话验收）
> **基于审计报告**：skill-code-audit-report.md 不一致点 4.2 / 4.3
> **状态**：已完成（待主对话验收）

---

## 一、任务执行摘要

本任务清理审计报告 4.2 / 4.3 指出的两个低优先级死代码函数：

- `validateLockPrecondition`（diagnosis-service.ts）：仅被测试调用，生产路径无任何调用
- `formatLockedSyndromesForPrompt`（syndrome-tracker.service.ts）：仅被测试调用，生产路径用的是 `chat-context-builder.ts` 的 `buildStructuredSyndromeContext`

本任务为纯删除，不为两个函数提供替代实现（生产路径已分别由 focus-resolver 的 6 项状态校验门控、buildStructuredSyndromeContext 接管）。

- **修改文件数**：4 个（与交接文档一致）
- **删除生产代码行**：约 50 行（含 interface、常量、函数、分隔注释）
- **删除测试代码行**：约 165 行（含 describe 块、导入、文件头注释修订）
- **四闸验证**：tsc / eslint / jest 全部通过

---

## 二、修改文件清单

| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 1 | `src/services/diagnosis-service.ts` | 修改 | 删除 `LockPrecondition` interface + `MIN_CONFIDENCE` / `MIN_EVIDENCE_COUNT` 局部常量 + `validateLockPrecondition` 函数（含分隔注释） |
| 2 | `src/services/diagnosis-service-lock.test.ts` | 修改 | 修订文件头注释（移除 `validateLockPrecondition` 引用）+ 修订导入（移除 `validateLockPrecondition`）+ 删除 `validateLockPrecondition` describe 块（11 个 it） |
| 3 | `src/services/syndrome-tracker.service.ts` | 修改 | 删除 `formatLockedSyndromesForPrompt` 函数 |
| 4 | `src/services/__tests__/syndrome-tracker.test.ts` | 修改 | 修订导入（移除 `formatLockedSyndromesForPrompt` + 移除 `LockedSyndrome` type 导入）+ 删除 `formatLockedSyndromesForPrompt` describe 块（4 个 test） |

**文件总数**：4 个，与交接文档一致。

---

## 三、修改详情

### 3.1 diagnosis-service.ts — 删除 validateLockPrecondition 死代码

**删除内容**：
1. `LockPrecondition` interface（原 line 39-45）—— 仅作为 `validateLockPrecondition` 的返回值类型
2. `// 锁定前提校验` 分隔注释（原 line 35-37 的子段）
3. `MIN_CONFIDENCE` / `MIN_EVIDENCE_COUNT` 局部常量（原 line 73-74）—— 仅被 `validateLockPrecondition` 使用
4. `validateLockPrecondition` 函数（原 line 76-109）—— 含 JSDoc 注释

**保留内容**：
- 文件整体头注释（line 1-18，描述 Wave 6 重构历史）：**保留不动**——它描述的是 Wave 6 重构的整体背景，且 `shouldUnlockSyndrome` 仍体现"诊断锁定"逻辑，删行会破坏文件历史可读性
- `DIAGNOSIS_LOCK` 导入：保留（仍被 `CONSECUTIVE_FAIL_THRESHOLD` / `DISPUTE_THRESHOLD` 间接使用）
- `UnlockTrigger` / `DriftMetrics` interface：保留（仍被 `shouldUnlockSyndrome` / `computeDriftMetrics` / `formatDriftMetrics` 使用）
- `shouldUnlockSyndrome` / `computeDriftMetrics` / `formatDriftMetrics` / `autoCheckAndUnlock`：保留（生产路径仍在使用）

**说明**：交接文档 §3.1.4 已明确说明文件头注释保留策略。如主对话要求清理，可在验收阶段单独提出。

---

### 3.2 diagnosis-service-lock.test.ts — 删除测试

**修改内容**：

1. **文件头注释修订**（line 1-12）：移除 `validateLockPrecondition 锁定前提校验（纯函数）` 一行
2. **导入修订**（line 13-19）：从 import 语句中移除 `validateLockPrecondition`
3. **删除 describe 块**：原 `// ========== validateLockPrecondition ==========` + 整个 `describe('validateLockPrecondition', ...)` 块（11 个 it 测试用例）

**实际删除的测试用例数**：11 个 it（交接文档原估 10 个，实际数下来 11 个：含边界值测试、confirmationStatus 4 种状态测试、reason 拼接测试等）

---

### 3.3 syndrome-tracker.service.ts — 删除 formatLockedSyndromesForPrompt

**删除内容**：
- `formatLockedSyndromesForPrompt` 函数（原 line 176-193）—— 含 JSDoc 注释

**保留内容**：
- `LockedSyndrome` interface（line 23-30）：保留（仍被 `progress-service.ts:3, 24` 使用）
- `getLockedSyndromes` 函数（line 148-174）：保留（仍被 `progress-service.ts:49` 使用）
- `loadSyndromeTrends` / `computeTrend` / `avgSeverity` / `getTrendLabel` / `getTrendColor` 等其他导出：保留

文件末尾现在以 `getLockedSyndromes` 函数的闭合 `}` 结束（line 174）。

---

### 3.4 syndrome-tracker.test.ts — 删除测试

**修改内容**：

1. **导入修订**（line 1-4）：从导入中移除 `formatLockedSyndromesForPrompt`
2. **删除 type 导入**（原 line 6）：整行删除 `import type { LockedSyndrome } from '../syndrome-tracker.service';`—— 该 type 仅被 `formatLockedSyndromesForPrompt` 的测试用例使用
3. **删除 describe 块**：原 `// --------------- formatLockedSyndromesForPrompt ---------------` + 整个 `describe('formatLockedSyndromesForPrompt', ...)` 块（4 个 test 测试用例）

**实际删除的测试用例数**：4 个 test（空数组、单个症候、多个症候、日期格式化）

文件末尾现在以 `getTrendColor` describe 块的闭合 `});` 结束。

---

## 四、四闸验证结果

| 闸 | 标准 | 命令 | 结果 |
|---|---|---|---|
| TypeScript | 0 errors | `npx tsc --noEmit` | ✅ 通过（exit 0） |
| ESLint | 0 problems | `npx eslint src/...4个文件... --max-warnings 0` | ✅ 通过（exit 0） |
| Jest | 全部通过 | `npx jest` | ✅ 通过（73 suites, 1473 tests） |
| 文档同步 | 完成报告已生成 | 人工检查 | ✅ 本报告 |

**Jest 测试数量变化**：
- 基线（删除前）：73 suites / 1488 tests
- 删除后：73 suites / 1473 tests
- 减少：15 个 test（11 个 `validateLockPrecondition` it + 4 个 `formatLockedSyndromesForPrompt` test）
- suite 数不变（describe 块内删除不影响 suite 总数）

**ESLint 说明**：输出中的 `[boundaries][warning]: Detected legacy selector syntax` 是 eslint-plugin-boundaries 插件自身的配置层提示（关于 v5→v6 迁移），非源代码 warning/error，不影响 `--max-warnings 0` 闸门。

---

## 五、验收标准核对

### 5.1 功能验收（交接文档 §4.1）

| # | 验收项 | 结果 |
|---|---|---|
| 1 | `validateLockPrecondition` 函数已从 diagnosis-service.ts 删除 | ✅ grep `validateLockPrecondition` src/services/diagnosis-service.ts 无命中 |
| 2 | `LockPrecondition` interface 已删除 | ✅ grep `LockPrecondition` src/services/diagnosis-service.ts 无命中 |
| 3 | `MIN_CONFIDENCE` / `MIN_EVIDENCE_COUNT` 局部常量已删除 | ✅ grep 这两个标识符在 diagnosis-service.ts 无命中 |
| 4 | `formatLockedSyndromesForPrompt` 函数已从 syndrome-tracker.service.ts 删除 | ✅ grep `formatLockedSyndromesForPrompt` src/services/syndrome-tracker.service.ts 无命中 |
| 5 | `LockedSyndrome` interface 保留 | ✅ 仍存在于 syndrome-tracker.service.ts line 23-30 |
| 6 | `getLockedSyndromes` 函数保留 | ✅ 仍存在于 syndrome-tracker.service.ts line 148-174 |
| 7 | `shouldUnlockSyndrome` / `autoCheckAndUnlock` 不受影响 | ✅ 仍存在且语义未改（diagnosis-service.ts line 76, 238） |
| 8 | 测试文件中 `validateLockPrecondition` / `formatLockedSyndromesForPrompt` describe 块已删除 | ✅ grep 在测试文件无命中 |
| 9 | progress-service.ts 不受影响 | ✅ grep `getLockedSyndromes` / `LockedSyndrome` 在 progress-service.ts 仍命中（line 3, 24, 49） |

### 5.2 禁止事项验收（交接文档 §1.4 / §4.3）

- ✅ 未删除 `LockedSyndrome` interface
- ✅ 未删除 `getLockedSyndromes` 函数
- ✅ 未删除 `shouldUnlockSyndrome` / `autoCheckAndUnlock` 函数
- ✅ 未删除 `UnlockTrigger` / `DriftMetrics` interface
- ✅ 未删除 `CONSECUTIVE_FAIL_THRESHOLD` / `DISPUTE_THRESHOLD` 常量
- ✅ 未删除 `DIAGNOSIS_LOCK` 配置
- ✅ 未"顺手优化" `computeDriftMetrics` / `formatDriftMetrics`（虽然也只被测试调用，但不在本任务范围）
- ✅ 未修改 P2-v3 / SKILL-FIX-001 / DB-FIX-001 已完成文件（schema.ts / migrations.ts / teaching-state-dao.ts / focus-resolver.ts / chat-context-builder.ts / diagnosis-confirmation.ts / skill-dispatcher.ts 等均未触动）
- ✅ 未用 `// @ts-ignore` 或 `as any` 绕过 tsc 错误

---

## 六、设计决策说明

### 6.1 文件头注释保留策略（diagnosis-service.ts）

`diagnosis-service.ts` line 1-18 文件头注释提到"1. 锁定前提校验：置信度 ≥ 0.7 + 至少 2 处证据 + 学员确认"。该描述对应已删除的 `validateLockPrecondition`。**保留注释不动**——理由：

- 它描述的是 Wave 6 重构的历史背景，不是函数级文档
- `shouldUnlockSyndrome` 仍体现"诊断锁定"逻辑，"锁定前提校验"概念并未完全消失
- 删行会破坏文件历史可读性
- 如主对话要求清理，可在验收阶段单独提出，作为独立小修

### 6.2 实际删除测试数与交接文档预估的差异

- 交接文档 §4.2 预估减少 14 个测试用例（10 个 `validateLockPrecondition` it + 4 个 `formatLockedSyndromesForPrompt` test）
- 实际删除：15 个测试用例（11 个 `validateLockPrecondition` it + 4 个 `formatLockedSyndromesForPrompt` test）
- 差异原因：交接文档对 `validateLockPrecondition` describe 块的 it 数预估错误（实际 11 个，非 10 个）
- 影响：无——所有 `validateLockPrecondition` 相关的测试用例均已删除，无残留

### 6.3 syndrome-tracker.test.ts 中 LockedSyndrome type 导入的删除

交接文档 §3.4.1 已预估此情况：删除 `formatLockedSyndromesForPrompt` 后，`LockedSyndrome` type 在该测试文件中无引用，因此一并删除 `import type` 语句。tsc 编译通过，确认无残留引用。

---

## 七、待主对话确认事项

1. **文件头注释清理（可选）**：`diagnosis-service.ts` line 14 提到"1. 锁定前提校验：置信度 ≥ 0.7 + 至少 2 处证据 + 学员确认"。该描述对应已删除的 `validateLockPrecondition`。本任务保留不动（详见 §6.1）。若主对话要求清理，可作为独立小修。

2. **`computeDriftMetrics` / `formatDriftMetrics` 也只被测试调用**：审计报告 §4 中未明确列出，但主对话只读审计发现这两个函数也仅被 `diagnosis-service-lock.test.ts` 调用，生产路径无调用。本任务**未触动**这两个函数（铁律：禁止"顺手优化"）。若主对话认为应一并清理，可作为 CLEANUP-003 任务独立处理。

---

## 八、提交信息

- **commit message**：`CLEANUP-001/002: remove validateLockPrecondition and formatLockedSyndromesForPrompt dead code`
- **添加方式**：精确 `git add <file1> <file2> ...`（未使用 `git add .` 或 `git add -A`）
- **添加文件**：
  - `src/services/diagnosis-service.ts`
  - `src/services/diagnosis-service-lock.test.ts`
  - `src/services/syndrome-tracker.service.ts`
  - `src/services/__tests__/syndrome-tracker.test.ts`
  - `dev-docs/handover/reports/CLEANUP-001-002-completion-report.md`

---

任务 ID：**CLEANUP-001 + CLEANUP-002**
执行状态：**已完成（待主对话验收）**

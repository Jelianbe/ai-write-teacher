# CLEANUP-003 完成报告

> **任务 ID**：CLEANUP-003
> **任务名称**：删除 `computeDriftMetrics` / `formatDriftMetrics` / `DriftMetrics` interface 死代码
> **执行日期**：2026-07-26
> **执行模式**：双对话机制（执行对话 + 主对话验收）
> **基于审计**：CLEANUP-001/002 完成报告 §七 待主对话确认事项 2
> **状态**：已完成（待主对话验收）

---

## 一、任务执行摘要

本任务清理 CLEANUP-001/002 完成时主对话发现的额外死代码：`computeDriftMetrics` / `formatDriftMetrics` 函数及其依赖的 `DriftMetrics` interface。这三个标识符在 src/ 中仅出现在 `diagnosis-service.ts`（定义）和 `diagnosis-service-lock.test.ts`（测试），无任何生产代码调用、无 e2e 脚本引用、无调试 hook 调用、无监控面板调用。

本任务为纯删除，不为这两个函数提供替代实现（生产路径无任何监控需求，注释中提到的"供 debug 日志或 Dashboard 展示"实际无任何调用点）。

- **修改文件数**：2 个（与交接文档一致）
- **删除生产代码行**：约 110 行（含 interface、2 个函数、JSDoc 注释、分隔注释）
- **删除测试代码行**：约 165 行（含 2 个 describe 块、import 修订、文件头注释修订）
- **四闸验证**：tsc / eslint / jest 全部通过

---

## 二、修改文件清单

| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 1 | `src/services/diagnosis-service.ts` | 修改 | 删除 `DriftMetrics` interface + `computeDriftMetrics` 函数 + `formatDriftMetrics` 函数（含 JSDoc + 分隔注释 `// 漂移监控指标`） |
| 2 | `src/services/diagnosis-service-lock.test.ts` | 修改 | 修订文件头注释（移除 2 个引用）+ 修订 import（移除 2 个符号）+ 修订 line 38 注释 + 删除 2 个 describe 块（7 个 it/test） |

**文件总数**：2 个，与交接文档一致。

---

## 三、修改详情

### 3.1 diagnosis-service.ts — 删除漂移监控指标三件套

**删除内容**：
1. `DriftMetrics` interface（原 line 46-58）—— 仅作为 `computeDriftMetrics` 返回值类型和 `formatDriftMetrics` 参数类型使用
2. `// 漂移监控指标` 分隔注释（原 line 115-117）
3. `computeDriftMetrics` 函数（原 line 119-202，含 JSDoc 注释）—— 计算 lockRate / disputeRate / reDiagnosisConsistency 等指标
4. `formatDriftMetrics` 函数（原 line 204-214，含 JSDoc 注释）—— 格式化指标为可读文本

**保留内容**：
- `UnlockTrigger` interface：保留（仍被 `shouldUnlockSyndrome` 返回值类型使用）
- `shouldUnlockSyndrome` 函数：保留（仍被 `autoCheckAndUnlock` line 131 调用）
- `autoCheckAndUnlock` 函数：保留（仍被 line 270 调用）
- `getTeachingHistory` / `appendTeachingHistory` 导入：保留（仍被 line 66, 157, 257 使用）
- `DIAGNOSIS_LOCK` 导入：保留（仍被 `CONSECUTIVE_FAIL_THRESHOLD` / `DISPUTE_THRESHOLD` 间接使用）
- 文件头注释（line 1-18）：保留不动（与 CLEANUP-001/002 §3.1.4 同策略，描述 Wave 6 重构历史）

**说明**：删除后文件结构变为：
- `UnlockTrigger` interface 直接接 `// 解锁触发条件` 分隔注释
- `shouldUnlockSyndrome` 函数后直接接 `// 锁定/解锁操作` 分隔注释

---

### 3.2 diagnosis-service-lock.test.ts — 删除 2 个 describe 块

**修改内容**：

1. **文件头注释修订**（line 1-12）：移除 `formatDriftMetrics 漂移指标格式化（纯函数）` 和 `computeDriftMetrics 漂移指标计算（依赖 DB）` 两行
2. **import 修订**（line 11-15）：从 import 语句中移除 `formatDriftMetrics` 和 `computeDriftMetrics`
3. **line 38 注释修订**：从 `// T-001 修复后：shouldUnlockSyndrome / computeDriftMetrics 通过 getTeachingHistory` 改为 `// T-001 修复后：shouldUnlockSyndrome 通过 getTeachingHistory`
4. **删除 `formatDriftMetrics` describe 块**：原 `// ========== formatDriftMetrics ==========` + 整个 `describe('formatDriftMetrics', ...)` 块（3 个 it）
5. **删除 `computeDriftMetrics` describe 块**：原 `// ========== computeDriftMetrics ==========` + 整个 `describe('computeDriftMetrics', ...)` 块（4 个 it）

**实际删除的测试用例数**：7 个（3 个 `formatDriftMetrics` it + 4 个 `computeDriftMetrics` it），与交接文档预估完全一致

文件末尾现在以 `autoCheckAndUnlock` describe 块的闭合 `});` 结束。

---

## 四、四闸验证结果

| 闸 | 标准 | 命令 | 结果 |
|---|---|---|---|
| TypeScript | 0 errors | `npx tsc --noEmit` | ✅ 通过（exit 0） |
| ESLint | 0 problems | `npx eslint src/services/diagnosis-service.ts src/services/diagnosis-service-lock.test.ts --max-warnings 0` | ✅ 通过（exit 0） |
| Jest | 全部通过 | `npx jest` | ✅ 通过（73 suites, 1466 tests） |
| 文档同步 | 完成报告已生成 | 人工检查 | ✅ 本报告 |

**Jest 测试数量变化**：
- 基线（删除前）：73 suites / 1473 tests
- 删除后：73 suites / 1466 tests
- 减少：7 个 test（3 个 `formatDriftMetrics` it + 4 个 `computeDriftMetrics` it），与交接文档预估完全一致
- suite 数不变（describe 块内删除不影响 suite 总数）

**ESLint 说明**：输出中的 `[boundaries][warning]: Detected legacy selector syntax` 是 eslint-plugin-boundaries 插件自身的配置层提示（关于 v5→v6 迁移），非源代码 warning/error，不影响 `--max-warnings 0` 闸门。

---

## 五、验收标准核对

### 5.1 功能验收（交接文档 §4.1）

| # | 验收项 | 真源 grep 结果 |
|---|---|---|
| 1 | `DriftMetrics` interface 已从 diagnosis-service.ts 删除 | ✅ grep `DriftMetrics` src/ 0 命中 |
| 2 | `computeDriftMetrics` 函数已删除 | ✅ grep `computeDriftMetrics` src/ 0 命中（含 dev-docs 也仅有历史文档引用） |
| 3 | `formatDriftMetrics` 函数已删除 | ✅ grep `formatDriftMetrics` src/ 0 命中 |
| 4 | 测试文件中 describe 块已删除 | ✅ grep 在 diagnosis-service-lock.test.ts 无残留 |
| 5 | `UnlockTrigger` interface 保留 | ✅ diagnosis-service.ts:39 仍命中 |
| 6 | `shouldUnlockSyndrome` 函数保留 | ✅ diagnosis-service.ts:60 仍命中；line 131 `autoCheckAndUnlock` 内仍调用 |
| 7 | `autoCheckAndUnlock` 函数保留 | ✅ diagnosis-service.ts:121 仍命中；line 270 仍调用 |
| 8 | `getTeachingHistory` 导入保留 | ✅ diagnosis-service.ts:26 仍命中；line 66 仍调用 |
| 9 | `appendTeachingHistory` 导入保留 | ✅ diagnosis-service.ts:26 仍命中；line 157, 257 仍调用 |

### 5.2 禁止事项验收（交接文档 §1.5）

- ✅ 未删除 `UnlockTrigger` interface（line 39 保留）
- ✅ 未删除 `shouldUnlockSyndrome` / `autoCheckAndUnlock` 函数（line 60 / 121 保留）
- ✅ 未删除 `getTeachingHistory` / `appendTeachingHistory` 导入（line 26 保留）
- ✅ 未删除 `UnlockTrigger` 中的 `disputeCount` 字段（line 43 保留）
- ✅ 未"顺手优化"其他代码（除 3 个删除目标外，不动任何其他代码）
- ✅ 未修改 P2-v3 / SKILL-FIX-001 / DB-FIX-001 / CLEANUP-001/002 已完成文件（schema.ts / migrations.ts / teaching-state-dao.ts / focus-resolver.ts / chat-context-builder.ts / diagnosis-confirmation.ts / skill-dispatcher.ts / diagnosis-service.ts 中除漂移指标外的所有代码均未触动）
- ✅ 未用 `// @ts-ignore` 或 `as any` 绕过 tsc 错误

---

## 六、设计决策说明

### 6.1 文件头注释保留策略

`diagnosis-service.ts` line 1-18 文件头注释提到"3. 漂移监控指标：锁定率 / 质疑率 / 重诊一致率"。该描述对应已删除的 `computeDriftMetrics`。**保留注释不动**——理由与 CLEANUP-001/002 §3.1.4 一致：

- 它描述的是 Wave 6 重构的历史背景，不是函数级文档
- 删行会破坏文件历史可读性
- 与 CLEANUP-001/002 处理 `validateLockPrecondition` 头注释的策略保持一致

如主对话要求清理，可在验收阶段单独提出，作为独立小修。

### 6.2 删除分隔注释 `// 漂移监控指标`

与 `formatDriftMetrics` / `computeDriftMetrics` 函数紧邻的分隔注释 `// 漂移监控指标` 一并删除。理由：该分隔注释只服务于已删除的两个函数，保留会造成"注释下无内容"的孤立注释，破坏可读性。

**保留**前面的 `// 解锁触发条件` 和后面的 `// 锁定/解锁操作` 分隔注释——它们仍对应保留的函数。

### 6.3 测试数量变化与预估一致

CLEANUP-003 实际删除 7 个测试用例（3 个 `formatDriftMetrics` it + 4 个 `computeDriftMetrics` it），与交接文档 §4.2 预估完全一致。不像 CLEANUP-001/002 那样有预估偏差，原因是本次审计阶段已用 Grep 精确数过 it 数量。

---

## 七、待主对话确认事项

1. **文件头注释清理（可选）**：`diagnosis-service.ts` line 1-18 文件头注释仍提到"1. 锁定前提校验"（CLEANUP-001/002 遗留）和"3. 漂移监控指标"（CLEANUP-003 遗留）。本任务保留不动。如主对话要求清理，可作为独立小修。

2. **`autoCheckAndUnlock` 是否可进一步简化**：删除 `computeDriftMetrics` 后，`autoCheckAndUnlock` 仅依赖 `shouldUnlockSyndrome`。该函数本身仍被 line 270 的诊断提交流程调用，不应删除。但内部逻辑已无任何漂移监控，仅剩"逐个检查 active 症候 + 批量解锁"——是否需重构为更简洁的形式，可由主对话在后续任务中评估。

---

## 八、提交信息

- **commit message**：`CLEANUP-003: remove computeDriftMetrics and formatDriftMetrics dead code`
- **添加方式**：精确 `git add <file1> <file2> ...`（未使用 `git add .` 或 `git add -A`）
- **添加文件**：
  - `src/services/diagnosis-service.ts`
  - `src/services/diagnosis-service-lock.test.ts`
  - `dev-docs/handover/reports/CLEANUP-003-completion-report.md`

---

任务 ID：**CLEANUP-003**
执行状态：**已完成（待主对话验收）**

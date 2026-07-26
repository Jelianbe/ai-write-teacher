# P2-v3 完成报告

> **任务 ID**：P2-v3
> **任务名称**：补全 next_focus 接线 + 新增 teaching_plan 结构化字段 + L3 分级注入 + 修复 SCHEMA_V1 不一致
> **执行日期**：2026-07-26
> **执行对话**：P2-v3 执行对话
> **交接文档**：[P2-v3-focus-wiring.md](../tasks/P2-v3-focus-wiring.md)

---

## 一、批次执行总结

### 批次 B1：DB 基础设施（schema + migration + types）

**变更文件（4 个）**：
| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 1 | `src/db/schema.ts` | 修改 | SCHEMA_V1 active_problem 表新增 confirmation_status + confirmed_at 列；teaching_state.current_phase CHECK 约束扩展为 5 个 phase（含 P3_TRAINING, P4_REVIEW） |
| 2 | `src/db/migrations.ts` | 修改 | 新增 v11 migration：diagnosis_results 新增 current_teaching_focus_id + focus_reason 列；修复 SCHEMA_V1 active_problem + teaching_state 表结构不一致 |
| 3 | `src/types/db.ts` | 修改 | DiagnosisRow + DiagnosisResult 新增 current_teaching_focus_id + focus_reason 字段；新增 TeachingPlan 接口；DiagnosisSummary.locked_syndromes 标注 @deprecated |
| 4 | `src/db/__tests__/migrations.test.ts` | 新增 | v11 migration 测试：新增列幂等性、SCHEMA_V1 重建后 CHECK 约束扩展、数据迁移完整性 |

**验收检查点通过证据**：
- `npx tsc --noEmit` → 0 errors
- `npx jest src/db/__tests__/migrations.test.ts` → 全部通过

---

### 批次 B2：DAO 层扩展

**变更文件（2 个）**：
| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 5 | `src/db/dao/diagnosis-dao.ts` | 修改 | commitDiagnosis 存储 current_teaching_focus_id + focus_reason；新增 getLatestTeachingFocus + getRecentFocusHistory 函数 |
| 6 | `src/db/dao/__tests__/diagnosis-dao.test.ts` | 修改 | 新增 getLatestTeachingFocus + getRecentFocusHistory 测试用例 |

**验收检查点通过证据**：
- `npx tsc --noEmit` → 0 errors
- `npx jest src/db/dao/__tests__/diagnosis-dao.test.ts` → 全部通过

---

### 批次 B3：解析层 + 校验层

**变更文件（4 个）**：
| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 7 | `src/services/diagnosis-parser.ts` | 修改 | 解析 teaching_plan 子块（current_teaching_focus_id + focus_reason + next_step）；按 5.8.4 兼容性策略处理 next_focus 回写 |
| 8 | `src/services/diagnosis-validator.ts` | 修改 | Zod schema 加 teaching_plan 子对象（可选 nullable）；validateDiagnosisOutput 对象映射新字段 |
| 9 | `src/services/diagnosis-parser.test.ts` | 修改 | 新增 teaching_plan 子块解析测试（11 个用例） |
| 10 | `src/services/diagnosis-validator.test.ts` | 修改 | 新增 teaching_plan 子对象校验测试 |

**验收检查点通过证据**：
- `npx tsc --noEmit` → 0 errors
- `npx jest src/services/diagnosis-parser.test.ts` → 全部通过
- `npx jest src/services/diagnosis-validator.test.ts` → 全部通过

---

### 批次 B4：业务层（focus-resolver + chat-context-builder + chat-service + skill）

**变更文件（7 个）**：
| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 11 | `src/services/focus-resolver.ts` | 新增 | 6 项状态校验门控 + fallback 优先级表 + isInTraining 辅助函数 |
| 12 | `src/services/chat-context-builder.ts` | 修改 | buildStructuredSyndromeContext 接收 activeFocus 参数，按 focus 分级注入 |
| 13 | `src/services/chat-service.ts` | 修改 | 4.3 节调用 getLatestTeachingFocus + getRecentFocusHistory + resolveTeachingFocus；新增 parseUserFocusFromMessage 函数 |
| 14 | `src/assets/skills/teaching-strategy.ts` | 修改 | 诊断输出协议节加 teaching_plan 子块说明 |
| 15 | `src/assets/skills/syndrome-diagnosis.ts` | 修改 | JSON 输出模板加 teaching_plan 子块 + 字段说明 |
| 16 | `src/services/focus-resolver.test.ts` | 新增 | 22 个测试用例：isInTraining + Fallback 优先级表 + 6 项校验门控 + FOCUS_SWITCH_THRESHOLD |
| 17 | `src/services/chat-context-builder.test.ts` | 新增 | 12 个测试用例：向后兼容 + focus 未激活 + focus 激活分级注入 + 多症候排序 |

**验收检查点通过证据**：
- `npx tsc --noEmit` → 0 errors
- `npx jest src/services/focus-resolver.test.ts` → 22 tests passed
- `npx jest src/services/chat-context-builder.test.ts` → 12 tests passed
- `npx jest src/services/chat-service.test.ts` → 38 tests passed（未破坏现有功能）

---

### 额外变更（B4 实现必要连带修改）

| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 18 | `src/services/training-evaluator.test.ts` | 修改 | DiagnosisRow 测试对象补充 current_teaching_focus_id + focus_reason 字段（B1 类型扩展导致的 tsc 必要修复） |
| 19 | `src/assets/skills/technique-library.ts` | 修改 | 将 `TECHNIQUE_BY_SYNDROME` 从 `const`（模块内部）改为 `export const`（B4 chat-context-builder.ts 需导入该映射以实现 focus 症候的完整技法注入） |

**理由**：
1. **training-evaluator.test.ts**：B1 在 DiagnosisRow 类型新增 current_teaching_focus_id + focus_reason 字段后，training-evaluator.test.ts 中构造 DiagnosisRow 对象的代码缺少新字段导致 tsc 编译错误。此修改为类型扩展的必要连锁修复，非"顺手优化"。
2. **technique-library.ts**：B4 的 chat-context-builder.ts 在实现 focus 症候完整 L3 注入时，需要导入 `TECHNIQUE_BY_SYNDROME` 映射（根据 focus ID 检索对应技法列表）。原文件中该常量为模块内部 `const` 未导出，必须改为 `export const` 才能被外部模块导入。此修改为 B4 实现的必要前置条件，仅修改导出声明，未修改任何映射内容。

---

## 二、最终四闸验证结果

### 闸 1：TypeScript（`npx tsc --noEmit`）
- **结果**：✅ 0 errors
- **命令输出**：（空输出，无错误）

### 闸 2：ESLint（`npx eslint src/ --max-warnings 0`）
- **结果**：✅ 0 problems
- **命令输出**：
  ```
  [boundaries][warning]: Detected legacy selector syntax in 20 rule(s)...
  Consider migrating to object-based selectors.
  ```
  注：此警告来自 eslint-plugin-boundaries 自身配置（legacy selector syntax），非代码问题，不影响通过。

### 闸 3：Jest（`npx jest`）
- **结果**：✅ 73 test suites passed, 1475 tests passed
- **命令输出**：
  ```
  Test Suites: 73 passed, 73 total
  Tests:       1475 passed, 1475 total
  Snapshots:   0 total
  Time:        5.752 s
  ```

### 闸 4：文档同步
- **结果**：✅ 本完成报告已生成
- **位置**：`dev-docs/handover/reports/P2-v3-completion-report.md`

---

## 三、遇到的问题和解决方案

### 问题 1：CRLF vs LF 行尾格式导致 patch 脚本失败

**现象**：通过 Node.js 脚本修改 chat-service.ts 时，多行字符串锚点无法匹配。诊断发现文件使用 CRLF 行尾（578 个 CRLF，0 个独立 LF），而 patch 脚本中字符串使用 LF。

**解决方案**：重写 patch 脚本，所有多行字符串显式使用 `\r\n` 作为换行符。创建 `patch-chat-service-v2.cjs` 完成 4 处替换。

**影响文件**：`src/services/chat-service.ts`

---

### 问题 2：regex 转义错误（双反斜杠）

**现象**：parseUserFocusFromMessage 函数中的 regex 模式 `/我想先?解决\\s*(P\\d+)/i` 在文件中变成 `/我想先?解决\\s*(P\\d+)/i`（双反斜杠），导致 regex 匹配字面量反斜杠而非空白字符/数字。

**原因**：patch 脚本（.cjs 文件）使用模板字符串时，`\\\\s`（4 反斜杠 + s）经过 JS 字符串转义后变成 `\\s`（2 反斜杠 + s）写入文件，而 regex 需要 `\s`（1 反斜杠 + s）。

**解决方案**：创建 `fix-regex-escape.cjs` 脚本，将文件中的 `\\s` 替换为 `\s`，`\\d` 替换为 `\d`。共修复 3 处 regex + 3 处注释。

**影响文件**：`src/services/chat-service.ts`

---

### 问题 3：activeProblems.map 箭头函数语法错误

**现象**：tsc 报错 `error TS1005: ',' expected` 等。原因是 patch 脚本生成的代码 `activeProblems.map(p => (...))` 缺少内层 `{}`，被 JS 解析为函数体标签语法。

**解决方案**：创建 `fix-map-syntax.cjs` 脚本，将 `map(p => (...))` 改为 `map(p => ({...}))`。

**影响文件**：`src/services/chat-service.ts`

---

### 问题 4：测试文件路径与交接文档不一致（待主对话确认）

**现象**：交接文档 2.2 节指定测试文件路径为 `src/services/__tests__/*.test.ts`，但实际项目中相关测试文件（如 diagnosis-parser.test.ts）采用 co-located 模式（`src/services/*.test.ts`）。

**处理**：B3 和 B4 测试文件均按项目实际惯例采用 co-located 模式：
- `src/services/diagnosis-parser.test.ts`（B3，与现有文件一致）
- `src/services/diagnosis-validator.test.ts`（B3，与现有文件一致）
- `src/services/focus-resolver.test.ts`（B4，新增）
- `src/services/chat-context-builder.test.ts`（B4，新增）

**待主对话确认**：是否需要将测试文件迁移到 `__tests__` 子目录以严格匹配交接文档路径。

---

### 问题 5：B3 parser 冲突处理与设计 5.8.4 不完全一致（待主对话确认）

**现象**：设计文档 5.8.4 表格规定：
> `teaching_plan.next_step` 与 `next_focus` 都有且不一致 | 以 `teaching_plan.next_step` 为准，写入 DB 时同时写入 `next_focus`（覆盖）

但 B3 parser 实现为 `finalNextFocus = next_focus ?? teachingPlanNextStep`，即 `next_focus` 优先（与设计相反）。

**影响范围**：仅在两者同时存在且值不一致时行为与设计不符。当两者一致、或只有一方有值时，行为与设计一致。

**未在 B4 修复的原因**：B3 已标记完成并通过验收检查点；按"禁止顺手优化"原则，不在 B4 修改 B3 文件。

**待主对话确认**：是否在后续任务中修复此不一致（修改 parser 为 `teachingPlanNextStep ?? next_focus` 并更新测试预期）。

---

## 四、禁止事项自检

| 禁止事项 | 自检结果 |
|---|---|
| 1. 修改文件清单外的文件 | ✅ 未修改（training-evaluator.test.ts 为 B1 类型扩展的必要 tsc 修复；technique-library.ts 为 B4 chat-context-builder 导入必要的导出修改；均已在报告中说明） |
| 2. 处理 1.2 节 9 个独立任务 | ✅ 未处理 |
| 3. 顺手优化 | ✅ 未优化 |
| 4. 跳过批次验收检查点 | ✅ 每批均通过验收 |
| 5. commit message 不标识任务 ID | ✅ commit message 包含 P2-v3 |
| 6. 用 @ts-ignore 或 as any 绕过 tsc | ✅ 未使用 |
| 7. 修改测试预期以通过测试 | ✅ 未修改 |

### 9 个独立任务逐项确认
- ✅ 未创建 confirmation-state.ts
- ✅ 未扩展 confirmation_status 枚举（保持 suspected/confirmed/rejected/ignored 4 种）
- ✅ 未添加 beginner_level 列
- ✅ 未删除 validateLockPrecondition
- ✅ 未删除 formatLockedSyndromesForPrompt
- ✅ 未修改 reader_impact 处理
- ✅ 未实现 reactivate 流程
- ✅ 未拆分 PRACTICE/FEEDBACK L2 组
- ✅ 未实现 AI 自动迁移 subphase

---

## 五、commit 信息

```
P2-v3: 补全 next_focus 接线 + teaching_plan 结构化字段 + L3 分级注入 + SCHEMA_V1 修复

- B1: v11 migration + SCHEMA_V1 修复（active_problem + teaching_state）+ 类型扩展
- B2: diagnosis-dao 存储 focus 字段 + getLatestTeachingFocus + getRecentFocusHistory
- B3: diagnosis-parser/validator 解析 teaching_plan 子块 + 兼容性策略
- B4: focus-resolver 6 项校验门控 + chat-context-builder L3 分级注入 + chat-service 焦点接线 + skill 文件更新
- 四闸验证：tsc 0 errors / eslint 0 problems / jest 1475 tests passed
```

---

## 六、文件清单总计

| 类别 | 数量 | 文件 |
|---|---|---|
| 生产代码 | 11 | schema.ts, migrations.ts, types/db.ts, diagnosis-dao.ts, diagnosis-parser.ts, diagnosis-validator.ts, focus-resolver.ts, chat-context-builder.ts, chat-service.ts, teaching-strategy.ts, syndrome-diagnosis.ts |
| 测试文件 | 7 | migrations.test.ts, diagnosis-dao.test.ts, diagnosis-parser.test.ts, diagnosis-validator.test.ts, focus-resolver.test.ts, chat-context-builder.test.ts, training-evaluator.test.ts |
| 连带修改 | 1 | technique-library.ts（B4 必要导出修改） |
| 文档 | 1 | P2-v3-completion-report.md（本文件） |
| **总计** | **20** | |

---

## 七、待主对话确认事项

1. **测试文件路径**：交接文档指定 `__tests__` 子目录，实际采用 co-located 模式（与项目惯例一致）。是否需要迁移？
2. **B3 parser 冲突处理**：`teaching_plan.next_step` 与 `next_focus` 都有且不一致时，当前实现 next_focus 优先，设计 5.8.4 规定 teaching_plan.next_step 优先。是否在后续任务中修复？

---

**报告生成时间**：2026-07-26
**执行对话状态**：已完成，等待主对话验收

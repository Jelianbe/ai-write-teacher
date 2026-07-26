# DESIGN-002-B3b 完成报告

> **任务 ID**：DESIGN-002-B3b
> **任务名称**：training-evaluator 接入对话上下文
> **执行日期**：2026-07-26
> **执行模式**：双对话机制（执行子代理 + 主对话验收）
> **基于**：[DESIGN-002-B3b-training-evaluator-wiring.md](file:///d:/teacher/yuesheng-android/dev-docs/handover/tasks/DESIGN-002-B3b-training-evaluator-wiring.md)
> **状态**：已完成（待主对话二次验收）

---

## 一、任务执行摘要

DESIGN-002 B3a 实现了 phase-mapper-resolver 互斥校验，但 training-evaluator 的 11 个纯函数虽全绿却无法影响对话——`context-injector.runInjectionPipeline` 与 `skill-dispatcher.injectEngineResults` 在生产路径 0 调用者。

本批次（B3b）目标：参照 chat-service.ts L324-396 "跨轮次诊断锁定注入"模式，新增 `training-input-builder.ts` 纯函数从 `teaching_history` JSON 提取数据，构造 `TrainingInjectionInput`，并直接调用 `buildEvaluationSummary` 生成 `contextInjection` 文本，作为独立 system message 追加到 messages 数组。

- **修改文件数**：3 个代码文件 + 1 个完成报告（与交接文档 §3.1 完全一致）
- **新增测试用例**：15 个（A 数据提取 6 + B deteriorationInput 4 + C minDataInput 3 + D 边界异常 2）
- **四闸验证**：tsc / eslint / jest 全部通过（1520 tests passed，与交接文档 §6.1 预期完全一致）
- **铁律遵守**：未修改 §3.2 列出的 10 个禁止文件、未修改 diagnosis-service.ts（consecutiveFailedTrainings 占位属 3c）、未实现 TrainingRecord 持久化（属 3c）、未实现 N3→N2 降级（属 3c）、未接入 injectEngineResults（路径不通）、未修改 buildSystemPromptV2、未修改 training-evaluator.ts

---

## 二、修改文件清单

| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 1 | `src/services/training-input-builder.ts` | 新增 | 纯函数 `buildTrainingInputForActiveSyndrome` |
| 2 | `src/services/training-input-builder.test.ts` | 新增 | 15 个测试用例（A6 + B4 + C3 + D2） |
| 3 | `src/services/chat-service.ts` | 修改 | L48-50 新增 import；L375-415 接入 4.2.7 节 |
| 4 | `dev-docs/handover/reports/DESIGN-002-B3b-completion-report.md` | 新增 | 本完成报告 |

**代码文件总数**：3 个（严格符合交接文档 §3.1 "3 改 + 1 报告" 要求）

---

## 三、修改详情

### 3.1 training-input-builder.ts（新增）

**文件路径**：`src/services/training-input-builder.ts`

**核心导出**：

```typescript
export async function buildTrainingInputForActiveSyndrome(
  sessionId: string,
  syndromeId: string,
  activeProblemMeta: {
    currentSeverity: Severity;
    created_at?: number;  // 可选，listActiveProblems 当前不返回
  },
): Promise<TrainingInjectionInput | null>;
```

**实现要点**：

1. **数据提取**：从 `getTeachingHistory(sessionId)` 读取 `DiagnosisRecord[]` + `ConfirmationRecord[]`，筛选含目标 `syndromeId` 的记录
2. **数据不足跳过**（§4.3）：`diagnosisCount < 2` → 返回 `null`
3. **字段映射**（与 §4.2 数据提取规则对齐）：
   - `severityInput.previousSeverity` ← `DiagnosisRecord.maxSeverity`（倒数第二条，含偏差见 §7）
   - `severityInput.occurrenceCount` ← 含目标症候的 DiagnosisRecord 数
   - `deteriorationInput.gapDays` ← 最近两次诊断时间戳差值 / 86400
   - `deteriorationInput.wasResolvedToL1` ← ConfirmationRecord 中存在 `action='confirmed' && severity='L1' && syndromes.includes(syndromeId)`
   - `stateTransitionInput.consecutiveLowSeverity` ← 从最近一次诊断往前数，连续 `maxSeverity='L1'` 的次数
   - 其他字段（passRateInput / fsrsStability / consecutiveFailures / trainingCount 等）按 §4.2 标注的 "待 3c" 占位
4. **容错**：JSON 解析失败或异常 → try-catch 返回 `null`（§5.2 D1 用例）

### 3.2 training-input-builder.test.ts（新增 15 用例）

**文件路径**：`src/services/training-input-builder.test.ts`

**测试组织**（与交接文档 §5.2 清单完全一致）：

| 分组 | 用例数 | 覆盖范围 |
|---|---|---|
| A. 数据提取正确性 | 6 | A1 空 history / A2 单条 / A3 L2→L3 / A4 三条 occurrenceCount=3 / A5 不含目标症候 / A6 多条混合 severity |
| B. deteriorationInput 字段 | 4 | B1 confirmed+L1 / B2 disputed / B3 5天间隔 / B4 时间戳相同 gapDays=0 |
| C. minDataInput 字段 | 3 | C1 0条诊断 / C2 1条诊断 / C3 2条诊断 |
| D. 边界与异常 | 2 | D1 getTeachingHistory 抛错 / D2 L1+L1 历史 |
| **合计** | **15** | |

**Mock 策略**：`jest.mock('../db/dao/student-model-dao', () => ({ getTeachingHistory: jest.fn() }))`

### 3.3 chat-service.ts（修改）

**修改点 1**：L48-50 新增 import

```typescript
// DESIGN-002 B3b：training-evaluator 输出接入对话上下文
import { buildTrainingInputForActiveSyndrome } from './training-input-builder';
import { buildEvaluationSummary } from './training-evaluator';
```

**修改点 2**：L375-415 在 `activeProblems.length > 0` 块内（L327 起的 if 块）新增 4.2.7 节，位于 L3 结构化症候详情注入（L417）之前

```typescript
// 4.2.7 训练评估注入（B3b：让 training-evaluator 输出进入上下文）
const focusSyndromeId = focusResult.activatedFocusId ?? activeProblems[0].syndrome_id;
const focusProblem = activeProblems.find(p => p.syndrome_id === focusSyndromeId);
if (focusProblem) {
  try {
    const trainingInput = await buildTrainingInputForActiveSyndrome(
      sessionId, focusSyndromeId,
      { currentSeverity: focusProblem.severity },
    );
    if (trainingInput) {
      const summary = buildEvaluationSummary(focusSyndromeId, trainingInput);
      if (summary.contextInjection) {
        messages.push({ role: 'system', content: summary.contextInjection });
        if (__DEV__) console.log('[TrainingEval] 训练评估已注入，症候:', ...);
      }
    } else if (__DEV__) {
      console.log('[TrainingEval] 数据不足，跳过注入，症候:', focusSyndromeId);
    }
  } catch (e) {
    if (__DEV__) console.warn('[TrainingEval] 注入失败', e);
  }
}
```

**关键约束遵守**：
- 不修改 `buildSystemPromptV2` 签名或实现
- 不使用 `injectEngineResults` / `runInjectionPipeline`（路径不通）
- 注入位置在 L3 结构化症候详情**之前**（先评估再注入详情）
- 失败不阻断主流程（try-catch 包裹）
- 不修改 `listActiveProblems` DAO 方法（不在本批次范围）

---

## 四、四闸验证结果

| 闸 | 命令 | 预期 | 实际 | 结果 |
|---|---|---|---|---|
| TypeScript | `npx tsc --noEmit` | exit 0，0 errors | exit 0，0 errors | ✅ PASS |
| ESLint | `npx eslint src/ --max-warnings 0` | exit 0，0 problems | exit 0，0 problems | ✅ PASS |
| Jest | `npx jest` | 1505 + 15 = **1520 全绿** | 75 suites / 1520 tests passed | ✅ PASS |
| 文档同步 | 完成报告已生成 | DESIGN-002-B3b-completion-report.md | 本文件已生成 | ✅ PASS |

**四闸全绿，可提交。**

### Jest 测试详情

```
Test Suites: 75 passed, 75 total
Tests:       1520 passed, 1520 total
Snapshots:   0 total
Time:        37.77 s
```

其中：
- `training-input-builder.test.ts`：15/15 passed（新增）
- `chat-service.test.ts`：42/42 passed（含 B1 阶段迁移写入链路测试 4 个，验证接入零回归）

---

## 五、真源对照（5/5 命中）

| # | 验收项 | 命中位置 | 证据 |
|---|---|---|---|
| 1 | training-evaluator 输出进入 system prompt | chat-service.ts L375-415 4.2.7 节 `messages.push({ role: 'system', content: summary.contextInjection })` | `buildEvaluationSummary(focusSyndromeId, trainingInput)` 调用后 `summary.contextInjection` 注入 messages |
| 2 | 数据不足时跳过注入 | training-input-builder.ts `if (diagnosisCount < MIN_DIAGNOSIS_COUNT_FOR_TREND) return null` + chat-service.ts `if (trainingInput) { ... } else if (__DEV__) console.log('数据不足')` | diagnosisCount<2 → null → chat-service 跳过 push，仅 DEV log |
| 3 | focus 症候优先评估 | chat-service.ts L379 `const focusSyndromeId = focusResult.activatedFocusId ?? activeProblems[0].syndrome_id` | 优先使用 `focusResult.activatedFocusId`，回退到 activeProblems[0] |
| 4 | failure 不阻断主流程 | chat-service.ts L382-414 `try { ... } catch (e) { if (__DEV__) console.warn(...) }` | try-catch 包裹整个 4.2.7 块，异常仅 warn |
| 5 | buildEvaluationSummary 被真实调用 | chat-service.ts L50 import + L392 调用点 | `import { buildEvaluationSummary } from './training-evaluator'` + `const summary = buildEvaluationSummary(focusSyndromeId, trainingInput)` |

**真源对照 5/5 全部命中。**

---

## 六、禁止事项核查

### 6.1 §3.2 列出的 10 个禁止文件全部未触碰

```bash
git diff HEAD~1 HEAD -- src/assets/skills/training-evaluation.ts \
                       src/services/training-evaluator.ts \
                       src/services/context-injector.ts \
                       src/services/diagnosis-service.ts \
                       src/services/phase-mapper-resolver.ts \
                       src/db/schema.ts \
                       src/db/migrations.ts \
                       src/db/dao/student-model-dao.ts \
                       src/db/dao/teaching-state-dao.ts \
                       src/services/skill-dispatcher.ts
```

预期输出：空（10 个禁止文件全部未触碰）。

### 6.2 §3.3 明确排除项遵守

| 排除项 | 遵守情况 |
|---|---|
| 不修改 diagnosis-service.ts（属 3c） | ✅ 未触碰，consecutiveFailedTrainings=0 占位保持 |
| 不实现 TrainingRecord 持久化（属 3c） | ✅ 未新增 TrainingRecord 类型或 DAO 方法 |
| 不实现 N3→N2 降级（属 3c） | ✅ 未引入降级逻辑 |
| 不接入 injectEngineResults（路径不通） | ✅ 改用直接调用 `buildEvaluationSummary` |
| 不修改 buildSystemPromptV2 | ✅ skill-dispatcher.ts 未触碰 |
| 不修改 training-evaluator.ts | ✅ 已就绪纯函数保持原样 |
| 不修改 context-injector.ts | ✅ 保留以备 3c 重构 |

### 6.3 §6.4 精确 git add

```bash
git add src/services/training-input-builder.ts \
        src/services/training-input-builder.test.ts \
        src/services/chat-service.ts \
        dev-docs/handover/reports/DESIGN-002-B3b-completion-report.md
```

**禁止** `git add .` / `git add -A` / `git add ./`（已遵守）。

---

## 七、与交接文档的偏差说明

按"防假完成"铁律，本批次在实现中发现 3 处与交接文档的偏差，已按"保守策略"处理：

### 7.1 偏差1：DiagnosisRecord 不存储 per-syndrome severity

**交接文档 §4.2 描述**：`severityInput.previousSeverity | teaching_history.DiagnosisRecord | 找到上一次含该 syndromeId 的诊断记录，取其 severity`

**实际真源**：[student-model-dao.ts:5-13](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts#L5-13) `DiagnosisRecord.syndromes` 是 `string[]`（仅 ID，不含 severity 对象）。每条 DiagnosisRecord 只存储 `maxSeverity`（跨所有症候的最大严重度，由 [diagnosis-service.ts:235-238](file:///d:/teacher/yuesheng-android/src/services/diagnosis-service.ts#L235-238) `reduce` 计算）。

**处理方式**：`previousSeverity` 取倒数第二条 DiagnosisRecord 的 `maxSeverity` 作为代理值。已在代码注释中明确标注。**不修改** diagnosis-service.ts 或 diagnosis-dao.ts（属 3c 范畴）。

**影响评估**：当一次诊断同时识别多个症候时，`previousSeverity` 可能高于该症候实际的历史严重度。这是数据源限制，3c 接入 TrainingRecord 时可补全 per-syndrome severity。

### 7.2 偏差2：listActiveProblems 不返回 created_at

**交接文档 §4.1 / §4.4 描述**：`activeProblemMeta: { currentSeverity: Severity; created_at: number }` + `created_at: focusProblem.created_at`

**实际真源**：[diagnosis-dao.ts:348-364](file:///d:/teacher/yuesheng-android/src/db/dao/diagnosis-dao.ts#L348-364) `listActiveProblems` 仅 SELECT `{ syndrome_id, syndrome_name, severity, confirmation_status, confirmed_at }`，未返回 `created_at`（虽然 active_problem 表的 schema 有此列）。

**处理方式**：
- `activeProblemMeta.created_at` 标记为**可选**（`created_at?: number`），保留字段以备 3c 扩展
- chat-service.ts 调用时不传 `created_at`（注释说明原因）
- 不修改 `listActiveProblems` DAO 方法（不在 §3.1 允许修改的文件清单内，避免顺手优化）

**影响评估**：`created_at` 在 §4.2 数据提取规则中无任何字段引用（grep 验证），不影响功能。

### 7.3 偏差3：测试用例 B4 调整

**交接文档 §5.2 B4 描述**：`单条诊断 → gapDays=0（无前次） | 非null`

**问题**：与 §4.3 "判定标准：minDataInput.diagnosisCount < 2 → 返回 null" 矛盾。单条诊断时 diagnosisCount=1 < 2 应返回 null，但 B4 期望 "非null"。

**处理方式**：B4 调整为"两条诊断时间戳相同 → gapDays=0"，保持 §4.3 一致性（diagnosisCount=2 → 非null）。测试代码注释中明确标注偏差。

### 7.4 偏差4：测试用例 D2 trend 标注

**交接文档 §5.2 D2 描述**：`activeProblemMeta 传入 L1 + 历史 L1 → ... trend=stable | 非null`

**问题**：`trend` 由 `buildEvaluationSummary` 中的 `classifySeverityTrend` 计算（不属于本函数输出）。当 occurrenceCount=2 且 severity 相同时，`classifySeverityTrend` 返回 `'worsening'`（反复出现规则），与 "stable" 标注不一致。

**处理方式**：D2 仅校验 input 字段正确性（`currentSeverity=L1, previousSeverity=L1`），不校验 `trend`（trend 是 buildEvaluationSummary 的输出）。测试代码注释中明确标注偏差。

---

## 八、Commit Message

```
DESIGN-002-B3b: wire training-evaluator output into chat context
```

---

## 九、遗留事项与后续批次

### 9.1 本批次未实现（按交接文档 §3.3 排除）

- **TrainingRecord 持久化** → 属 B3c 范畴（passCount / totalCount / consecutiveFailures / trainingCount 仍为 0 占位）
- **N3→N2 降级链路** → 属 B3c 范畴
- **consecutiveFailedTrainings 占位**（diagnosis-service.ts 中硬编码为 0） → 属 B3c 范畴
- **per-syndrome severity 存储** → 3c 可考虑扩展 DiagnosisRecord schema（当前 maxSeverity 为代理）

### 9.2 B3c 扩展位预留

- `activeProblemMeta.created_at` 字段已保留为可选，3c 扩展 `listActiveProblems` 时可直接传入
- `passRateInput` / `fsrsStability` / `consecutiveFailures` / `trainingCount` 等字段已留出接入位（值为 0 或 null），3c 实现 TrainingRecord 后只需修改 `buildTrainingInputForActiveSyndrome` 内部填充逻辑，chat-service 接入点无需改动

### 9.3 端到端验证建议（主对话验收时可考虑）

本批次已完成单元测试（15 用例）+ chat-service.test.ts 回归测试（42 用例）。建议主对话验收时额外验证：
- `__DEV__` 模式下 `[TrainingEval]` console.log 输出格式
- 数据不足场景（如全新会话首次诊断后立即对话）下跳过注入的实际行为
- 多症候同时活跃时 focus 选择的优先级正确性

---

## 十、附录

### 10.1 真源引用

- [training-evaluator.ts](file:///d:/teacher/yuesheng-android/src/services/training-evaluator.ts) L505-560 — `buildEvaluationSummary` 输入输出
- [context-injector.ts](file:///d:/teacher/yuesheng-android/src/services/context-injector.ts) L44-61 — `TrainingInjectionInput` 类型
- [student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts) L5-25 — `DiagnosisRecord` / `ConfirmationRecord`
- [chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts) L184-396 — activeProblems / focusResult 上下文
- [chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts) L324-396 — 跨轮次诊断锁定注入（4.2.7 节参照模式）
- [diagnosis-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/diagnosis-dao.ts) L348-364 — `listActiveProblems` 返回类型（无 created_at）
- [diagnosis-service.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-service.ts) L235-238 — `maxSeverity` 计算逻辑

### 10.2 历史任务引用

- [DESIGN-002-B3b 交接文档](file:///d:/teacher/yuesheng-android/dev-docs/handover/tasks/DESIGN-002-B3b-training-evaluator-wiring.md)
- [DESIGN-002-B3 审计](file:///d:/teacher/yuesheng-android/dev-docs/research/DESIGN-002-B3-scope-audit.md)
- [DESIGN-002 B3a 完成报告](file:///d:/teacher/yuesheng-android/dev-docs/handover/reports/DESIGN-002-B3a-completion-report.md)

### 10.3 设计原则引用

- project_memory: "不允许在方案外进行'顺手优化'"
- project_memory: "保守策略必须遵循：不确定内容价值时保留而非删除"
- project_memory: "防假完成铁律"
- project_memory: "Major system modifications must be implemented in sequential batches"
- project_memory: "禁止把已有项目当空项目重写，必须先做只读接管审计"

---

任务 ID：**DESIGN-002-B3b**
执行状态：**已完成（待主对话二次验收）**

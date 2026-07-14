# 展示层P0功能代码审查报告

**审查范围：** 诊断确认状态（P0-1）、训练结果状态（P0-2）、症候教学状态（P0-3）
**审查日期：** 2026-07-14
**审查人：** GStack Reviewer

---

## 一、文件审查结论

| # | 文件 | 结论 | 主要问题 |
|---|------|------|---------|
| 1 | `src/components/DiagnosisConfirmationBar.tsx` | 🟡 通过（有建议） | Props冗余、UI状态完整 |
| 2 | `src/components/PracticeResultIndicator.tsx` | 🟡 通过（有建议） | 逻辑完整但配置对象无显式类型 |
| 3 | `src/components/TeachingStateBadge.tsx` | 🟡 通过（有建议） | `state` 作为prop命名可读性一般 |
| 4 | `src/store/chat-store.ts` | 🔴 需修改 | 乐观更新缺失、`setTrainingResult` 未被调用 |
| 5 | `src/services/chat-service.ts` | 🔴 需修改 | 训练结果解析死代码、意图检测逻辑绕过store层 |
| 6 | `src/components/DiagnosisCard.tsx` | 🟡 需修改 | 未集成TeachingStateBadge显示教学状态 |
| 7 | `src/components/PracticeTaskCard.tsx` | 🔴 需修改 | 提交按钮文字为空 |
| 8 | `src/components/SyndromeTag.tsx` | 🟡 需修改 | 未复用TeachingStateBadge、色点语义被替换 |

---

## 二、具体问题清单

### 🔴 阻断问题

#### 🔴 B1：`PracticeTaskCard.tsx` 提交按钮文字缺失（功能性Bug）

**位置：** `src/components/PracticeTaskCard.tsx:112-113`

```tsx
<Text style={styles.submitButtonText}>
</Text>
```

**问题：** 提交按钮的 `<Text>` 节点内部完全为空，用户将看到一个没有文字的紫色按钮，无法识别其功能。

**期望：** 应显示 `"提交"` 或 `"提交答案"` 等文案。

**偏差：** 与架构方案无关，属于实现遗漏。

---

#### 🔴 B2：训练结果解析完全未集成到消息流（关键功能缺失）

**位置：** `src/services/chat-service.ts` + `src/store/chat-store.ts`

**问题：**
1. `parseTrainingResult` 函数虽然在 `chat-service.ts` 中实现，但**没有任何调用方**。根据架构方案 §4.3.2，该函数应在 `sendMessage` 的 `onComplete` 回调中被调用，用于解析AI回复中的训练结果标记。
2. `setTrainingResult` 虽然在 `chat-store.ts` 中定义，但**从未在消息流程中被调用**。
3. 这意味着 `PracticeResultIndicator` 组件永远无法自动显示训练结果，除非外部代码手动调用 `setTrainingResult`。

**期望（架构方案 §4.3.2）：**
```typescript
// 在 onComplete 回调中，解析训练结果
const trainingResult = parseTrainingResult(fullContent);
if (trainingResult && get().currentSubphase === 'FEEDBACK') {
  get().setTrainingResult(trainingResult);
}
```

**偏差：** 严重偏离架构方案的数据流设计，P0-2功能实际上未闭环。

---

#### 🔴 B3：`sendMessage` 中新增的诊断意图检测逻辑绕过Store层，造成状态竞争

**位置：** `src/services/chat-service.ts:100-121`

**问题：**
`sendMessage` 函数中新增了超出架构方案设计的诊断确认/质疑**意图检测**逻辑：
- 当用户消息包含 `"对的"`、`"同意"` 等关键词时，直接调用 `daoConfirmDiagnosis`
- 当用户消息包含 `"不同意"`、`"不对"` 等关键词时，直接调用 `daoDisputeDiagnosis`

**风险：**
1. **Store状态与数据库不一致：** DAO层被直接修改，但 `chat-store` 中的 `diagnosisConfirmationStatus` 不会同步更新。用户看到UI仍然是 `pending` 状态。
2. **双轨制冲突：** 该逻辑与 `DiagnosisConfirmationBar` 的显式按钮确认流程并存。如果用户点击"认同"按钮的同时，其消息内容又触发了确认意图检测，可能导致重复确认或 `appendTeachingHistory` 重复写入。
3. **误匹配风险：** 关键词匹配非常粗糙（如用户说"**不**同意你的看法，但我**确实**有这个问题"，可能同时触发确认和质疑）。

**期望：** 架构方案 §1.1 的数据流设计是：用户点击按钮 → store action → service → DAO。没有设计基于自然语言关键词的自动确认机制。

**偏差：** 新增功能超出架构方案范围，且破坏了分层架构的数据一致性。

---

### 🟡 警告问题

#### 🟡 W1：`DiagnosisCard.tsx` 未在展开区显示教学状态

**位置：** `src/components/DiagnosisCard.tsx`

**问题：** 架构方案 Task 3 明确要求：
> "Modify: `src/components/DiagnosisCard.tsx` - 展开区显示状态"

当前 `DiagnosisCard` 在展开区的 `syndromeHeader` 中仅渲染了 `<SyndromeTag name={s.name} severity={s.severity} />`，未传递 `teachingState`，也未使用 `TeachingStateBadge`。

**期望：** 每个症候块应在 `SyndromeTag` 旁边或通过 `TeachingStateBadge` 显示当前教学状态。

---

#### 🟡 W2：`SyndromeTag.tsx` 未复用 `TeachingStateBadge`，且内联复制了色点逻辑

**位置：** `src/components/SyndromeTag.tsx`

**问题：**
1. `SyndromeTag` 自行内联定义了 `TEACHING_STATE_COLORS` 和色点渲染逻辑，与 `TeachingStateBadge` 中的 `STATE_CONFIG` 完全重复。
2. 架构方案 §3.3 明确设计 `TeachingStateBadge` 作为可复用组件在 `SyndromeTag`、`DiagnosisCard`、`SyndromeDetailModal` 中使用。

**期望：** `SyndromeTag` 应引入并渲染 `<TeachingStateBadge state={teachingState} size="sm" />`，而不是自己画点。

---

#### 🟡 W3：`SyndromeTag` 中教学状态颜色替换了严重程度颜色

**位置：** `src/components/SyndromeTag.tsx:30`

```tsx
const dotColor = teachingState ? TEACHING_STATE_COLORS[teachingState] : color;
```

**问题：** 当 `teachingState` 存在时，色点颜色从严重程度颜色（L1绿/L2黄/L3红）变为教学状态颜色（黄/蓝/绿/灰）。这**改变了原有色点的语义**——用户无法再通过色点快速识别症候严重程度。

**期望：** 按照架构方案，教学状态色点应**额外显示**在Tag旁边，而不是替换原有的严重程度指示器。

---

#### 🟡 W4：`confirmDiagnosis` / `disputeDiagnosis` 缺少乐观更新和回滚

**位置：** `src/store/chat-store.ts:360-400`

**问题：** 架构方案 §6.1 明确将 "确认状态同步延迟" 列为风险项，缓解措施为：
> "确认操作采用乐观更新，失败时回滚"

当前实现是先调用service，成功后更新store。如果网络或DB操作耗时较长，用户点击按钮后UI不会有即时反馈，体验较差。

**期望：** 点击后立即更新 `diagnosisConfirmationStatus` 为预期状态，如果service调用失败则回滚到之前状态。

---

#### 🟡 W5：`loadSyndromeTeachingStates` 加载失败静默处理

**位置：** `src/store/chat-store.ts:406-416`

**问题：** 加载失败时仅打印 `console.warn`，没有更新 `error` 状态。store中已有 `error` 字段用于展示错误信息，用户无法感知加载失败。

**期望：** 至少应 `set({ error: '加载教学状态失败' })`，或提供重试机制。

---

#### 🟡 W6：`DiagnosisConfirmationBar` 接收冗余Props

**位置：** `src/components/DiagnosisConfirmationBar.tsx:27-35`

**问题：** `syndromeId` 和 `severity` 被接收但标记为未使用（`_syndromeId`、`_severity`）。虽然接口是架构方案定义的，但组件内部确实不需要这两个值。`syndromeName` 已足够显示提示文案。

**建议：** 如果确认未来也不会用到，可从接口中移除，或保持接口但移除组件内部的下划线前缀（在TS中无实际作用）。

---

### 🟢 建议问题

#### 🟢 S1：`TeachingStateBadge` prop命名可读性

**位置：** `src/components/TeachingStateBadge.tsx:6`

```tsx
state: TeachingState;
```

**建议：** `state` 在React上下文中容易与组件状态混淆，建议改名为 `teachingState` 或 `status`。

---

#### 🟢 S2：`RESULT_CONFIG` 缺少显式类型标注

**位置：** `src/components/PracticeResultIndicator.tsx:17-36`

**建议：** 为 `RESULT_CONFIG` 添加显式类型，如 `Record<'passed' | 'partial' | 'failed', { ... }>`，增强类型安全性。

---

#### 🟢 S3：`parseTrainingResult` 为死代码

**位置：** `src/services/chat-service.ts:436-461`

**建议：** 在 🔴B2 修复之前，该函数无任何调用方。修复B2时应一并集成。

---

## 三、与架构师方案的偏差对比

| 架构要求 | 实际实现 | 偏差等级 |
|---------|---------|---------|
| Store新增 `diagnosisConfirmationStatus` / `trainingResult` / `syndromeTeachingStates` | ✅ 已实现 | 无 |
| Store新增 Actions（confirmDiagnosis / disputeDiagnosis / setTrainingResult / loadSyndromeTeachingStates） | ✅ 已实现 | 无 |
| 会话切换时清空P0状态 | ✅ 已实现 | 无 |
| Service新增 `confirmDiagnosis` / `disputeDiagnosis` | ✅ 已实现 | 无 |
| Service新增 `parseTrainingResult` | ✅ 已实现，但**未集成到sendMessage** | 🔴 高 |
| Service新增 `loadSyndromeTeachingStates` | ✅ 已实现 | 无 |
| `sendMessage` 中解析训练结果并调用 `setTrainingResult` | ❌ 未实现 | 🔴 高 |
| `DiagnosisConfirmationBar` Props接口 | ✅ 完全匹配 | 无 |
| `PracticeResultIndicator` Props接口 | ✅ 完全匹配 | 无 |
| `TeachingStateBadge` Props接口 | ✅ 完全匹配 | 无 |
| `DiagnosisCard` 集成ConfirmationBar | ✅ 已集成 | 无 |
| `DiagnosisCard` 展开区显示教学状态 | ❌ 未集成TeachingStateBadge | 🟡 中 |
| `PracticeTaskCard` 集成PracticeResultIndicator | ✅ 已集成 | 无 |
| `SyndromeTag` 集成色点 | ⚠️ 内联实现，未复用TeachingStateBadge | 🟡 中 |
| 乐观更新+失败回滚（§6.1） | ❌ 未实现 | 🟡 中 |
| 意图检测自动确认/质疑（§4.3.2） | ❌ 架构方案**未设计**该功能，但代码中新增 | 🔴 高 |

---

## 四、安全性与竞态条件评估

### 4.1 数据竞争风险

**风险点：** `chat-service.ts:100-121` 的意图检测逻辑。

当用户发送消息时，`sendMessage` 会在流式调用LLM**之前**同步调用DAO修改数据库。如果用户同时点击了 `DiagnosisConfirmationBar` 的按钮，两个操作可能并发修改 `active_problem` 表同一行的状态，虽然SQLite在单线程环境下有串行保证，但store层状态与DB状态的不一致会导致UI显示错误。

### 4.2 状态污染风险

**风险点：** `trainingResult` 未在会话切换或新建会话时持久化，但当前实现在 `switchSession` 和 `createAndSwitchSession` 中会将其重置为 `null`，这一点是正确的。然而，如果用户在同一个会话中进行了多次练习，`trainingResult` 会一直保留上一次的结果，直到下一次 `setTrainingResult` 被调用。由于 🔴B2 的存在，`setTrainingResult` 从未在消息流中被调用，所以该状态实际上始终为 `null`。

### 4.3 内存泄漏风险

**评估：** 无发现。新建组件均为纯展示组件，无 `useEffect` 订阅或定时器。

---

## 五、整体质量评分

| 维度 | 得分 | 说明 |
|------|------|------|
| 架构符合度 | 55/100 | 核心数据流（训练结果解析）未闭环，新增未设计的意图检测逻辑，TeachingStateBadge复用不足 |
| 类型安全 | 85/100 | TypeScript类型基本完整，无`any`滥用，个别配置对象可加强显式类型 |
| 代码质量 | 60/100 | 存在死代码、重复逻辑、功能性UI Bug、Props冗余 |
| 与现有代码兼容性 | 65/100 | Store扩展优雅，但chat-service中sendMessage的意图检测逻辑破坏了分层一致性 |
| 安全性 | 70/100 | 存在Store与DB状态不一致风险，无内存泄漏 |
| **综合评分** | **62/100** | P0功能组件接口设计正确，但关键数据流未连接，存在阻断性Bug和架构偏差 |

---

## 六、修复优先级建议

### 第一阶段（必须修复，阻断上线）
1. **🔴 B1：** `PracticeTaskCard.tsx` 补充提交按钮文字
2. **🔴 B2：** 在 `chat-store.ts` 的 `sendMessage` → `onComplete` 中集成 `parseTrainingResult` 并调用 `setTrainingResult`
3. **🔴 B3：** 移除 `chat-service.ts` 中 `sendMessage` 里的意图检测逻辑（或将其移至UI层，通过显式按钮触发，而非关键词匹配）

### 第二阶段（强烈建议修复）
4. **🟡 W1 + W2 + W3：** `DiagnosisCard` 和 `SyndromeTag` 正确集成 `TeachingStateBadge`，保持严重程度色点语义不变
5. **🟡 W4：** `confirmDiagnosis` / `disputeDiagnosis` 实现乐观更新和回滚
6. **🟡 W5：** `loadSyndromeTeachingStates` 失败时更新 `error` 状态

### 第三阶段（可选优化）
7. **🟢 S1：** `TeachingStateBadge` prop改名
8. **🟢 S2：** `RESULT_CONFIG` 添加显式类型
9. **🟡 W6：** 清理 `DiagnosisConfirmationBar` 冗余Props

---

*本报告仅作为审查结论，不对代码进行修改。问题由工程师在下一阶段修复。*

---

## 七、阻断问题复验报告

**复验日期：** 2026-07-14
**复验人：** GStack Reviewer
**复验范围：** 第一阶段3个阻断问题（B1、B2、B3）

### 🔴 B1：PracticeTaskCard 提交按钮文字为空

| 检查项 | 状态 | 说明 |
|-------|------|------|
| 提交按钮是否有文字"提交作答" | ✅ 通过 | `src/components/PracticeTaskCard.tsx:112-114` 已包含"提交作答"文字 |

**代码验证：**
```tsx
<Text style={styles.submitButtonText}>
  提交作答
</Text>
```

---

### 🔴 B2：训练结果解析未集成到消息流

| 检查项 | 状态 | 说明 |
|-------|------|------|
| `parseTrainingResult` 是否在 `sendMessage` 的 `onComplete` 中被调用 | ✅ 通过 | 第314行已调用 `parseTrainingResult(displayContent)` |
| 调用 `setTrainingResult` 的逻辑是否正确 | ✅ 通过 | 第315-316行在 `currentSubphase === 'FEEDBACK'` 时正确调用 |

**代码验证：**
```typescript
const trainingResult = parseTrainingResult(displayContent);
if (trainingResult && useChatStore.getState().currentSubphase === 'FEEDBACK') {
  useChatStore.getState().setTrainingResult(trainingResult);
}
```

---

### 🔴 B3：sendMessage中的意图检测逻辑绕过Store

| 检查项 | 状态 | 说明 |
|-------|------|------|
| 第100-121行的自动确认/质疑逻辑是否已移除 | ✅ 通过 | 该区域已替换为活跃症候上下文注入逻辑 |
| 是否有直接调用DAO但不同步Store的代码 | ✅ 通过 | 未发现基于关键词的自动确认/质疑逻辑 |

**代码验证：**
```typescript
// 2.5 获取活跃症候（用于跨轮次上下文注入）
const activeProblems = await listActiveProblems(sessionId);
```

---

## 八、复验结论

### 整体结论：✅ 可以进入QA

| 问题编号 | 问题描述 | 修复状态 |
|---------|---------|---------|
| B1 | 提交按钮文字为空 | ✅ 已修复 |
| B2 | 训练结果解析未集成到消息流 | ✅ 已修复 |
| B3 | 意图检测逻辑绕过Store | ✅ 已修复 |

**评估：** 3个阻断问题均已修复，代码实现符合架构方案要求。可以进入QA测试阶段。

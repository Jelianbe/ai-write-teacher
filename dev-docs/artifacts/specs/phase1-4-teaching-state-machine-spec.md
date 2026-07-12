# Spec: Phase 1.4 教学状态机

## 元信息
- 日期：2026-07-12
- Agent：产品官
- 关联 Phase：Phase 1.4
- 关联 Task：Task 1.6（教学状态机迁移规则）/ Task 1.7（各阶段行为指引）

## 需求背景

Phase 1.3（诊断解析器）已打通"LLM 输出 → 结构化提取 → 持久化 → 下轮注入"的数据闭环。AI 教练现在能"记住"诊断结果。但存在一个核心问题：

**当前阶段迁移完全"信任 LLM 建议"，没有任何规则校验。**

具体表现：
1. **无迁移合法性校验**：`commitDiagnosis` 中 `if (result.suggested_phase)` 时直接 UPDATE `teaching_state.current_phase`，允许 P0→P2 跳级、P2→P0 回退等不合法迁移。LLM 可能因为上下文理解偏差给出不合理的阶段建议。

2. **teaching-strategy.ts 缺乏分阶段行为指引**：3.2 节"教学三阶段"是单轮对话内的隐性流程（建立投入→暴露问题→诊断与引导），与 `TeachingPhase` 枚举（P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP）不是一一对应。LLM 不知道每个状态机阶段应该做什么、何时建议迁移。

3. **阶段信息对用户不可见**：`current_phase` 存在 DB 但 UI 不显示。用户不知道自己处于哪个教学阶段，缺乏进度感知。

本 Phase 解决的核心问题：**让教学阶段迁移有规则可依、LLM 有阶段行为指引可循、用户有阶段进度感知**。

## 用户故事

### 主故事
作为写作者，我希望 AI 教练的教学是递进深入的——先建立投入（P0），再暴露问题（P1），最后进入诊断训练循环（P2）——每个阶段有明确的教学重点，阶段迁移有规则保障不会乱跳，以便我感受到教学是循序渐进的而非杂乱无章的。

### 子故事 1（迁移规则校验）
作为 AI 教练系统，我希望当 LLM 建议"从 P0 迁移到 P2"时，系统能识别这是不合法的跳级迁移并拒绝写入（降级为保持当前阶段），以便教学阶段的演进遵循 P0→P1→P2 的单向递进规则，不会因 LLM 偶发的不合理建议而乱跳。

### 子故事 2（分阶段行为指引）
作为 AI 教练系统，我希望 system prompt 中有明确的内容指导 LLM 在不同教学阶段（P0/P1/P2）应该做什么、不该做什么、何时建议迁移到下一阶段，以便 LLM 的教学行为与当前阶段匹配，而非所有阶段都用同一套打法。

### 子故事 3（阶段进度可见）
作为写作者，我希望在对话页能看到当前处于哪个教学阶段（如"建立投入" / "暴露问题" / "训练循环"），以便我知道自己在教学流程中的位置，感知到教学的推进。

## 核心问题（灵魂拷问记录）

### Q1 真实需求在哪里？

真实需求不是"实现一个状态机库"或"画一张状态迁移图"——这些是手段。真实需求是：**当用户和 AI 教练对话到第 5 轮时，AI 的教学行为和第 1 轮有所不同——第 1 轮在建立投入（倾听、确认），第 5 轮在训练循环（诊断、练习、反馈），这种递进是可预期的、有规则的**。

行为证据：
- 当前 `commitDiagnosis` 的 `if (result.suggested_phase)` 直接写入，无校验。LLM 可能在第 1 轮就建议 P2，导致教学跳过"建立投入"和"暴露问题"直接进入训练循环。
- teaching-strategy.ts 没有分阶段指引。LLM 在 P0 阶段可能就开始诊断（应该先倾听），在 P2 阶段可能还在问"你觉得呢"（应该给训练任务）。
- `current_phase` 存在 DB 但 UI 不显示，用户无法感知阶段变化。

### Q2 现状 workaround 成本？

当前的 workaround 是"信任 LLM"。成本：
- LLM 偶发的不合理 suggested_phase 会被直接写入，阶段混乱
- LLM 缺乏阶段行为指引，教学行为所有阶段一致（无递进感）
- 用户无法感知教学进度，体验上像"每次都从头来"

### Q3 谁迫切需要？

1. **开发者自己**：Phase 1.4 是教学链路"诊断→训练"闭环的最后一块拼图。Phase 1.3 让 AI 记住诊断，Phase 1.4 让 AI 基于诊断驱动阶段迁移和教学行为变化。
2. **任何持续使用 App 的写作者**：用户使用教练的核心期待是"越练越深"。如果教学阶段不递进，用户感觉"一直在原地踏步"。

### Q4 最小可付费版本？

能想象的最小切入点：
- **迁移规则校验**：纯函数 `validatePhaseTransition(current, suggested)` → 合法则采纳，不合法则拒绝（保持当前阶段）。P0→P1→P2 单向递进，拒绝跳级和回退。
- **分阶段行为指引**：在 teaching-strategy.ts 新增 3.9 节"教学阶段行为指引"，按 P0/P1/P2 分别说明教学重点、禁止行为、迁移信号。
- **阶段进度可见**：在对话页 header 显示当前阶段（文字标签，非完整 UI）。
- **阶段注入 system prompt**：buildSystemPrompt 已接收 phase 参数，确保 LLM 知道当前阶段（已有能力，只需在 prompt 中强调）。

砍掉：subphase 管理、entry/exit action、阶段迁移的复合条件判断（如"诊断出 ≥2 个 L2 症候才允许 P1→P2"）、阶段历史记录、手动阶段切换 UI。

---

## In Scope（P0 必做）

### 1. 阶段迁移规则校验
- 新增纯函数 `validatePhaseTransition(current: TeachingPhase, suggested: TeachingPhase): boolean`
- 规则：P0→P1 合法、P1→P2 合法、P0→P2 不合法（跳级）、P2→P1/P2→P0 不合法（回退）、同阶段（P0→P0）合法（无迁移）
- `commitDiagnosis` 调用 `validatePhaseTransition`：合法才写入 `teaching_state.current_phase`，不合法则保持当前阶段（`__DEV__` 下 warn 日志）
- `sessions.diagnosis_summary.current_phase` 同步处理：合法迁移用 suggested_phase，不合法用 current_phase

### 2. 分阶段行为指引（修改 teaching-strategy.ts）
- 新增 **3.9 节"教学阶段行为指引"**，按 P0/P1/P2 分别说明：
  - **P0_ENGAGE（建立投入）**：教学重点是倾听、总结确认、建立信任。禁止诊断（用户还没说完）。迁移信号：用户确认"对""是的"或主动展示写作文本。
  - **P1_WORLD（暴露问题）**：教学重点是提问引导用户自己发现问题。可开始隐性诊断但暂不训练。迁移信号：首次诊断出症候（诊断块中有 syndromes）。
  - **P2_PRACTICE_LOOP（训练循环）**：教学重点是诊断→训练→反馈→新问题。可主动给练习任务。无迁移信号（终态阶段）。
- 3.8 节诊断输出协议中 `suggested_phase` 的使用说明更新：仅在迁移信号出现时建议迁移，日常对话不填。

### 3. 阶段进度 UI
- 对话页 header 显示当前阶段文字标签（如"建立投入" / "暴露问题" / "训练循环"）
- 阶段变化时 UI 自动更新（chat-store 的 currentPhase 已存在，需确保 commitDiagnosis 后刷新）
- 样式：简洁文字标签，位于 header 左侧或态度指示器旁

### 4. 阶段迁移后 chat-store 状态刷新
- `commitDiagnosis` 写入 `teaching_state.current_phase` 后，chat-store 的 `currentPhase` 需要刷新
- 在 `onComplete` 回调中增加：重新读取 `teaching_state.current_phase` 并 set 到 store

---

## Out of Scope（明确不做）

1. **current_subphase 管理**：不写入或维护 subphase 字段。schema 有字段但 Phase 1.4 不使用（推后续 Phase）。
2. **entry/exit action**：不实现"进入 P1 时执行 X""离开 P0 时执行 Y"等钩子逻辑。
3. **阶段迁移的复合条件判断**：不实现"诊断出 ≥2 个 L2 症候才允许 P1→P2"等基于 active_problem 的自动迁移条件。迁移仍由 LLM suggested_phase 驱动，系统只做合法性校验。
4. **阶段历史记录**：不记录"何时从 P0 迁移到 P1"的历史。diagnosis_results 表的 suggested_phase 字段可追溯，但不单独建表记录迁移历史。
5. **手动阶段切换 UI**：不提供用户手动切换阶段的入口。阶段迁移完全由 LLM 建议 + 系统校验。
6. **阶段回退**：不实现 P2→P0 的"新作品重置"逻辑（当前 1 会话 1 阶段，新会话自然从 P0 开始）。
7. **阶段驱动的 skill 动态加载**：不基于 current_phase 动态加载/卸载 skill。所有阶段加载相同的 5 core + 1 attitude skill。
8. **阶段迁移通知 UI**：不弹窗或 Toast 通知"已进入 P1 阶段"。阶段变化只通过 header 标签更新体现。
9. **subphase 相关的 skill 内容**：teaching-strategy.ts 不为 subphase 编写指引（因为不实现 subphase）。
10. **阶段迁移的 A/B 测试**：不对比"有校验 vs 无校验"的教学效果差异。

---

## 验收标准（DoD）

### 迁移规则（3 条）

**DoD-1：validatePhaseTransition 纯函数实现**
- 函数签名：`validatePhaseTransition(current: TeachingPhase, suggested: TeachingPhase): boolean`
- 规则：P0→P1=true、P1→P2=true、P0→P0/P1→P1/P2→P2=true（同阶段无迁移）、P0→P2=false（跳级）、P2→P1=false、P2→P0=false、P1→P0=false（回退）
- 纯函数，无副作用，不依赖 DB
- 验证方式：代码检查 + 构造 8 种迁移组合断言返回值

**DoD-2：commitDiagnosis 接入迁移校验**
- `commitDiagnosis` 中 `if (result.suggested_phase)` 时调用 `validatePhaseTransition(currentPhase, result.suggested_phase)`
- 合法：写入 suggested_phase 到 teaching_state.current_phase + sessions.diagnosis_summary.current_phase
- 不合法：保持 currentPhase 不变，`__DEV__` 下 console.warn 记录拒绝原因
- 验证方式：代码检查 commitDiagnosis 第 4 步；构造不合法迁移场景确认 current_phase 未变

**DoD-3：sessions.diagnosis_summary.current_phase 与 teaching_state.current_phase 一致**
- 合法迁移：两表都写入 suggested_phase
- 不合法迁移：两表都保持 currentPhase
- 验证方式：代码检查事务内两处 UPDATE 使用的 phase 变量一致

### 行为指引（2 条）

**DoD-4：teaching-strategy.ts 新增 3.9 节**
- 新增 `### 3.9 教学阶段行为指引` 章节
- 按 P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP 三阶段分别说明：教学重点、禁止行为、迁移信号
- 新增内容不破坏 3.1-3.8 节结构和内容
- 验证方式：Read teaching-strategy.ts，确认 3.9 节存在且内容完整；grep `3.9` 在文件中出现；现有 3.8 节内容未被修改

**DoD-5：3.8 节 suggested_phase 使用说明更新**
- 3.8 节中 `suggested_phase` 的说明更新为：仅在迁移信号出现时建议迁移（P0→P1 用户确认、P1→P2 首次诊断出症候），日常对话不填 suggested_phase
- 验证方式：Read teaching-strategy.ts 3.8 节，确认 suggested_phase 说明已更新

### 阶段进度 UI（3 条）

**DoD-6：对话页 header 显示阶段标签**
- header 区域显示当前阶段文字："建立投入"（P0）/ "暴露问题"（P1）/ "训练循环"（P2）
- 标签样式简洁（文字 + 可选小图标/色点），不抢眼
- 验证方式：uiautomator dump 对话页，搜索阶段文字标签

**DoD-7：阶段变化后 UI 自动更新**
- `commitDiagnosis` 写入新阶段后，下一次 `loadMessages` 或 `onComplete` 时 chat-store 的 `currentPhase` 刷新
- UI 标签随 currentPhase 变化自动更新
- 验证方式：代码检查 onComplete 回调中 currentPhase 刷新逻辑；模拟阶段迁移后 UI dump 确认标签变化

**DoD-8：阶段标签不暴露内部枚举值**
- UI 显示的是中文文字（"建立投入"等），不显示 P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP 枚举值
- 验证方式：uiautomator dump 搜索 "P0_ENGAGE" / "P1_WORLD" / "P2_PRACTICE_LOOP" → 0 匹配

### 集成（2 条）

**DoD-9：onComplete 回调刷新 currentPhase**
- chat-store 的 onComplete 回调中增加：重新读取 `teaching_state.current_phase` 并 set 到 store
- 或：chat-service 的 onComplete 回调签名扩展，返回新阶段信息
- 验证方式：代码检查 onComplete 回调实现，确认 currentPhase 刷新逻辑

**DoD-10：不合法迁移不阻断诊断写入**
- `validatePhaseTransition` 返回 false 时，只跳过 phase 写入，不跳过 diagnosis_results / active_problem / diagnosis_summary 的其他字段写入
- 诊断数据正常持久化，只是阶段不迁移
- 验证方式：代码检查 commitDiagnosis 事务，确认不合法迁移时诊断数据仍写入

### 安全与性能（2 条）

**DoD-11：阶段标签不暴露内部编号**
- UI 阶段标签不含 P001-P010 / A001-A012 等内部编号（V-03 合规）
- 验证方式：uiautomator dump 搜索内部编号正则 `[PAIHE]\d{3}` → 0 匹配

**DoD-12：tsc 编译 0 错误，迁移校验不阻塞 UI**
- `npx tsc --noEmit` 退出码 0
- `validatePhaseTransition` 是纯函数，耗时 < 1ms
- `commitDiagnosis` 是 async 函数，不阻塞 UI
- 验证方式：运行 tsc；代码检查 validatePhaseTransition 实现

---

## 技术约束

1. **复用已有 DAO**：`teaching-state-dao.ts` 的 `updatePhase` 函数已存在但未被调用，Phase 1.4 可考虑改用此函数（或在 commitDiagnosis 内联 SQL，保持现状）。不新增 DAO 文件。
2. **复用已有类型**：`TeachingPhase` 类型已定义，不新增类型文件。
3. **不修改 DB schema**：teaching_state 表结构不改动。current_subphase 字段保持 NULL。
4. **不修改 buildSystemPrompt 签名**：buildSystemPrompt 已接收 phase 参数，Phase 1.4 不改签名。phase 信息通过 teaching-strategy.ts 的 3.9 节指引 LLM，而非在 prompt 中动态注入"当前阶段是 P0"。
5. **迁移校验在 DAO 层**：`validatePhaseTransition` 纯函数可放在 `src/services/` 或 `src/utils/`，在 `commitDiagnosis` 内调用。

---

## 风险

### R1：LLM 不遵守阶段行为指引
- **风险**：teaching-strategy.ts 3.9 节指引是"软约束"，LLM 可能在 P0 阶段就开始诊断（不遵守"禁止诊断"）。
- **缓解**：P0 阶段不强制阻断 LLM 行为，通过指引引导。若 LLM 在 P0 诊断并返回 suggested_phase=P1，系统校验通过（P0→P1 合法），顺水推舟迁移。
- **接受度**：P0 可接受 LLM 不完美遵守。后续可考虑在 prompt 中强化（如"当前处于 P0 阶段，你的首要任务是倾听"）。

### R2：阶段迁移过于保守
- **风险**：严格单向递进可能导致用户长期停留在 P0（LLM 不建议迁移）。
- **缓解**：3.9 节明确迁移信号（用户确认"对""是的"），引导 LLM 适时建议迁移。
- **接受度**：P0 可接受。后续可加"自动迁移"（如 P0 停留 ≥5 轮自动迁 P1）。

### R3：UI 阶段标签位置冲突
- **风险**：header 已有态度指示器（右侧），阶段标签可能位置冲突。
- **缓解**：阶段标签放 header 左侧或标题旁，态度指示器保持右侧。
- **接受度**：UI 布局问题，审查阶段确认。

---

**签名**：产品官 / 2026-07-12

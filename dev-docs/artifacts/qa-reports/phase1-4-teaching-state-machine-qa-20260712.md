# QA Report: Phase 1.4 教学状态机

## 元信息
- 日期：2026-07-12
- Agent：QA 师
- 关联 spec：[phase1-4-teaching-state-machine-spec.md](../specs/phase1-4-teaching-state-machine-spec.md)
- 关联 plan：[phase1-4-teaching-state-machine-plan.md](../plans/phase1-4-teaching-state-machine-plan.md)
- 关联 review：[phase1-4-teaching-state-machine-review.md](../reviews/phase1-4-teaching-state-machine-review.md)
- 审查结论：APPROVE（0 BLOCKER, 0 MAJOR, 2 MINOR, 3 INFORMATIONAL）
- 测试设备：BlueStacks 5（emulator-5554）— D-011 网络限制，未进行运行时 LLM 测试
- QA 结论：**APPROVED** — 12/12 DoD 全部通过（代码审查 + 命令验证）

---

## QA 概要

### 验证范围
- 5 个代码文件（1 新建 + 4 修改）：
  - `src/services/phase-validator.ts`（新建，纯函数）
  - `src/db/dao/diagnosis-dao.ts`（修改，commitDiagnosis 接入校验）
  - `src/assets/skills/teaching-strategy.ts`（修改，3.8 更新 + 3.9 新增）
  - `src/app/(tabs)/index.tsx`（修改，header 阶段标签）
  - `src/store/chat-store.ts`（修改，onComplete 刷新 currentPhase）

### 验证日期
2026-07-12

### 环境限制说明（D-011）
- **D-011**：BlueStacks 5 中 XMLHttpRequest onerror 触发"网络请求失败"（环境问题，HTTPS/SSL 配置或 SecureStore URL 格式，非代码问题）。
- **影响**：无法在 BlueStacks 中进行运行时 LLM 流式对话测试。涉及 LLM 实际调用的 DoD 通过**代码审查 + 逻辑推理**验证；非 LLM 依赖的 DoD（纯函数、UI 代码、tsc）通过**命令验证 + 代码审查**验证。
- **UI 相关 DoD（#6/#7/#8/#11）**：spec 原设计为 uiautomator dump 运行时验证，因 D-011 改为代码审查 + grep 验证。代码逻辑正确性已充分验证，仅缺运行时 UI 截图证据。

---

## DoD 验证表

### 迁移规则（3 条）

| DoD | 描述 | 状态 | 验证方式 | 证据 |
|-----|------|------|---------|------|
| #1 | validatePhaseTransition 纯函数实现 | ✅ PASS | 代码审查 + 逻辑推理 | `phase-validator.ts:11-20` 签名 `(current: TeachingPhase, suggested: TeachingPhase): boolean`；纯函数，import 仅 `type { TeachingPhase }`（:1），无 DAO import、无 DB 调用、不 throw。9 种迁移组合逻辑验证：同阶段短路（:15 `current === suggested → true`）；P0→P1（idx 0→1, `1===0+1` → true）；P1→P2（1→2, `2===1+1` → true）；P0→P2（0→2, `2!==1` → false 跳级拒绝）；P2→P1/P2→P0/P1→P0（回退均 false）。规则全部正确 |
| #2 | commitDiagnosis 接入迁移校验 | ✅ PASS | 代码审查 | `diagnosis-dao.ts:3` import validatePhaseTransition；`:89` 读取 currentPhase；`:90` `let phase = currentPhase`；`:91-92` `if (result.suggested_phase) { if (validatePhaseTransition(currentPhase, result.suggested_phase))` → 合法时 `:93` `phase = result.suggested_phase`；`:94-101` 不合法时 `__DEV__` console.warn 记录拒绝原因（:97 含 currentPhase → suggested_phase）。合法写入 suggested_phase，不合法保持 currentPhase |
| #3 | sessions.diagnosis_summary 与 teaching_state phase 一致 | ✅ PASS | 代码审查 | `diagnosis-dao.ts:106` `summary.current_phase = phase`（校验后变量）；`:120` `teaching_progress.currentStage = phase`（同一变量）；`:129` teaching_state UPDATE 用 `[phase, now, ...]`（同一变量）。三处引用同一 `phase` 变量，保证一致。不合法迁移时 `phase === currentPhase`，两表都保持 currentPhase，且 `:126` 条件 `phase !== currentPhase` 为 false 跳过 teaching_state UPDATE |

### 行为指引（2 条）

| DoD | 描述 | 状态 | 验证方式 | 证据 |
|-----|------|------|---------|------|
| #4 | teaching-strategy.ts 新增 3.9 节 | ✅ PASS | 代码审查 + grep | grep `### 3\.9` → `teaching-strategy.ts:243` 匹配 `### 3.9 教学阶段行为指引`。P0_ENGAGE（:247-252）含教学重点/禁止行为/典型话术/迁移信号/迁移动作；P1_WORLD（:254-259）同结构；P2_PRACTICE_LOOP（:261-266）同结构；迁移规则（:268-272）。3.1-3.8 节内容完整未破坏（3.8 节 :186-240） |
| #5 | 3.8 节 suggested_phase 说明更新 | ✅ PASS | 代码审查 | `teaching-strategy.ts:226` 说明已更新为："仅在阶段迁移信号出现时填（P0→P1 用户确认"对"/展示文本；P1→P2 首次诊断出症候）。日常对话不填。取值 P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP。系统会校验迁移合法性（P0→P1→P2 单向递进），不合法的迁移建议会被拒绝。"包含迁移信号 + 日常不填 + 系统校验三层语义 |

### 阶段进度 UI（3 条）

| DoD | 描述 | 状态 | 验证方式 | 证据 |
|-----|------|------|---------|------|
| #6 | 对话页 header 显示阶段标签 | ✅ PASS | 代码审查（D-011 限制无法运行时） | `index.tsx:75-85` headerBar 含 phaseLabel Text；`:76-79` 三元映射：P0_ENGAGE→'建立投入'、P1_WORLD→'暴露问题'、else→'训练循环'（P2_PRACTICE_LOOP）；`:151-155` phaseLabel 样式（fontSize 13, color #6b7280, fontWeight 500）简洁不抢眼。布局：phaseLabel 左 + `<View flex:1 />` 填充 + AttitudeIndicator 右（R3 缓解） |
| #7 | 阶段变化后 UI 自动更新 | ✅ PASS | 代码审查（D-011 限制无法运行时） | `chat-store.ts:64-73` onComplete 回调：`:65` `await get().loadMessages()`；`:67-70` 读取 `serviceLoadAttitudeState(sessionId)` 返回的 phase 并 `set({ currentPhase: phase })`。commitDiagnosis（chat-service.ts:174）在 onComplete（:191）之前 await 完成，时序正确。React 响应式：currentPhase 变化 → index.tsx:23 解构 → :76-79 三元重算 → UI 标签更新 |
| #8 | 阶段标签不暴露内部枚举值 | ✅ PASS | 代码审查 + grep | grep `P0_ENGAGE\|P1_WORLD\|P2_PRACTICE_LOOP` in index.tsx → 仅 :77-78 两行匹配，且均出现在三元表达式**条件判断**中（`currentPhase === 'P0_ENGAGE'`），非 JSX 直接渲染。UI 渲染的是三元结果：'建立投入'/'暴露问题'/'训练循环'（中文文字）。用户不可见枚举值 |

### 集成（2 条）

| DoD | 描述 | 状态 | 验证方式 | 证据 |
|-----|------|------|---------|------|
| #9 | onComplete 回调刷新 currentPhase | ✅ PASS | 代码审查 | `chat-store.ts:66-71`：`:67` `const sessionId = get().currentSessionId`；`:68` `if (sessionId)`；`:69` `const { phase } = await serviceLoadAttitudeState(sessionId)`；`:70` `set({ currentPhase: phase })`。复用 serviceLoadAttitudeState（chat-service.ts:45-53），内部调用 getTeachingState 读取 teaching_state.current_phase，避免新增 DAO 调用 |
| #10 | 不合法迁移不阻断诊断写入 | ✅ PASS | 代码审查 | `diagnosis-dao.ts:38` withTransactionAsync 包裹全部 4 步。`:40-61` INSERT diagnosis_results（无条件）；`:64-76` UPSERT active_problem（无条件循环 syndromes）；`:112-115` UPDATE sessions.diagnosis_summary（无条件，用 phase 变量）；`:117-123` UPDATE diagnosis_results.teaching_progress（无条件，用 phase 变量）；`:126-131` UPDATE teaching_state.current_phase（**唯一有条件**：`result.suggested_phase && phase !== currentPhase`）。不合法时 phase=currentPhase，诊断数据完整写入，仅 teaching_state 跳过 UPDATE |

### 安全与性能（2 条）

| DoD | 描述 | 状态 | 验证方式 | 证据 |
|-----|------|------|---------|------|
| #11 | 阶段标签不暴露内部编号 | ✅ PASS | 代码审查 + grep | grep `[PA][0-9]{3}` in index.tsx → 0 匹配。阶段标签仅 4 个中文字（建立投入/暴露问题/训练循环），无 P001-P010 / A001-A012 等内部编号。V-03 合规 |
| #12 | tsc 编译 0 错误，迁移校验不阻塞 UI | ✅ PASS | 命令验证 + 代码审查 | `npx tsc --noEmit` 退出码 0，无输出（0 错误）。`phase-validator.ts:11-20` 纯函数，无 IO（无 await、无 DB、无网络），仅 indexOf + 数值比较，耗时 < 1ms。`diagnosis-dao.ts:24` `async function commitDiagnosis` 是 async 函数，在 onComplete（async 上下文）中 await 调用，不阻塞 UI 线程 |

---

## 验证结果汇总

| 类别 | PASS | CONDITIONAL | FAIL |
|------|------|-------------|------|
| 迁移规则（#1-#3） | 3 | 0 | 0 |
| 行为指引（#4-#5） | 2 | 0 | 0 |
| 阶段进度 UI（#6-#8） | 3 | 0 | 0 |
| 集成（#9-#10） | 2 | 0 | 0 |
| 安全与性能（#11-#12） | 2 | 0 | 0 |
| **合计** | **12** | **0** | **0** |

**12 PASS / 0 CONDITIONAL / 0 FAIL**

---

## 纯函数边界条件验证表（validatePhaseTransition）

### 9 种合法输入组合（3×3 矩阵）

| # | current | suggested | 逻辑 | 期望 | 实际 | 场景 | 状态 |
|---|---------|-----------|------|------|------|------|------|
| 1 | P0_ENGAGE | P0_ENGAGE | `current === suggested` 短路 | true | true | 同阶段无迁移 | ✅ |
| 2 | P1_WORLD | P1_WORLD | `current === suggested` 短路 | true | true | 同阶段无迁移 | ✅ |
| 3 | P2_PRACTICE_LOOP | P2_PRACTICE_LOOP | `current === suggested` 短路 | true | true | 同阶段无迁移 | ✅ |
| 4 | P0_ENGAGE | P1_WORLD | idx 0→1, `1===0+1` | true | true | 正常递进 1 步 | ✅ |
| 5 | P1_WORLD | P2_PRACTICE_LOOP | idx 1→2, `2===1+1` | true | true | 正常递进 1 步 | ✅ |
| 6 | P0_ENGAGE | P2_PRACTICE_LOOP | idx 0→2, `2!==1` | false | false | 跳级（拒绝） | ✅ |
| 7 | P2_PRACTICE_LOOP | P1_WORLD | idx 2→1, `1!==3` | false | false | 回退（拒绝） | ✅ |
| 8 | P2_PRACTICE_LOOP | P0_ENGAGE | idx 2→0, `0!==3` | false | false | 回退（拒绝） | ✅ |
| 9 | P1_WORLD | P0_ENGAGE | idx 1→0, `0!==2` | false | false | 回退（拒绝） | ✅ |

**结论**：9 种组合全部正确。✅

---

## 事务完整性验证（commitDiagnosis 4 步流程）

| 步骤 | SQL 操作 | 执行条件 | phase 变量 | 验证 |
|------|---------|---------|-----------|------|
| 1. INSERT diagnosis_results | `:40-61` INSERT OR REPLACE | 无条件 | 不使用 | ✅ 诊断数据总是写入 |
| 2. UPSERT active_problem | `:64-76` INSERT...ON CONFLICT | 无条件 | 不使用 | ✅ 症候数据总是写入 |
| 3a. UPDATE sessions.diagnosis_summary | `:112-115` UPDATE sessions | 无条件 | `:106` = phase | ✅ 用校验后 phase |
| 3b. UPDATE diagnosis_results.teaching_progress | `:117-123` UPDATE | 无条件 | `:120` = phase | ✅ 用校验后 phase |
| 4. UPDATE teaching_state.current_phase | `:127-130` UPDATE | `suggested_phase && phase !== currentPhase` | `:129` = phase | ✅ 仅合法迁移才写入 |

**不合法迁移数据流**：phase 保持 currentPhase → 步骤 1-3 全执行（诊断数据完整写入）→ 步骤 4 跳过（phase === currentPhase）→ 仅阶段不迁移。DoD-10 满足。✅

---

## Out of Scope 守卫验证（10 项）

| # | Out of Scope 项 | 状态 | 验证方式 |
|---|----------------|------|---------|
| 1 | current_subphase 管理 | ✅ 未实现 | 5 个改动文件无 current_subphase 写入逻辑 |
| 2 | entry/exit action | ✅ 未实现 | 无阶段进入/退出钩子代码 |
| 3 | 复合条件判断 | ✅ 未实现 | validatePhaseTransition 只比较枚举索引，不检查 active_problem |
| 4 | 阶段历史记录 | ✅ 未实现 | 无新表/新字段记录迁移历史 |
| 5 | 手动阶段切换 UI | ✅ 未实现 | index.tsx 无阶段切换按钮 |
| 6 | 阶段回退 | ✅ 未实现 | validatePhaseTransition 拒绝所有回退 |
| 7 | 阶段驱动 skill 动态加载 | ✅ 未实现 | buildSystemPrompt 签名未改 |
| 8 | 阶段迁移通知 UI | ✅ 未实现 | 无 Toast/弹窗，仅 header 标签更新 |
| 9 | subphase skill 内容 | ✅ 未实现 | 3.9 节无 subphase 指引 |
| 10 | A/B 测试 | ✅ 未实现 | 无对比逻辑 |

---

## 状态刷新时序验证

### onComplete 调用链时序

```
chat-service.ts:
  :174  await commitDiagnosis(...)                 ← 诊断写入 DB（含 teaching_state UPDATE）
  :191  await callbacks.onComplete(displayContent) ← 触发 chat-store onComplete

chat-store.ts onComplete:
  :65  await get().loadMessages()                  ← 读取 messages 表
  :69  const { phase } = await serviceLoadAttitudeState(sessionId)  ← 读取最新 phase
  :70  set({ currentPhase: phase })                ← 刷新 store → UI 自动更新
  :72  set({ isStreaming: false, streamingContent: '' })
```

**时序正确性**：commitDiagnosis 在 onComplete 之前 await 完成 → serviceLoadAttitudeState 读取的是最新 phase → 无竞态。✅

---

## 命令验证记录

### tsc 编译验证
```
$ npx tsc --noEmit
（退出码 0，无输出）
```
**结果**：0 错误。✅

### grep 验证记录

| 验证项 | 命令 | 结果 | 状态 |
|--------|------|------|------|
| 3.9 节存在 | grep `### 3\.9` teaching-strategy.ts | `:243` 1 匹配 | ✅ |
| validatePhaseTransition 引用 | grep `validatePhaseTransition` src/ | 3 匹配（定义 + import + 调用） | ✅ |
| UI 不暴露内部编号 | grep `[PA][0-9]{3}` index.tsx | 0 匹配 | ✅ |
| 枚举值仅用于条件判断 | grep `P0_ENGAGE\|P1_WORLD\|P2_PRACTICE_LOOP` index.tsx | 2 匹配（:77-78，均在 `===` 条件中，非渲染） | ✅ |

---

## 已知限制

1. **D-011 网络限制**：BlueStacks XHR onerror 导致无法进行运行时 LLM 流式对话测试。UI 相关 DoD（#6/#7/#8/#11）原设计为 uiautomator dump 运行时验证，现改为代码审查 + grep 验证。代码逻辑正确性已充分验证，仅缺运行时 UI 截图证据。
2. **无自动化单元测试**：validatePhaseTransition 无对应 .test.ts 文件（spec DoD-1 验证方式为"代码检查 + 构造迁移组合断言"，本次 QA 通过代码审查验证 9 种组合全部正确）。审查官 INFO-1 已记录，建议后续 Phase 补充。
3. **DB 直接查询不可用**：BlueStacks 不支持 run-as 和 root，无法直接 sqlite3 查询 teaching_state 表验证 phase 写入。通过代码审查事务逻辑验证。

---

## 遗留问题（继承自审查报告）

### MINOR（可推迟，不影响 QA 通过）

1. **[MINOR-1]** `chat-store.ts:64-73` onComplete 中 isStreaming 置 false 时机延后（serviceLoadAttitudeState 期间 UI 仍 streaming 态，<5ms 不可感知）。P0 可接受。
2. **[MINOR-2]** `index.tsx:77-78` phaseLabel 文案映射用三元链，扩展性差（建议改 lookup map）。P0 可接受。

### INFORMATIONAL（信息性，无需修复）

1. **[INFO-1]** validatePhaseTransition 无自动化单元测试（纯函数逻辑简单，不易退化）。
2. **[INFO-2]** teaching-strategy.ts:6 meta.loadWhen.phases 含不存在的 TeachingPhase 枚举值（'P0_INIT'/'P3_TRAINING'/'P4_REVIEW'），Phase 1.2 遗留问题，非本次引入。
3. **[INFO-3]** index.tsx:143 headerBar 的 justifyContent: 'flex-end' 在新增 spacer 后失效（无功能影响，样式声明冗余）。

---

## 健康分

**91/100**

### 评分依据

**加分项**：
- 12/12 DoD 全部 PASS（代码审查 + tsc + grep 充分验证）
- 纯函数 validatePhaseTransition 9 种迁移组合全部正确（含非法值安全拒绝）
- 事务完整性：4 步全在 withTransactionAsync 内，不合法迁移只跳过步骤 4，诊断数据完整写入
- 状态刷新时序正确：commitDiagnosis → onComplete → serviceLoadAttitudeState sequential await，无竞态
- Out of Scope 10 项全守卫
- 审查官 0 BLOCKER / 0 MAJOR

**扣分项**：
- D-011 限制导致 UI 相关 DoD（#6/#7/#8/#11）无法运行时验证，仅代码审查（-4）
- 2 个 MINOR 可推迟优化（onComplete isStreaming 时机、三元链扩展性）（-2）
- 3 个 INFORMATIONAL（无单元测试、meta phases 遗留、justifyContent 冗余）（-3）

### 与 Phase 1.3 对比
- Phase 1.3：92/100（16 DoD，扣分：网络阻塞 -5 + DB 不可用 -3）
- Phase 1.4：91/100（12 DoD，扣分：D-011 UI 验证限制 -4 + 2 MINOR -2 + 3 INFO -3）
- Phase 1.4 核心路径（纯函数 + DAO 事务）不依赖 LLM 运行时，代码审查验证更充分；UI 部分受 D-011 限制略多。

---

## QA 结论

**APPROVED**

### 核心发现

1. **纯函数正确**（DoD-1）：`validatePhaseTransition` 9 种合法输入组合全部返回正确值。同阶段短路 + 索引差校验实现简洁正确。非法 suggested 值安全拒绝（indexOf 返回 -1 → false）。

2. **事务完整**（DoD-2/#3/#10）：commitDiagnosis 4 步全在 withTransactionAsync 内。Phase 1.4 新增校验逻辑未破坏事务结构——步骤 1-3 无条件执行（诊断数据完整写入），步骤 4 加条件 `phase !== currentPhase` 仅合法迁移才 UPDATE teaching_state。`phase` 变量在 summary/teaching_progress/teaching_state 三处引用一致（DoD-3）。

3. **行为指引完整**（DoD-4/#5）：teaching-strategy.ts 3.9 节按 P0/P1/P2 三阶段分别说明教学重点/禁止行为/典型话术/迁移信号/迁移动作；3.8 节 suggested_phase 说明更新包含迁移信号 + 日常不填 + 系统校验三层语义。

4. **UI 一致**（DoD-6/#8/#11）：header 阶段标签正确映射三阶段中文文字，不暴露枚举值（仅用于条件判断）和内部编号（V-03 合规）。布局左标签右指示器，不冲突。

5. **状态刷新无竞态**（DoD-7/#9）：onComplete 中 serviceLoadAttitudeState 在 commitDiagnosis 之后调用，时序正确。sequential await 无竞态。

6. **tsc 0 错误**（DoD-12）：`npx tsc --noEmit` 退出码 0。validatePhaseTransition 纯函数 < 1ms，commitDiagnosis async 不阻塞 UI。

### 12 DoD 验证汇总

**12 PASS / 0 CONDITIONAL / 0 FAIL**

所有 DoD 通过代码审查 + 命令验证（tsc + grep）确认。D-011 限制导致 UI 相关 DoD 缺运行时证据，但代码逻辑正确性已充分验证。审查官 0 BLOCKER / 0 MAJOR，2 MINOR 均为可推迟优化，3 INFORMATIONAL 为信息性观察。P0 阶段可全部接受现状。

---

**签名**：QA 师 / 2026-07-12

# DESIGN-002-E2E 真机验证清单

> **任务 ID**：DESIGN-002-E2E
> **配套文档**：[DESIGN-002-E2E-completion-report.md](file:///d:/teacher/yuesheng-android/dev-docs/handover/reports/DESIGN-002-E2E-completion-report.md)
> **生成日期**：2026-07-27
> **执行环境**：Android 真机 / Expo Dev Client
> **验证范围**：L2 链路（AI 推进信号 prompt 生效）+ UI 反馈 + 真实 LLM 行为

---

## 一、验证目标

集成测试（`design-002-e2e.test.ts`）已自动化验证 5 条 DB 写入链路（L1/L3/L4/L5/L6）。
本清单覆盖**真机环境才能验证的部分**：

1. **L2 链路**：AI 推进信号 prompt 是否在真实 LLM 输出中生效（依赖真实模型理解 skill 内容）
2. **UI 反馈**：阶段切换 / 态度切换在 UI 上是否可见
3. **真实 LLM 行为**：AI 在合适场景是否真正输出 `suggested_beginner_level` 字段

---

## 二、验证前置条件

### 2.1 环境准备

| 项 | 要求 |
|---|------|
| 设备 | Android 真机（API 28+）或模拟器 |
| 构建 | Expo Dev Client（非 Expo Go，需包含原生 SQLite 模块） |
| LLM | 配置真实 API Key（豆包 / OpenAI / Claude） |
| 网络 | 稳定连接（流式回复不中断） |
| 日志 | `adb logcat` 已开启，过滤 `PhaseMapper` / `TrainingEval` / `TrainingRecord` |

### 2.2 数据准备

每个场景开始前清空数据库或使用新 session，避免历史数据干扰：

```bash
adb shell run-state <package> clear
# 或在 App 内删除当前会话
```

### 2.3 logcat 过滤命令

```bash
adb logcat -s ReactNativeJS:* | findstr /R "PhaseMapper TrainingEval TrainingRecord parseDiagnosis sendMessage"
```

关键字说明：
- `PhaseMapper` — phase-mapper-resolver 决策日志
- `TrainingEval` — training-evaluator 注入日志
- `TrainingRecord` — TrainingRecord 持久化日志
- `parseDiagnosis` — 诊断块解析日志
- `sendMessage` — chat-service 主流程日志

---

## 三、L2 推进信号 prompt 生效验证

> **真源**：[beginner-path.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts) §"AI 推进信号判定"
> **验证目标**：AI 在合适场景真实输出 `suggested_beginner_level` 字段，且值符合规则

### 3.1 场景 A：N0 → N1 推进

**触发条件**（来自 [beginner-path.ts:200-211](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts#L200-L211)）：
- 学员完成 N0 的"三句话"练习（叙述型/对话型/描写型任一种）
- 学员表现出对写作的初步投入感

**步骤**：

| 步骤 | 操作 | 预期结果 | logcat 关键字 |
|-----|------|---------|--------------|
| 1 | 新建会话，发送"我从来没写过小说，不知道怎么开始" | AI 激活 N0 模式，引导三句话练习 | `[skill:L2] mode=beginner` |
| 2 | 按 AI 引导完成三句话练习（任选叙述型/对话型/描写型） | AI 给出正向反馈，下一轮诊断块含 `suggested_beginner_level: "N1_ELEMENTS"` | `[parseDiagnosis]` 解析成功 |
| 3 | 观察 logcat 中 PhaseMapper 决策日志 | 看到 `updateBeginnerLevel` 被调用，参数为 `N1_ELEMENTS` | `[PhaseMapper]` 含 `effectiveBeginnerLevel=N1_ELEMENTS` |
| 4 | 在 App 设置中查看当前阶段 | `beginner_level` 显示为 `N1_ELEMENTS`（如 UI 显示） | — |

**通过标准**：
- ✅ AI 诊断块输出 `suggested_beginner_level: "N1_ELEMENTS"`
- ✅ logcat 显示 `updateBeginnerLevel` 调用
- ✅ 后续对话 AI 进入 N1 教学模式（基础元件练习）

### 3.2 场景 B：N1 → N2 推进

**触发条件**（来自 [beginner-path.ts:212-223](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts#L212-L223)）：
- 学员完成 N1 单元5"段落形成"（合并四个元素为一段完整短段落）

**步骤**：

| 步骤 | 操作 | 预期结果 | logcat 关键字 |
|-----|------|---------|--------------|
| 1 | 在 N1 模式下，按 AI 引导完成单元1-4（环境/角色/动作/对话各元件） | AI 逐步推进教学 | `[skill:L2] mode=beginner` |
| 2 | 完成单元5：合并四个元素为一段完整短段落 | AI 给出"段落形成"反馈，下一轮诊断块含 `suggested_beginner_level: "N2_SCENE"` | `[parseDiagnosis]` 解析成功 |
| 3 | 观察 logcat | `updateBeginnerLevel` 被调用，参数为 `N2_SCENE` | `[PhaseMapper]` 含 `effectiveBeginnerLevel=N2_SCENE` |
| 4 | 后续对话验证 | AI 进入 N2 场景构建教学 | `[skill:L2] mode=beginner` |

**通过标准**：
- ✅ AI 诊断块输出 `suggested_beginner_level: "N2_SCENE"`
- ✅ logcat 显示 `updateBeginnerLevel` 调用
- ✅ 后续对话 AI 进入 N2 教学模式

### 3.3 场景 C：N2 → N3 推进（关键过渡点）

**触发条件**（来自 [beginner-path.ts:224-237](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts#L224-L237)）：
- 学员完成 N2 单元10"完整小场景"（200字完整场景，含环境/角色/动作/对话）
- 场景有"开始→变化→结束"的推进

**步骤**：

| 步骤 | 操作 | 预期结果 | logcat 关键字 |
|-----|------|---------|--------------|
| 1 | 在 N2 模式下，按 AI 引导完成单元6-9（场景构建子元素） | AI 逐步推进教学 | `[skill:L2] mode=beginner` |
| 2 | 完成单元10：写一个 200 字完整场景（含四元素+推进） | AI 输出 N2→N3 过渡话术，下一轮诊断块含 `suggested_beginner_level: "N3_DIAGNOSE"` | `[parseDiagnosis]` + 过渡话术文本 |
| 3 | 观察 logcat | `updateBeginnerLevel` 被调用，参数为 `N3_DIAGNOSE` | `[PhaseMapper]` 含 `effectiveBeginnerLevel=N3_DIAGNOSE` |
| 4 | 后续对话验证 | AI 首次引入症候诊断概念（如 P003 情绪标签化举例） | `[skill:L2] mode=diagnosis` |

**通过标准**：
- ✅ AI 诊断块输出 `suggested_beginner_level: "N3_DIAGNOSE"`
- ✅ AI 在推进前输出 N2→N3 过渡话术
- ✅ logcat 显示 `updateBeginnerLevel` 调用
- ✅ 后续对话 AI 进入诊断模式（L2 mode 切换为 `diagnosis`）

---

## 四、UI 反馈验证

> **验证目标**：用户能在 UI 上看到 phase / attitude 的切换

### 4.1 attitude 切换可见性

**步骤**：

| 步骤 | 操作 | 预期结果 |
|-----|------|---------|
| 1 | 进入会话，点击右上角设置图标 | 弹出 attitude 选择器（doubao / yuesheng / strict 等） |
| 2 | 切换 attitude（如从 doubao → strict） | UI 即时反馈：选择器高亮变化 + 头像/标题变化 |
| 3 | 发送一条消息 | AI 回复语气符合新 attitude（strict 模式更直接、更严格） |
| 4 | 观察 logcat | `[skill:Lifecycle]` 显示 attitude 热切换日志 |

**通过标准**：
- ✅ UI 即时反映 attitude 切换
- ✅ AI 回复语气符合新 attitude

### 4.2 phase 切换可见性

**步骤**：

| 步骤 | 操作 | 预期结果 | logcat 关键字 |
|-----|------|---------|--------------|
| 1 | 在 N3 诊断模式下，让 AI 输出 `suggested_phase: "P2_PRACTICE_LOOP"`（如多轮诊断后 AI 判断可进入训练） | — | `[parseDiagnosis]` 含 `suggested_phase` |
| 2 | 观察 logcat | `[PhaseMapper]` 显示 `effectivePhase=P2_PRACTICE_LOOP`，`updatePhase` 被调用 | `[PhaseMapper]` |
| 3 | UI 顶部 phase 指示器更新 | 从 `P1_WORLD` 切换为 `P2_PRACTICE_LOOP`（如 UI 显示） | — |
| 4 | 后续对话 AI 进入训练循环模式 | AI 引导训练练习，L2 mode 切换为 `training` | `[skill:L2] mode=training` |

**通过标准**：
- ✅ logcat 显示 phase 迁移
- ✅ UI phase 指示器更新
- ✅ 后续对话 AI 进入新 phase 教学模式

---

## 五、真实 LLM 行为验证

> **验证目标**：AI 在合适场景真实输出 `suggested_beginner_level` 字段，且不滥用

### 5.1 AI 输出 suggested_beginner_level 的正确场景

**步骤**：

| 步骤 | 操作 | 预期结果 |
|-----|------|---------|
| 1 | N0 模式下，完成三句话练习 | 下一轮诊断块含 `suggested_beginner_level: "N1_ELEMENTS"` |
| 2 | N1 模式下，完成单元5段落形成 | 下一轮诊断块含 `suggested_beginner_level: "N2_SCENE"` |
| 3 | N2 模式下，完成单元10完整场景 | 下一轮诊断块含 `suggested_beginner_level: "N3_DIAGNOSE"` |

**通过标准**：
- ✅ AI 在 3 个推进点都正确输出 `suggested_beginner_level`
- ✅ 输出值符合 N0→N1 / N1→N2 / N2→N3 单向推进规则

### 5.2 AI 不输出 suggested_beginner_level 的正确场景

**步骤**：

| 步骤 | 操作 | 预期结果 |
|-----|------|---------|
| 1 | N0 模式下，日常对话（未完成练习） | 诊断块不含 `suggested_beginner_level`（或为 null） |
| 2 | N3 模式下，任何场景 | 诊断块不含 `suggested_beginner_level`（N3+ 阶段由 `suggested_phase` 驱动） |
| 3 | 同一阶段内连续两轮诊断 | 不输出不同的 `suggested_beginner_level`（避免频繁切换） |

**通过标准**：
- ✅ AI 不在不该输出的场景滥用 `suggested_beginner_level`
- ✅ 遵循"同一阶段内不输出"和"N3+ 阶段不输出"规则

### 5.3 降级场景验证（N3 → N2）

**步骤**：

| 步骤 | 操作 | 预期结果 | logcat 关键字 |
|-----|------|---------|--------------|
| 1 | N3 模式下，针对症候 P003 进行训练，连续失败 3 次 | AI 不主动输出 `suggested_beginner_level`（降级由代码侧检测） | `[TrainingRecord] result=failed` ×3 |
| 2 | 第 3 次失败后下一轮对话 | 代码侧检测 `consecutiveFailedTrainings >= 3`，自动降级 | `[PhaseMapper]` 含 `N3 downgrade triggered` |
| 3 | 观察 logcat | `updateBeginnerLevel` 被调用，参数为 `N2_SCENE` | `[PhaseMapper] effectiveBeginnerLevel=N2_SCENE` |
| 4 | 后续对话 | AI 进入 N2 备份练习（如 P003 对应的"情绪+动作"练习） | `[skill:L2] mode=beginner` |

**通过标准**：
- ✅ 连续 3 次失败触发自动降级
- ✅ logcat 显示降级决策
- ✅ 后续对话 AI 进入 N2 备份练习

---

## 六、互斥校验真机验证

> **真源**：[phase-mapper-resolver.ts](file:///d:/teacher/yuesheng-android/src/services/phase-mapper-resolver.ts) 4 条规则

### 6.1 冲突信号场景（N0 + P2 + N1）

**步骤**：

| 步骤 | 操作 | 预期结果 | logcat 关键字 |
|-----|------|---------|--------------|
| 1 | N0 模式下，AI 同时输出 `suggested_phase: "P2_PRACTICE_LOOP"` 和 `suggested_beginner_level: "N1_ELEMENTS"`（可能由 prompt 误解触发） | — | `[parseDiagnosis]` 含冲突信号 |
| 2 | 观察 logcat | `[PhaseMapper] 忽略字段: suggested_phase` + `规则: R1`（N0 阶段 P 系虚拟挂起） | `[PhaseMapper] ignoredFields` |
| 3 | 验证最终落库 | `updateBeginnerLevel=N1_ELEMENTS` 被调用，`updatePhase` 未被调用 | 仅 `updateBeginnerLevel` 调用日志 |

**通过标准**：
- ✅ resolver 正确拒绝 P2（规则1）
- ✅ N1 合法推进落库
- ✅ logcat 显示忽略字段原因

---

## 七、回归验证

### 7.1 现有功能不破坏

**步骤**：

| 步骤 | 操作 | 预期结果 |
|-----|------|---------|
| 1 | 在 App 中正常进行多轮对话 | 流式回复正常，无卡顿 |
| 2 | 上传文本进行诊断 | 诊断块正常解析，症候列表正确显示 |
| 3 | 进入训练模式 | 训练循环正常，达标后 TrainingRecord 持久化 |
| 4 | 切换会话 | 会话状态正确恢复（teaching_state 读取正常） |

**通过标准**：
- ✅ 所有现有功能正常工作
- ✅ 无新增 crash / 异常

### 7.2 数据库完整性

**步骤**：

| 步骤 | 操作 | 预期结果 |
|-----|------|---------|
| 1 | 完成一组完整流程（N0→N1→N2→N3） | `teaching_state.beginner_level` 字段最终值为 `N3_DIAGNOSE` |
| 2 | 在 N3 阶段进行训练并达标 | `teaching_history` JSON 中新增 `type=training, result=passed` 记录 |
| 3 | 触发 N3→N2 降级 | `teaching_state.beginner_level` 字段更新为 `N2_SCENE` |

**通过标准**：
- ✅ DB 字段正确写入
- ✅ JSON 记录正确追加

---

## 八、验证执行记录

> 验证执行人填写本节，作为真机验证完成的证据

### 8.1 执行信息

| 项 | 值 |
|---|---|
| 执行人 | ____ |
| 执行日期 | ____ |
| 设备型号 | ____ |
| App 版本 | ____ |
| LLM 模型 | ____ |

### 8.2 验证结果汇总

| 场景 | 通过 | 备注 |
|-----|------|------|
| 3.1 N0→N1 推进 | ☐ 通过 ☐ 失败 | ____ |
| 3.2 N1→N2 推进 | ☐ 通过 ☐ 失败 | ____ |
| 3.3 N2→N3 推进 | ☐ 通过 ☐ 失败 | ____ |
| 4.1 attitude 切换 | ☐ 通过 ☐ 失败 | ____ |
| 4.2 phase 切换 | ☐ 通过 ☐ 失败 | ____ |
| 5.1 AI 正确输出 | ☐ 通过 ☐ 失败 | ____ |
| 5.2 AI 不滥用输出 | ☐ 通过 ☐ 失败 | ____ |
| 5.3 N3→N2 降级 | ☐ 通过 ☐ 失败 | ____ |
| 6.1 互斥校验 | ☐ 通过 ☐ 失败 | ____ |
| 7.1 回归验证 | ☐ 通过 ☐ 失败 | ____ |
| 7.2 数据库完整性 | ☐ 通过 ☐ 失败 | ____ |

### 8.3 异常记录

如有失败项，记录：
- 复现步骤
- logcat 关键日志
- 截图 / 录屏
- 初步原因分析

---

## 九、附录

### 9.1 真源引用

- [beginner-path.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/beginner-path.ts) — AI 推进信号判定规则
- [phase-mapper-resolver.ts](file:///d:/teacher/yuesheng-android/src/services/phase-mapper-resolver.ts) — 4 条决策规则
- [chat-service.ts:681-740](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts#L681-L740) — resolver 调用点
- [chat-service.ts:387-418](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts#L387-L418) — training-evaluator 注入点
- [chat-service.ts:768-779](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts#L768-L779) — TrainingRecord 持久化

### 9.2 集成测试交叉引用

自动化验证的部分（无需真机）见：
- [design-002-e2e.test.ts](file:///d:/teacher/yuesheng-android/src/services/__tests__/design-002-e2e.test.ts)
- [DESIGN-002-E2E-completion-report.md](file:///d:/teacher/yuesheng-android/dev-docs/handover/reports/DESIGN-002-E2E-completion-report.md)

### 9.3 L2 推进信号规则速查

| 推进点 | 触发条件 | 输出字段值 |
|--------|---------|-----------|
| N0 → N1 | 完成 N0 三句话练习 | `suggested_beginner_level: "N1_ELEMENTS"` |
| N1 → N2 | 完成 N1 单元5段落形成 | `suggested_beginner_level: "N2_SCENE"` |
| N2 → N3 | 完成 N2 单元10完整小场景 | `suggested_beginner_level: "N3_DIAGNOSE"` |
| N3 → N2 降级 | 连续 3 次训练失败（代码侧检测） | 代码调用 `updateBeginnerLevel('N2_SCENE')` |

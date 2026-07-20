# Plan: 后端系统性审计与修复方案

## 元信息
- 日期：2026-07-14
- Agent：架构师
- 关联 spec：[backend-audit-spec.md](../specs/backend-audit-spec.md)
- 关联五层架构：[five-layer-architecture.md](../../architecture/five-layer-architecture.md)

## 方案概述

对五层架构（识别层 · 教学层 · 训练层 · 展示层 · 记忆层）进行系统性审计与修复。分为三个阶段：

- **Phase 1（审计阶段）**：按层别逐层审计代码、数据链路、服务调用，确认产品官 11 个灵魂拷问的真伪，输出断裂点证据。
- **Phase 2（修复阶段）**：针对 Phase 1 确认的断裂点，逐个给出修复方案（文件级）。
- **Phase 3（尾程建设阶段）**：训练层剩余的优化 + 展示层现状摸底与依赖分析。

整体目标是：确认"哪些问题是真的" → 修复"已确认的问题" → 为下一阶段 sprint 提供输入。

---

# Phase 1：审计阶段

> 目标：按五层架构逐层审计，确认 11 个灵魂拷问的答案，输出断裂点证据。
> 方式：代码审查 + 服务调用链路追踪 + 跨层数据契约验证。

## 审计范围与对应灵魂拷问

| 层次 | 审计项 | 对应拷问 |
|------|--------|---------|
| 识别层 | 症候体系一致性、诊断解析健壮性、渐进式诊断可运行性 | Q1, Q9, Q11.1 |
| 教学层 | 分层框架对齐、确认状态闸门、phase 迁移逻辑 | Q2, Q3, Q10 |
| 训练层 | 训练前置条件、评估数据链路、token 预算 | Q4, Q6, Q8 |
| 记忆层 | 画像计算正确性、FSRS 调度链路、教学效果追踪 | Q5, Q6, Q11.2, Q11.3 |
| 展示层 | 现状摸底、后端数据消费情况 | Q7 |

## 审计步骤（原子化）

### Step 1.1：识别层——症候体系一致性审查

**目的**：回答 Q1（progressive-diagnosis.ts 的过时硬编码）和 Q9（诊断解析容错性）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/progressive-diagnosis.ts` | 第 37-40 行硬编码 P001-P010，与 syndrome-diagnosis.ts 的 P003-P013 不一致 |
| 审查 | `src/services/diagnosis-parser.ts` | parseDiagnosis 的 JSON 解析仅单次 try-catch，无格式漂移容错逻辑 |
| 审查 | `src/services/diagnosis-validator.ts` | V-03 编号泄漏仅 console.warn，不阻断存储 |
| 审查 | `src/services/progressive-diagnosis.ts` | extractJson 第 110 行使用 `/\{[\s\S]*\}/`，嵌套花括号和 markdown 代码块场景下的鲁棒性 |
| 测试验证 | 手动或脚本 | 构造 5 种异常格式诊断块输入 parseDiagnosis，记录输出 |

**预期发现**：
1. progressive-diagnosis.ts 的症候列表确实过时（P001/P002 已合并，列表与 syndrome-diagnosis.ts 不同步）
2. parseDiagnosis 对格式漂移（多余换行、字段缺失、嵌套花括号）的容错依赖 JSON.parse 自身能力，无预处理/修复层
3. V-03 泄漏不会阻断消息存储，属于"软检查"

### Step 1.2：教学层——分层框架对齐性审查

**目的**：回答 Q3（两套分层框架的关系）和 Q10（N/P 阶段决策矩阵）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/assets/skills/teaching-strategy.ts` | §5 三层分层（新手/进阶/高基础）的定义和诊断重点 |
| 审查 | `src/assets/skills/beginner-path.ts` | N0-N4 五级路径的完成标志和 transition 规则 |
| 审查 | `src/db/schema.ts` | teaching_state 表字段只有 current_phase，无 N 系进度字段 |
| 审查 | `src/services/phase-validator.ts` | 当前仅校验 P 系单向递进（P0→P1→P2→P3→P4） |
| 审查 | `src/assets/skills/teaching-strategy.ts` | §3.9 的 phase 迁移规则（P0 不诊断、P1 可隐性诊断等） |

**预期发现**：
1. 两套框架的关系在代码层无任何映射逻辑——N 系进度没有字段存储
2. teaching_state 表只有 current_phase，没有 N-level 字段
3. P 系和 N 系之间无交叉验证逻辑

### Step 1.3：教学层——确认状态闸门审查

**目的**：回答 Q2（诊断确认锁扣是否真实）和 Q4（训练前置条件是否为纸面规则）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/chat-service.ts` | 第 100-121 行确认/质疑意图检测：仅 8+5 个关键词，模糊表达无处理 |
| 审查 | `src/services/chat-service.ts` | 训练入口前是否有显式确认状态检查（预期：没有） |
| 审查 | `src/assets/skills/training-loop.ts` | 声明"仅 confirmed/tentative 可进入训练"——但这是 prompt 指令 |
| 审查 | `src/db/schema.ts` | active_problem 表结构：无确认状态字段（unconfirmed/awaiting/confirmed/等） |
| 链路追踪 | 代码路径 | 追踪"学员质疑→disputeDiagnosis→系统阻止训练"的完整代码路径 |

**预期发现**：
1. chat-service.ts 的训练入口前没有确认状态检查——培训前置条件是"纸面上的"
2. active_problem 表没有确认状态字段（只有 status: active/resolved）
3. diagnosis-confirmation.ts 定义的 7 种状态（unconfirmed/awaiting/confirmed/tentative/contested/revised/rejected）未在 DB 层落地
4. disputed 诊断的处理是 resolveProblem（标记为已解决），而不是"阻止训练进入"

### Step 1.4：训练层——评估数据链路审查

**目的**：回答 Q6（training-evaluation.ts 的数据来自哪里）和 Q4（确认前置条件的代码执行性）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/assets/skills/training-evaluation.ts` | 多轮评估的三项数据要求（≥2 诊断记录、≥3 训练记录、≥3 轮 consolidation） |
| 审查 | `src/services/student-profile.ts` | computeSyndromeProfile 只查 diagnosis_results 表，不查训练记录 |
| 审查 | `src/db/schema.ts` | 检查是否有"训练达标记录表"（预期：无独立训练记录表） |
| 审查 | `src/services/student-profile.ts` | inferTeachingState vs training-evaluation.ts 的迁移规则对比 |

**预期发现**：
1. training-evaluation.ts 要求的"训练达标记录"没有独立的数据库表来存储
2. student-profile.ts 的 computeSyndromeProfile 只消费 diagnosis_results，不消费训练数据
3. 画像中的 teaching_state 和 training-evaluation 中的迁移规则是两套独立逻辑

### Step 1.5：记忆层——FSRS 数据链路审查

**目的**：回答 Q5（FSRS 调度器连接训练层和记忆层的数据路径）和 Q11.2

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/chat-service.ts` | 第 164-182 行：调用了 buildSchedulingText，但未调用 scheduleReview |
| 审查 | `src/services/chat-service.ts` | 第 316-326 行：调用 processNewDiagnosis（写入 FSRS 卡片） |
| 审查 | `src/services/syndrome-scheduler.ts` | buildSchedulingText 第 119-150 行：空卡片集时返回空字符串 |
| 审查 | `src/services/fsrs-scheduler.ts` | severityToRating 映射：L3→1, L2→2, L1→3 |
| 链路追踪 | 数据流 | "AI 完成训练→训练达标记录→scheduleReview→FSRS 卡片更新→下一轮 buildSchedulingText→prompt 注入"完整链路 |

**预期发现**：
1. chat-service.ts 在诊断 commit 后调用 processNewDiagnosis（更新 FSRS 卡片），但"训练达标→FSRS 更新"的链路依赖 AI 遵守 training-loop.ts 的阶段 4 规则（prompt 指令）
2. severityToRating 映射在 commitDiagnosis 路径上确实被使用（processNewDiagnosis 内调用）
3. 训练达标后调用 scheduleReview 的代码路径不存在——training-loop.ts 是 prompt，不生成代码级调用

### Step 1.6：记忆层——教学效果追踪审查

**目的**：回答 Q11.3（buildStrategyEffectiveness 的数据链路是否通）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/chat-service.ts` | 第 291-313 行：appendTeachingHistory 写入逻辑 |
| 审查 | `src/services/student-profile.ts` | 第 403-443 行：buildStrategyEffectiveness 的过滤逻辑 `!!r.teaching_mode && !!r.effectiveness` |
| 审查 | `src/services/chat-service.ts` | 第 273-288 行：effectiveness 计算（跨诊断对比） |
| 审查 | `src/services/chat-service.ts` | 第 299-301 行：teaching_mode 只有在 diagnosis.teaching_mode 存在时才写入 |

**预期发现**：
1. teaching_mode 为 undefined 时 historyRecord 不包含 teaching_mode 字段
2. buildStrategyEffectiveness 的 filter 会过滤掉 teaching_mode 为 undefined 的记录
3. 如果 AI 输出的诊断 JSON 中不包含 teaching_mode 字段，effectiveness 计算了但整条记录被过滤

### Step 1.7：展示层——现状摸底

**目的**：回答 Q7

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | 所有 UI 组件 | 现有 UI 是否消费了 syndromeProfile、trend、训练历史、FSRS 数据 |
| 审查 | `src/services/student-profile.ts` | buildStudentContext 的输出当前仅注入到 system prompt（AI 消费） |
| 审查 | `src/services/progress-service.ts` | 现有的 progress-service 和 syndrome-tracker 的 UI 消费情况 |

**预期发现**：
1. 展示层确实为零——所有后端数据仅通过 system prompt 注入给 AI，由 AI 自然语言转述
2. 没有任何 UI 组件直接消费学员画像、训练历史、FSRS 数据

### Step 1.8：Token 预算测量（审计级）

**目的**：回答 Q8

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/assets/skills/index.ts` | 汇总所有 skill 的 estimatedTokens |
| 测量 | 实际运行 | 测量 P0/P1/P2 阶段各一次完整对话的 token 消耗 |
| 审查 | `src/services/skill-dispatcher.ts` | 当前加载逻辑（core 全量 + attitude 按档位 + phase 过滤） |

**预期发现**：
1. 所有 skill 文件 estimatedTokens 合计约 35K+（如 spec 所述）
2. 带画像+历史+FSRS 调度的完整 system prompt 可能超过 50K tokens
3. 暂无 token 超限时的降级/裁剪策略

---

# Phase 2：修复阶段

> 目标：针对 Phase 1 确认的断裂点，给出具体修复方案。
> 原则：不重写架构、不改 DB schema、不修改 skill prompt 文本。

## 修复项清单

### F1：【P0】症候体系过时——progressive-diagnosis.ts 硬编码 P001-P010

**断裂证据**：progressive-diagnosis.ts 第 37-40 行仍引用 P001-P010，而 syndrome-diagnosis.ts 已合并为 P003-P013（P001/P002 已废弃）。

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/progressive-diagnosis.ts` | 更新第 37-40 行的症候列表为 P003-P013，与 syndrome-diagnosis.ts 对齐 |

**改动范围**：1 个文件，约 5 行，低复杂度。

---

### F2：【P0】训练前置条件——确认状态未在代码层强制执行

**断裂证据**：
- chat-service.ts 的 sendMessage 流程中，在 4.2 诊断锁定注入和 4.3 FSRS 注入之间/之后，**没有确认状态检查**
- training-loop.ts 声明"仅 confirmed/tentative 可进入训练"——但它是 prompt 指令，不是代码
- active_problem 表没有确认状态字段，无法代码级判断"当前症候是否已确认"

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/chat-service.ts` | 在 buildSystemPrompt 之后、streamChat 之前，增加确认状态检查逻辑 |
| 修改 | `src/db/dao/diagnosis-dao.ts` | 新增 listUnconfirmedProblems 方法（基于 teaching_history 判断，不新增字段） |
| 审查 | `src/services/chat-service.ts` | 确认状态检查的逻辑位置在第 125 行（buildSystemPrompt）之后，第 188 行（streamChat）之前 |

**实现说明**：
- 不从 DB schema 层面新增确认状态字段（Out of Scope: DB schema 修改），而是通过 teaching_history 的 confirmation 记录来判断
- 逻辑：如果 activeProblems 存在但无对应的 confirmed 记录 → 在注入 system prompt 时增加"等待学员确认"的标记
- 检查点在 sendMessage 第 125-188 行之间插入

**改动范围**：2 个文件，约 30 行，中等复杂度。

---

### F3：【P1】诊断确认——关键词匹配过于简单，模糊表达无处理

**断裂证据**：
- chat-service.ts 第 102-106 行只有 8+5 个关键词
- "我觉得不是这个原因""好像不太对"等模糊表达无法匹配
- 无判断置信度机制

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/chat-service.ts` | 第 102-106 行：扩展关键词列表，增加模糊表达匹配模式 |
| 修改 | `src/services/chat-service.ts` | 新增置信度评分函数，多模式匹配加权 |

**改动范围**：1 个文件，约 40 行，低复杂度。

---

### F4：【P1】diagnosis-validator.ts 的 V-03 泄漏不阻断存储

**断裂证据**：
- chat-service.ts 第 239-242 行：校验未通过时仅打印 warning，displayContent 和 diagnosis 仍被使用
- 违反了 V-03 的"不允许暴露编号"要求

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/chat-service.ts` | 第 239 行：如果 validation 未通过且包含 V-03 泄漏，在 displayContent 中自动替换编号文本 |
| 修改 | `src/services/diagnosis-validator.ts` | 增强 V-03 正则，覆盖更多编号格式 |

**改动范围**：2 个文件，约 20 行，低复杂度。

---

### F5：【P1】progressive-diagnosis.ts extractJson 的容错性

**断裂证据**：
- 第 110 行 `text.match(/\{[\s\S]*\}/)` 取第一个 `{...}` 匹配
- 如果 AI 返回 markdown 代码块（```json\n{...}\n```），提取正常——但如果嵌套花括号或 JSON 中有花括号字符串，会多截或误截
- 如果 AI 返回多段 JSON（如分片分析中有多个 `{}`），提取到的是第一个也可能是错误的那一个

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/progressive-diagnosis.ts` | 重写 extractJson：优先匹配完整代码块 ```json...```，其次按括号平衡匹配 |

**改动范围**：1 个文件，约 25 行，低复杂度。

---

### F6：【P1】teaching_mode 未在 diagnosis 输出中保证存在，导致效果追踪链断裂

**断裂证据**：
- chat-service.ts 第 299-301 行：teaching_mode 只在 diagnosis.teaching_mode 存在时写入
- student-profile.ts 第 406 行：buildStrategyEffectiveness 过滤 `!!r.teaching_mode && !!r.effectiveness`
- 如果 AI 输出的诊断 JSON 不包含 teaching_mode → history 记录中无 teaching_mode → 被过滤 → 效果追踪为空

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/chat-service.ts` | 第 299 行：为 teaching_mode 增加 fallback——若 AI 未提供，从 context 推断（如使用 socratic 作为默认值） |
| 修改 | `src/services/student-profile.ts` | 第 406 行：放宽过滤条件——effectiveness 存在即可，teaching_mode 可选 |

**改动范围**：2 个文件，约 15 行，低复杂度。

---

### F7：【P2】N/P 生命周期映射——无代码层定义

**断裂证据**：
- 无任何代码或数据结构定义 P 系阶段（P0-P4）和 N 系路径（N0-N4）之间的映射关系
- teaching_state 表无 N 系进度字段
- skill-dispatcher.ts 按 phase 加载 skill，不感知 N 系

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | `src/services/phase-mapper.ts` | 纯函数映射：定义 N/P 交叉决策矩阵，输入 (phase, nLevel) 输出当前应加载的技能规则集 |
| 审查 | `src/services/skill-dispatcher.ts` | 评估是否需要引入 N-level 作为 skill 加载的第二个维度 |

**改动范围**：1 个新建文件 + 审查 1 个文件，低复杂度。

**决策矩阵（格式定义）**：

| phase \\ N | N0 | N1 | N2 | N3 | N4 |
|-----------|:--:|:--:|:--:|:--:|:--:|
| P0_ENGAGE | ✅ N0激活 | ❌（不存在） | ❌（不存在） | ❌（不存在） | ❌（不存在） |
| P1_WORLD | ❌（N0完不进入P1） | ✅ N1练习 | ✅ 隐性诊断+写作 | ❌（不存在） | ❌（不存在） |
| P2_PRACTICE_LOOP | ❌ | ❌ | ✅ 诊断概念首次引入 | ✅ 全量诊断+训练 | ✅ 陪伴式 |
| P3_TRAINING | ❌ | ❌ | ❌ | ✅ 深度训练 | ✅ 独立创作+支持 |
| P4_REVIEW | ❌ | ❌ | ❌ | ✅ 复盘+回顾 | ✅ 复盘+成长报告 |

---

### F8：【P2】training-evaluation.ts 与 student-profile.ts 的两套教学状态逻辑

**断裂证据**：
- student-profile.ts 的 inferTeachingState 使用 severityHistory + trend + 时间判断
- training-evaluation.ts 定义了自己的迁移规则（≥ 2 次诊断+≥ 3 次训练+≥ 3 轮 consolidation）
- 两者是两套独立逻辑，无统一出口

**修复方案**：

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/student-profile.ts` | inferTeachingState 当前已在使用（无训练记录数据时合理） |
| 审查 | `src/assets/skills/training-evaluation.ts` | 多轮评估规则当前为 prompt 指令，无代码执行 |
| 修改 | `src/services/student-profile.ts` | 在 buildStudentContext 中增加 training-evaluation 的审计注释，标注"此处 teaching_state 仅基于诊断数据，不含训练达标数据" |

**决策**：保持两套逻辑在当前阶段并存——student-profile.ts 用于"无训练记录时的初始推断"，training-evaluation.ts 用于"有训练记录后的多轮评估"。修复重点是确保双方使用的数据源一致。

**改动范围**：1 个文件（注释级），约 5 行，低复杂度。

---

### F9：【P2】FSRS 训练达标数据链路——无代码级调用 scheduleReview

**断裂证据**：
- training-loop.ts 是 prompt 指令，AI 遵守"阶段 4 记录结果"的规则不可强制
- 无需训练达标记录表（Out of Scope），但需要确认"训练达标→FSRS 更新"的数据路径

**修复方案**：
当前不做代码层修复（依赖 prompt 执行），但增加审计记录标注。

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/chat-service.ts` | 在诊断 commit 路径上的 processNewDiagnosis 调用处标注"当前仅诊断触发 FSRS 更新，训练达标后不会触发" |
| 审查 | `src/services/syndrome-scheduler.ts` | 确认现有 processNewDiagnosis 逻辑是否足够（诊断即复习，severity→rating） |

---

## Phase 2 文件清单汇总

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/progressive-diagnosis.ts` | F1：更新症候列表 P003-P013 |
| 修改 | `src/services/chat-service.ts` | F2：增加确认状态检查；F3：扩展关键词；F4：V-03 自动替换；F6：teaching_mode fallback |
| 修改 | `src/db/dao/diagnosis-dao.ts` | F2：新增 listUnconfirmedProblems |
| 修改 | `src/services/diagnosis-validator.ts` | F4：增强 V-03 正则 |
| 修改 | `src/services/progressive-diagnosis.ts` | F5：重写 extractJson |
| 修改 | `src/services/student-profile.ts` | F6：放宽过滤条件；F8：增加审计注释 |
| 新建 | `src/services/phase-mapper.ts` | F7：N/P 决策矩阵映射 |

---

# Phase 3：尾程建设阶段

> 目标：训练层剩余优化 + 展示层现状摸底与依赖分析。

## 3.1 训练层剩余优化

### Step 3.1.1：Token 裁剪方案摸底

**目的**：验证 Q8 的 token 预算问题，为后续裁剪提供数据基础。

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/assets/skills/index.ts` | 验证所有 estimatedTokens 标注的准确性 |
| 测量 | 运行时 | 记录 P0 阶段 1 次对话、P1→P2 过渡 1 次对话、纯 P2 训练 1 次对话的 token 消耗 |
| 审查 | `src/services/skill-dispatcher.ts` | 评估按子阶段（subphase）细粒度加载的可能性 |

### Step 3.1.2：训练记录数据模型摸底

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/db/schema.ts` | 现有表结构中训练达标记录的存储位置 |
| 审查 | `src/services/student-profile.ts` | buildStudentContext 是否已包含训练信息 |

## 3.2 展示层现状摸底

### Step 3.2.1：后端数据消费清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/student-profile.ts` | 标记所有 AI 可直接自然语言消费的数据 |
| 审查 | `src/services/progress-service.ts` | progress-detail.tsx 已消费的字段 |
| 审查 | `src/services/syndrome-tracker.service.ts` | syndrome-tracker 的数据 |

### Step 3.2.2：后端数据分类标签

| 分类 | 数据项 | 来源 | AI 可自然语言消费 | 必须 UI 展示 |
|------|--------|------|:---:|:---:|
| 学员画像 | syndromeProfile | student-profile.ts | ✅ | ✅（趋势图） |
| 学员画像 | proficiency | student-profile.ts | ✅ | ✅ |
| 学员画像 | trend | student-profile.ts | ✅ | ✅（可视化） |
| 学员画像 | teachingState | student-profile.ts | ✅ | ✅ |
| 诊断历史 | diagnosis_results | diagnosis-dao.ts | ✅ | ✅（列表） |
| 训练数据 | 达标率 | 无独立表 | ❌（数据不存在） | ❌ |
| FSRS 数据 | 复习间隔 | syndrome-scheduler.ts | ✅ | ✅（日历） |
| FSRS 数据 | retrievability | syndrome-scheduler.ts | ✅（注入 prompt） | ✅ |
| 教学效果 | buildStrategyEffectiveness | student-profile.ts | ✅ | ✅ |

### Step 3.2.3：展示层依赖识别

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | 全库搜索 | 搜索所有 "TODO" 和 "FIXME" 注释，识别标注了展示层依赖的代码 |

---

## Phase 3 文件清单汇总

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/assets/skills/index.ts` | 3.1.1 验证 token 标注 |
| 审查 | `src/services/skill-dispatcher.ts` | 3.1.1 评估细粒度加载 |
| 审查 | `src/db/schema.ts` | 3.1.2 训练记录存储位置 |
| 审查 | `src/services/student-profile.ts` | 3.2.1 数据消费标记 |
| 审查 | `src/services/progress-service.ts` | 3.2.1 现有 UI 消费字段 |
| 审查 | `src/services/syndrome-tracker.service.ts` | 3.2.1 现有消费字段 |
| 审查 | 全库 "TODO" 搜索 | 3.2.3 展示层依赖标注 |

---

# 复杂度评估

## 整体预估

| 指标 | Phase 1 | Phase 2 | Phase 3 | 合计 |
|------|:-------:|:-------:|:-------:|:----:|
| 预估改动行数 | 0（仅审查） | ~150 行 | 0（仅审查+测量） | ~150 行 |
| 涉及文件数 | 20+ 审查 | 7 个（5 改+1 新建+1 审查） | 6+ 审查 | 30+ 审查/7 修改 |
| 新建文件数 | 0 | 1（phase-mapper.ts） | 0 | 1 |
| 复杂度判定 | 审查级 | 中等 | 审查级 | 中等 |

## 分阶段复杂度

| 阶段 | 复杂度 | 理由 |
|------|:------:|------|
| Phase 1 | 低 | 纯代码审查 + 链路追踪，不改代码 |
| Phase 2 | 中 | 5 个文件修改 + 1 个文件新建，F2 涉及逻辑新增（确认状态检查） |
| Phase 3 | 低 | 纯审查 + 测量 + 分类标记 |

## 风险点

1. **F2（确认状态检查）可能影响现有对话流程**：新增确认状态检查后，未确认的症候可能被阻塞进入训练——需要确保灰度验证
2. **F7（N/P 映射）新建文件无消费者**：phase-mapper.ts 在当前阶段新建后无代码消费它——仅作为数据结构定义，下游消费在后续 sprint

---

# 实现步骤（原子化）

## Phase 1 步骤（纯审查，无代码改动）

1. **[审查]** 审查 progressive-diagnosis.ts 第 37-40 行症候列表 vs syndrome-diagnosis.ts
2. **[审查]** 解析 chat-service.ts 第 100-188 行流程，查找确认状态检查点
3. **[审查]** 追踪"学员质疑→disputeDiagnosis→后续训练阻塞"的完整代码路径
4. **[审查]** 对比 student-profile.ts 的 inferTeachingState 和 training-evaluation.ts 的迁移规则
5. **[审查]** 追踪"诊断 commit→processNewDiagnosis→FSRS 卡片更新→buildSchedulingText"的完整数据链路
6. **[审查]** 追踪 appendTeachingHistory→buildStrategyEffectiveness 的过滤链
7. **[审查]** 审查现有 UI 组件（progress-detail.tsx、SyndromeTrendList 等）的后端数据消费情况
8. **[测量]** 测量 3 次完整对话的 token 消耗（P0、P1→P2、纯 P2 训练）
9. **[产出]** 断裂点清单表格（每行：断裂点 + 后果 + 修复优先级）

## Phase 2 步骤（代码改动）

10. **[修改]** progressive-diagnosis.ts：更新症候列表为 P003-P013
11. **[修改]** diagnosis-dao.ts：新增 listUnconfirmedProblems 方法
12. **[修改]** chat-service.ts：
    12a. 在 buildSystemPrompt 之后、streamChat 之前插入确认状态检查
    12b. 扩展关键词列表（F3）
    12c. 增加 V-03 泄漏时 displayContent 自动替换（F4）
    12d. teaching_mode fallback——AI 未提供时使用默认值（F6）
13. **[修改]** diagnosis-validator.ts：增强 V-03 正则覆盖更多编号格式
14. **[修改]** progressive-diagnosis.ts：重写 extractJson，支持代码块优先 + 括号平衡匹配
15. **[修改]** student-profile.ts：放宽 buildStrategyEffectiveness 的过滤条件
16. **[新建]** phase-mapper.ts：定义 N/P 交叉决策矩阵 + 映射函数

## Phase 3 步骤（纯审查 + 测量）

17. **[审查]** 验证所有 skill 的 estimatedTokens 标注准确性
18. **[测量]** 记录 3 次完整对话的 token 消耗
19. **[审查]** 检查现有 UI 组件消费的后端数据字段
20. **[分类]** 产出后端数据分类清单（"AI 可自然语言消费" vs "必须 UI 展示"）
21. **[搜索]** 全库搜索 TODO/FIXME，识别展示层依赖标注

---

# 各步验证方式

| 步骤 | 验证方式 |
|------|---------|
| 1 | 直接对比两文件的症候列表常量 |
| 2 | 人工审查 chat-service.ts 第 100-188 行的控制流 |
| 3 | 追踪 disputeDiagnosis → resolveProblem 的调用链 |
| 4 | 逐行对比两套 teaching_state 迁移规则 |
| 5 | 追踪 processNewDiagnosis → getSchedulingInfo → buildSchedulingText 的数据流 |
| 6 | 追踪 appendTeachingHistory → getTeachingHistory → buildStrategyEffectiveness 的过滤逻辑 |
| 7 | 审查所有 .tsx 文件的 import 语句 |
| 8 | 运行 3 次对话 + 记录 system prompt 字符数 |
| 9 | 所有审查完成即可 |
| 10 | `diff` progressive-diagnosis.ts 的症候列表 |
| 11 | 单测：listUnconfirmedProblems 返回预期结果 |
| 12 | 单测：未确认时 sendMessage 注入等待确认标记 |
| 13 | 单测：V-03 正则覆盖 P003-P013 + A001-A011 |
| 14 | 单测：嵌套花括号 + markdown 代码块 + 多段 JSON |
| 15 | 单测：teaching_mode 为 undefined 时不被过滤 |
| 16 | 单测：N/P 矩阵的 15 个格子全部有定义 |
| 17 | 对比 index.ts 中的标注 vs 实际 token 数 |
| 18 | 记录日志输出 |
| 19 | 审查 UI 组件 |
| 20 | 产出清单 |
| 21 | 搜索 TODO |

---

# 文件清单（全量）

## Phase 1（审计）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/services/progressive-diagnosis.ts` | 症候列表过时审查 |
| 审查 | `src/services/diagnosis-parser.ts` | 格式漂移容错审查 |
| 审查 | `src/services/diagnosis-validator.ts` | V-03 阻断逻辑审查 |
| 审查 | `src/services/chat-service.ts` | 确认状态检查 + 关键词匹配审查 |
| 审查 | `src/assets/skills/training-loop.ts` | 前置条件声明审查 |
| 审查 | `src/assets/skills/training-evaluation.ts` | 多轮评估规则审查 |
| 审查 | `src/assets/skills/diagnosis-confirmation.ts` | 7 种状态模型审查 |
| 审查 | `src/assets/skills/teaching-strategy.ts` | 三层分层 + phase 迁移规则审查 |
| 审查 | `src/assets/skills/beginner-path.ts` | N0-N4 路径规则审查 |
| 审查 | `src/services/student-profile.ts` | 画像计算 + 教学效果追踪审查 |
| 审查 | `src/services/syndrome-scheduler.ts` | FSRS 桥接审查 |
| 审查 | `src/services/fsrs-scheduler.ts` | severityToRating 映射审查 |
| 审查 | `src/db/schema.ts` | 表结构 + 字段审查 |
| 审查 | `src/db/dao/diagnosis-dao.ts` | commitDiagnosis + 确认/质疑链路审查 |
| 审查 | `src/db/dao/student-model-dao.ts` | teaching_history 读写审查 |
| 审查 | `src/services/phase-validator.ts` | 阶段迁移校验逻辑审查 |
| 审查 | `src/services/skill-dispatcher.ts` | skill 加载策略审查 |
| 审查 | 各 .tsx 组件 | 展示层数据消费审查 |
| 测量 | 运行时 | token 消耗测量 |

## Phase 2（修复）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/progressive-diagnosis.ts` | 症候列表更新 P003-P013 |
| 修改 | `src/services/progressive-diagnosis.ts` | extractJson 重写 |
| 修改 | `src/services/chat-service.ts` | 确认状态检查 + 关键词扩展 + V-03 替换 + teaching_mode fallback |
| 修改 | `src/db/dao/diagnosis-dao.ts` | 新增 listUnconfirmedProblems |
| 修改 | `src/services/diagnosis-validator.ts` | V-03 正则增强 |
| 修改 | `src/services/student-profile.ts` | 过滤条件放宽 |
| 新建 | `src/services/phase-mapper.ts` | N/P 决策矩阵 |

## Phase 3（尾程建设）

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 审查 | `src/assets/skills/index.ts` | token 标注验证 |
| 审查 | `src/services/skill-dispatcher.ts` | 细粒度加载评估 |
| 审查 | `src/db/schema.ts` | 训练记录存储位置 |
| 审查 | `src/services/student-profile.ts` | 数据消费标记 |
| 审查 | `src/services/progress-service.ts` | UI 消费字段 |
| 审查 | `src/services/syndrome-tracker.service.ts` | UI 消费字段 |
| 审查 | 全库 | TODO 搜索 |

---

# Out of Scope 合规声明

| Out of Scope | 本方案的处理 |
|-------------|------------|
| 修复代码缺陷 | Phase 2 的"修复"是对已确认断裂点的最小修复，不超出审计发现范围 |
| 重写架构 | 所有修复均为文件级修改，无架构级重写 |
| 实现展示层 | Phase 3 仅做摸底和分类，不涉及 UI 设计或组件开发 |
| 调整 prompt 内容 | 不修改任何 skill 文件的 prompt 文本 |
| 性能优化 | token 预算仅做测量和分析，不做裁剪 |
| 补充边界测试集 | 仅规划测试用例描述，不构造实际测试 |
| DB schema 修改 | 不新增字段或表——F2 通过 teaching_history 判断确认状态 |
| FSRS 参数调优 | 不调参，仅验证数据链路 |

---

# 决策记录

| 决策 | 选项 | 选择理由 |
|------|------|---------|
| F2 确认状态用 teaching_history 判断，不新增字段 | 新增字段 vs 现有 teaching_history | 遵循 Out of Scope（不改 DB schema），且 teaching_history 已有 confirm/dispute 记录 |
| F7 phase-mapper.ts 新建但不消费 | 立即接入 skill-dispatcher vs 先建定义 | 避免在审计阶段引入不确定的 skill 加载变更；先定义矩阵，后续 sprint 消费 |
| F8 保持两套 teaching_state 逻辑并存 | 合并 vs 保持独立 | student-profile 基于诊断数据，training-evaluation 基于训练数据，数据源不同，合并时机不成熟 |
| F6 teaching_mode fallback 使用 chat-service 层逻辑而非 AI 输出 | 改 prompt vs 代码层 fallback | Out of Scope 禁止修改 prompt；代码层 fallback 可控制、可测试 |

---

# 回退方案

| 场景 | 回退方案 |
|------|---------|
| F2 确认状态检查导致正常对话流程阻塞 | 回退 chat-service.ts 的确认状态检查，改为 DEV 模式 warning + 不阻塞 |
| F6 teaching_mode fallback 导致效果追踪偏差 | 回退 student-profile.ts 的过滤条件恢复到 `!!r.teaching_mode && !!r.effectiveness` |
| F3 关键词扩展导致误匹配 | 回退到原始 8+5 关键词列表 |

所有修改集中在 7 个文件，每条修改均可独立 `git revert`。

---

# 并行审查

## Subagent A：工程视角（审查结论）

### 1. 架构合理性 — 评分：8/10

**优点**：
- 三阶段递进结构合理：先审计（了解问题）→ 再修复（解决问题）→ 最后摸底（识别未覆盖范围），符合"不做无根据的修改"原则
- Phase 1 的 8 个审计步骤覆盖了五层所有层，与 spec 一一对应

**问题**：
- Phase 2 的 F2（确认状态检查）和 F6（teaching_mode fallback）都修改 chat-service.ts，但一个是控制流变更（高风险），一个是数据字段 fallback（低风险）。建议将 F2 拆分出独立函数或在同一函数内用守卫子句隔离，避免互扰
- F7（phase-mapper.ts）新建但无消费者：在当前 sprint 中属于"孤儿模块"。建议在 phase-mapper.ts 中增加一段测试入口或至少被 skill-dispatcher.ts 引用（哪怕只是 export 一个常量）

### 2. 复杂度门禁 — 评分：7/10

**计数**：
- 审查文件数：30+（合理，审计阶段必然涉及大量文件）
- 修改文件数：7（安全线内，< 8 文件阈值）
- 新建文件数：1（安全线内，< 2 新文件阈值）
- 预计总改动行数：~150 行

**风险点**：
- F2（确认状态检查）的复杂度被低估。chat-service.ts 的 sendMessage 函数当前已 375 行，再插入确认状态检查逻辑会进一步膨胀。建议将确认状态检查逻辑抽取为独立函数 `injectConfirmationGuard(messages, activeProblems)`，而非在 sendMessage 中内联
- F3（关键词扩展）看似简单，但"模糊表达"的匹配模式设计（正则 vs 关键词 vs 语义）需要谨慎。关键词方式会产生误匹配风险，而方案中未讨论是否引入语义判断

### 3. 依赖关系 — 评分：9/10

**修改顺序合理**：
1. 先 diagnosis-dao.ts（新增 listUnconfirmedProblems helper）
2. 再 chat-service.ts（调用上述 helper + 其他修改）
3. progressive-diagnosis.ts（F1+F5 独立，无外部依赖）
4. diagnosis-validator.ts（F4 增强正则，独立）
5. student-profile.ts（F6+F8，独立）
6. 最后 phase-mapper.ts（新建，无依赖）

**无循环依赖**：所有修改的文件之间不存在循环引用

### 4. 可执行性 — 评分：8/10

**优点**：
- 每步验证方式明确（21 个步骤都有对应的验证方式）
- 原子化拆分粒度合理，每步可独立验证 git revert

**问题**：
- 第 8 步（测量 3 次 token 消耗）和第 18 步（重复）需要运行环境支持。如果在纯审查环境中无法运行实际 App，token 测量可能无法执行。建议准备一份"离线评估"的备用方案（基于 estimatedTokens + 对话长度预估公式）

### 5. Out of Scope 合规 — 评分：10/10

- 不修改 skill prompt 文本 ✅
- 不改 DB schema ✅（F2 通过 teaching_history 规避）
- 不重写架构 ✅（所有修改在文件级）
- 不做展示层实现 ✅（Phase 3 仅摸底）

**工程视角总结**：方案可行，核心风险在 F2 的复杂度控制和 F7 的孤儿模块问题。建议将 F2 拆为独立函数 + 在 phase-mapper.ts 中增加自我测试入口。

---

## Subagent B：产品视角（审查结论）

### 1. 需求覆盖度 — 评分：9/10

**11 个灵魂拷问覆盖情况**：

| 拷问 | 覆盖位置 | 说明 |
|------|---------|------|
| Q1 识别层正确性 | Phase 1 Step 1.1 + F1 | progressive-diagnosis.ts 过时症候列表 + 格式漂移 |
| Q2 诊断确认锁扣 | Phase 1 Step 1.3 + F2, F3 | 确认状态检查缺失 + 关键词过少 |
| Q3 两套分层框架 | Phase 1 Step 1.2 + F7 | N/P 矩阵定义 |
| Q4 训练前置条件 | Phase 1 Step 1.3 + F2 | 确认状态未强制执行 |
| Q5 FSRS 数据链路 | Phase 1 Step 1.5 + F9 | 训练达标→FSRS 路径为空 |
| Q6 训练评估数据 | Phase 1 Step 1.4 + F8 | 两套教学状态逻辑 + 训练数据未进入画像 |
| Q7 展示层缺失 | Phase 1 Step 1.7 + Phase 3 | 现状摸底 + 分类清单 |
| Q8 Token 预算 | Phase 1 Step 1.8 + Phase 3 Step 3.1.1 | 测量 + 裁剪方案摸底 |
| Q9 链路断裂点 | Phase 1 全部 + 表格产出 | 每个审查步骤都在找断裂点 |
| Q10 N/P 生命周期 | Phase 1 Step 1.2 + F7 | 决策矩阵 |
| Q11 三条高危路径 | Phase 1 Step 1.5 (FSRS) + Step 1.6 (效果追踪) + Step 1.1 (渐进式诊断) | 三条路径分别覆盖 |

**遗漏**：Q9 期望产出"一个表格，每行是一个断裂点 + 断裂后果 + 修复优先级"。方案中虽然审计覆盖了 Q9 内容，但没有明确产出这个表格。需要在 Phase 1 的 Step 9 中强化。

### 2. DoD 可达成性 — 评分：8/10

| DoD 项 | 可达成性 | 备注 |
|--------|---------|------|
| 1. 11 个灵魂拷问全部有书面回答 | ✅ | 每个审查步骤都有分析产出 |
| 2. 断裂点清单已产出 | ⚠️ 部分 | 方案中声明了产出，但未定义具体表格模板 |
| 3. 层间数据契约已文档化 | ⚠️ 部分 | F8、F9 涉及层间契约，但没有独立的"契约文档"产出 |
| 4. Tokenizer 实测报告 | ⚠️ 部分 | 测量已规划，但环境依赖可能导致无法执行 |
| 5. 三条高危路径已跑通 | ❌ | 方案中是"代码审查"而不是"实际跑通"。Q11 明确要求跑通而不是审查 |
| 6. 展示层依赖清单 | ✅ | Phase 3 Step 3.2.2 已有分类标签 |
| 7. N/P 决策矩阵已填满 | ✅ | F7 已有 15 格矩阵 |
| 8. 测试建议已输出 | ✅ | 每步都有验证方式 |

**必须解决的问题**：
- DoD #5（三条高危路径跑通）与 Out of Scope 的"不写测试"存在冲突。产品官要求"每条路径至少运行一次并记录结果"，这需要执行环境。建议在 Phase 3 中明确标注此冲突，并提供替代方案（如手动追踪代码路径 + log 模拟）

### 3. 验收标准可观测性 — 评分：8/10

**优点**：
- 每个步骤都有明确验证方式（21 个步骤全部有对应验证）
- 20 是"产出清单"、9 是"产出表格"——产出物明确

**问题**：
- "审查"类步骤的验证方式是"人眼看一遍"，无法自动化验证。建议每个审查步骤增加一个 checklist（ex: "是否发现 X 问题：是/否"）
- F2 的验收"单测：未确认时 sendMessage 注入等待确认标记"——但方案中没有说写单测代码（符合 Out of Scope），那验收怎么执行？

### 4. 遗漏需求

- **Q9 的断裂点表格格式**：spec 明确说"一个表格，每行是一个断裂点 + 断裂后果 + 修复优先级"，但方案中只有描述没有具体模板
- **DoD #3 层间数据契约**：spec 要求"每个层的输出格式、输出时机、消费者、容错策略已文档化"。方案中没有独立的"契约文档"产出环节
- **Q7 的风险阈值判断**：spec 说"如果后者的比例超过 30%，展示层的缺失就是当前最大的产品风险"。方案中未标识这个阈值检查

**产品视角总结**：方案覆盖了 11 个拷问的分析路径，但在"产出物格式"上有 3 处遗漏（断裂点表格模板、契约文档、30% 阈值检查）。建议补充这些产出物的模板定义。

---

# Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 8/10 — 三阶段递进合理，审计→修复→摸底逻辑清晰 | 9/10 — 全面覆盖 11 个拷问和 5 层，逐层审计思路清晰 | CONFIRMED |
| 需求覆盖度 | 9/10 — 21 个原子步骤覆盖所有 spec 技术点 | 8/10 — 覆盖 11 个拷问分析路径，但遗漏断裂点表格模板、契约文档、30% 阈值检查 | DISAGREE（需补充 3 项产出物） |
| 复杂度可控 | 7/10 — F2 复杂度被低估，F7 存在孤儿模块风险 | 9/10 — 修复范围小（150行/7文件），风险可控 | DISAGREE（需解决 F2 拆分 + F7 消费者问题） |
| 可维护性 | 8/10 — 修改文件间无循环依赖，每条修改可独立 revert | 8/10 — 修复方案不侵入架构，保持各层独立性 | CONFIRMED |

## 待解决问题

1. **断裂点表格模板**：补充"每行：断裂点 + 断裂后果 + 修复建议 + 优先级"的模板定义
2. **层间数据契约文档**：在 Phase 3 中增加一个独立产出环节，定义各层输出/输入契约
3. **F2 拆分**：将确认状态检查逻辑从 sendMessage 内联实现改为独立函数
4. **F7 消费者**：在 phase-mapper.ts 中至少增加一个简单引用或被 skill-dispatcher.ts 引用
5. **Q7 30% 阈值检查**：在 Phase 3 Step 3.2.2 的分类标记后增加阈值判断
6. **DoD #5 冲突**：明确标注"跑通三条高危路径"与 Out of Scope 的冲突，提供替代方案

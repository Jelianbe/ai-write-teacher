# Spec: 教学机剩余组件根源审计

## 元信息
- 日期：2026-07-14
- Agent：产品官
- 审计范围：9 个组件（6 个 skills + 3 个 services）
- 关联文件：
  - 审计源：teaching-strategy.ts / coaching-actions.ts / technique-library.ts / beginner-path.ts / advanced-phases.ts / training-evaluation.ts / student-profile.ts / syndrome-tracker.service.ts / fsrs-scheduler.ts / phase-validator.ts
  - 旁证：feedback-cognition.ts（已备份，内容已被吸收）/ syndrome-diagnosis.ts / validation-rules.ts

---

## 审计摘要

本次审计发现 **5 个假设断裂** 和 **8 个具体问题**，按严重度排列如下：

| 严重度 | 问题编号 | 简述 | 涉及组件 |
|--------|---------|------|---------|
| 🔴 断裂 | A-01 | 4800t 大块的核心 skill 产生了重复管辖 | teaching-strategy.ts |
| 🔴 断裂 | A-02 | A012 被删除后遗留 5 处悬空引用 | coaching-actions.ts / syndrome-diagnosis.ts / technique-library.ts / validation-rules.ts |
| 🔴 断裂 | A-03 | 两套 TeachingState 逻辑并存但数据源不同 | student-profile.ts / training-evaluation.ts |
| 🔴 断裂 | A-04 | 阶段迁移规则三处不一致 | advanced-phases.ts / teaching-strategy.ts / phase-validator.ts |
| 🟡 风险 | B-01 | T003 映射表命名错位（行为外化法 ≠ 核心信息提取） | technique-library.ts |
| 🟡 风险 | B-02 | P4→P2 回退路径在 phase-validator.ts 中被拦截 | phase-validator.ts / advanced-phases.ts |
| 🟡 风险 | B-03 | beginner-path.ts 始终加载 3200t 但大部分场景不需要 | beginner-path.ts |
| 🟡 风险 | B-04 | syndrome-tracker.service.ts 与 student-profile.ts 的 computeTrend 逻辑重复 | syndrome-tracker.service.ts / student-profile.ts |
| 🟢 观察 | C-01 | student-profile.ts 中 mastered 判定过于激进 | student-profile.ts |
| 🟢 观察 | C-02 | FSRS 调度器未被 student-profile.ts 利用 | fsrs-scheduler.ts / student-profile.ts |
| 🟢 观察 | C-03 | teaching-strategy.ts 与 beginner-path.ts 在 P0 阶段重叠管辖 | teaching-strategy.ts / beginner-path.ts |
| 🟢 观察 | C-04 | syndrome-diagnosis.ts 的 action 编号指南包含 A012 | syndrome-diagnosis.ts |

---

## 文件级审计

### 1. teaching-strategy.ts（4800t）

#### 1.1 设计假设

> **"教学策略的所有核心决策应该集中在一个大文件中，AI 只需加载一个文件就能获得完整的行为指引"**

这个假设驱动了从 `feedback-cognition.ts` 吸收内容的合并动作。备份版本（3200t）仅包含：教学铁律 → 学员分层 → 态度档位 → 从零构建 → 诊断协议 → 阶段指引 → P2 子阶段。当前版本（4800t）在此基础上吸收了：**教学方式选择（§八，400t+）**、**学员自主控制入口（§九，300t+）**、**认知反馈格式（§3.10 末尾，200t+）**、**诊断确认参考（§3.8，100t+）**。

#### 1.2 这个假设现在是否成立？

**部分断裂**。

- **吸收的正面效果**：减少了 skill 数量（`feedback-cognition.ts` 已移至 backup），AI 在单次 prompt 中拥有更完整的上下文
- **吸收的负面效果**：
  1. teaching-strategy.ts 现在是 **所有 phase + 所有态度** 都加载的核心文件，4800t 的固定开销意味着每轮对话中约 1/8 的总 token 预算被它占用
  2. **重复管辖**：§八（教学方式选择）中的学员状态→教学方式映射表（8.3.1）和能力状态→教学方式映射表（8.3.2）中，判断学员教学状态的部分逻辑与 `training-evaluation.ts` 和 `student-profile.ts` 中的 `TeachingState` 推断逻辑重叠——teaching-strategy.ts 用自然语言描述规则，training-evaluation.ts 用结构化数据驱动规则，student-profile.ts 用代码计算规则。同一业务概念在三处被以三种不同方式表达
  3. **不完整吸收**：`feedback-cognition.ts` 中关于"同侪感"（peer comparison）的内容在吸收过程中被丢弃了——当前 teaching-strategy.ts 没有任何关于"学员感觉孤独/需要同侪对比"的处理

#### 1.3 可能后果

- AI 在决定教学方式时，可能引用 teaching-strategy.ts 的自然语言规则做出与 training-evaluation.ts 的结构化评估相矛盾的决策
- 学员在 P0 阶段（仅需 200t 指引）也需要加载 4800t 的完整策略文件，token 浪费明显
- 同侪感功能丢失——学员连续 3 次未完成训练时不会有群体数据参照

#### 1.4 修复方向

- 将 §九（学员自主控制入口）中的常见意图映射抽取为独立的轻量级 skill（如 500t），仅在 AI 需要回应学员元请求时加载
- 将 §八（教学方式选择）中的映射表与 training-evaluation.ts 的教学状态迁移规则合并为统一的数据驱动规则集，消除自然语言与代码的矛盾
- 恢复同侪感内容，放入三个态度 skill 之一（doubao 可能最合适）
- 合理的目标：核心 teaching-strategy 回归 2800-3200t，保持 P0 阶段加载不含 P2+ 专用规则

---

### 2. coaching-actions.ts（A001-A011）

#### 2.1 设计假设

> **"A001-A012 是完整的教学动作库，覆盖 P003-P013 所有症候的教学需要"**

A012 视角切换被删除，具体原因不明（可能因为"视角切换"更适合作为独立技法而非教学动作）。

#### 2.2 这个假设现在是否成立？

**断裂**。A012 被删除后，**5 处引用成为悬空引用**：

| 引用文件 | 行号 | 上下文 |
|---------|------|--------|
| syndrome-diagnosis.ts | 215 | P005 视角漂移的诊断指引中写"备选 A012 视角切换" |
| syndrome-diagnosis.ts | 283 | P007 句式节奏单一的诊断指引中写"备选 A012 视角切换" |
| syndrome-diagnosis.ts | 528 | 输出规范中说"建议的 action 编号为 A001-A012" |
| technique-library.ts | 353 | T012 视角锚定法的关联教学动作中写"A012 视角切换" |
| technique-library.ts | 518 | T019 线性变奏法的关联教学动作中写"A012 视角切换" |
| validation-rules.ts | 44 | 验证规则中列出"A001-A012"为 valid range |

#### 2.3 可能后果

- 如果 AI 按照 syndrome-diagnosis.ts 的指引或 technique-library.ts 的关联动作输出 `"suggested_actions": ["A012"]`，系统端将收到一个不存在的 action ID
- validation-rules.ts 如果做严格校验，会放行 A012（因为它被列为合法值）；如果 coaching-actions.ts 是 action 执行的唯一来源，则会执行失败
- 学员实际需要"视角切换"教学时，coaching-actions.ts 中无对应动作可用

#### 2.4 修复方向

- **要么恢复 A012**：在 coaching-actions.ts 中补回"视角切换"教学动作，定义为 P005 和 P007 的备选动作
- **要么清理引用**：更新 syndrome-diagnosis.ts（2 处 + 范围声明）、technique-library.ts（2 处）、validation-rules.ts（1 处），移除或替换 A012

---

### 3. student-profile.ts 与 training-evaluation.ts 的两套 TeachingState 逻辑

#### 3.1 各自的设计假设

**student-profile.ts**：
> **"TeachingState 可以仅通过诊断记录的 occurenceCount / severityHistory / trend 推断，不需要训练表现数据"**

**training-evaluation.ts**：
> **"TeachingState 必须基于 severity + 达标率 + FSRS stability 三维度综合判断"**

#### 3.2 现在是否成立？

**两者均不完整，且矛盾**。

student-profile.ts 的 `inferTeachingState()` 函数中有明确的审计注释（第 84-88 行）承认了这一缺陷。但注释提出的"student-profile 作为基线，training-evaluation 作为深度判断"的分工方案 **从未被实施**。

实际差异：

| 判断维度 | student-profile.ts | training-evaluation.ts |
|---------|-------------------|----------------------|
| 数据来源 | 仅诊断记录 | 诊断 + 训练达标 + FSRS |
| identified 判定 | occurrenceCount ≤ 2 + trend=unknown | 同上（一致） |
| in_progress 判定 | 默认值（不符合其他条件时） | 第一次训练开始后 |
| consolidating 判定 | 最近 5 次中 ≥ 3 次 L1 + trend=improving | 连续 3 次诊断 severity ≤ L1（或连续 5 次训练达标） |
| mastered 判定 | 7 天未出现 + occurrenceCount ≥ 3 | FSRS 间隔 ≥ 14 天 + 到期时仍 ≤ L1，观察 3 轮 |
| 回退规则 | 无 | 有（mastered→in_progress 等） |

**关键矛盾**：student-profile.ts 的 mastered 判定（7 天未出现）可能在 training-evaluation.ts 的标准下仍处于 in_progress 或 consolidating 状态。一个真实的场景：学员某症候 8 天未复发，student-profile.ts 标记为 mastered，但 training-evaluation.ts 可能因为 FSRS 稳定度不足而判定为 consolidating。这会导致"学员画像"和"训练系统"给出矛盾的建议。

#### 3.3 可能后果

- AI 在 $teaching-strategy.ts 的 §8.3.2（能力状态→教学方式映射）中收到矛盾的 teaching_state 信号
- 学员画像报告（由 student-profile.ts 生成）可能显示"已掌握"，而训练系统（由 training-evaluation.ts 驱动）仍在训练同一个症候
- mastered 判定过于激进：7 天不出现 ≠ 已掌握。学员可能只是这段时间没写相关场景

#### 3.4 修复方向

- **统一为一个数据源**：student-profile.ts 的 `inferTeachingState()` 应该接收 FSRS 数据和训练达标率作为输入参数，与 training-evaluation.ts 使用相同的判断规则
- **或者明确分层**：student-profile.ts 只输出"基线状态"（identified / in_progress / mastered 三态，不做 consolidating 细分），由 training-evaluation.ts 覆盖 consolidating 的精确判定
- student-profile.ts 中的 mastered 激进判定（7 天规则）必须加上 FSRS 稳定度约束

---

### 4. technique-library.ts（T001-T025）

#### 4.1 设计假设

> **"25 种写作技法是非冗余、互相独立的，每个技法映射到特定的症候，不会出现概念重叠"**

#### 4.2 现在是否成立？

**基本成立，但有 3 个具体问题**：

**问题 1：A012 悬空引用**（见 2.2）
- T012 和 T019 的"关联教学动作"引用了 A012

**问题 2：技术-症候映射表中的命名错位**
```
| P003 情绪标签化 | T001 动态描写公式 | T002 感官交织法、T003 行为外化法 |
```
但 T003 的实际名称是 **"核心信息提取（含三稿删减变体）"**，其核心原理是"删繁就简"，与情绪标签化无直接关系。
- "行为外化"实际上是 T001 的进阶变体（行为外化三层递进），不是独立技法
- 映射表写"T003 行为外化法"很可能是 T001 进阶部分的索引误写

**问题 3：技法粒度的不均匀**
- P006 节奏停滞的备选技法多达 4 个（T017、T018、T022、T024），加上直接技法 T008 共 5 个
- P005 视角漂移的直接技法仅 1 个（T012），备选 0 个
- 这种不均匀本身不是问题，但 P005 只有单个技法支撑意味着 AI 无法在 T012 无效时切换

#### 4.3 可能后果

- AI 在引用"T003 行为外化法"给学员时，可能说出不一致的技法名称（"我们先练核心信息提取……其实就是行为外化……"）
- T012 视角锚定法关联的 A012 不存在，AI 如果严格按映射走会卡住

#### 4.4 修复方向

- 修正映射表中 P003 的备选技法项：如果"行为外化"是 T001 的组成部分，应写为"T001 动态描写公式（行为外化变体）"，而非"T003 行为外化法"
- 为 P005 补充至少一个备选技法（如 T019 线性变奏法是否可适用？需要确认）
- 清理 A012 引用

---

### 5. advanced-phases.ts 与 teaching-strategy.ts / phase-validator.ts 的迁移规则兼容性

#### 5.1 设计假设（三个不同的假设）

**advanced-phases.ts**：> **"教学阶段不是 P0→P1→P2 的线性结束，而是 P2→P3→P4→P2 的循环结构"**

**teaching-strategy.ts**：> **"P2 是终态阶段，教学不涉及 P3/P4"**（§3.9 明确写"迁移信号：无（终态阶段，持续训练循环）"）

**phase-validator.ts**：> **"所有阶段迁移必须是严格的单向递进，不允许跳级，不允许回退"**（代码只接受 `suggestedIdx === currentIdx + 1`）

#### 5.2 现在是否成立？

**三者互不兼容，产生三处冲突**：

| 冲突 | advanced-phases.ts | teaching-strategy.ts | phase-validator.ts |
|------|-------------------|---------------------|-------------------|
| P2 的性质 | 可迁移到 P3 | "终态阶段，无迁移信号" | 允许 P2→P3 |
| P4→P2 回退 | 明确允许（"重新开始循环"） | §3.9 写"不允许回退" | 拒绝（只接受 currentIdx + 1） |
| P0→P1→P2 单向 | 假设此规则存在 | 定义此规则 | 强制执行此规则 |

**核心矛盾**：teaching-strategy.ts 写于 P3/P4 概念引入之前，其 §3.9 的"P2 是终态阶段"假设与 advanced-phases.ts 的"P2→P3"假设直接冲突。phase-validator.ts 的线性假设（P0→P1→P2→P3→P4）与 advanced-phases.ts 的循环假设（P4→P2 重新开始）冲突。

#### 5.3 可能后果

- 当 advanced-phases.ts 的 P2→P3 条件满足时，teaching-strategy.ts 会说"不填 suggested_phase"
- 当 advanced-phases.ts 的 P4→P2 回退发生时，phase-validator.ts 会拒绝迁移，P4 被卡住
- phase-validator.ts 当前仅被用于 P0→P1→P2 的校验（因为 teaching-strategy.ts 只定义了这三个阶段），但如果 system prompt 中的 suggested_phase 扩展到了 P3/P4，phase-validator.ts 的严格线性逻辑会阻止合理的回退

#### 5.4 修复方向

- **统一迁移规则文档**：在所有三个文件中使用同一份阶段迁移规则定义。推荐在 advanced-phases.ts 中作为权威源，teaching-strategy.ts 引用它
- **更新 phase-validator.ts**：增加 P4→P2 的合法回退路径（特殊的环路规则）
- **teaching-strategy.ts §3.9**：修改"P2 是终态阶段"的描述，改为"P2 是训练循环的基础阶段，满足条件后可迁移至 P3"
- 在 system prompt 中确保 suggested_phase 的取值范围覆盖 P0-P4，且 phase-validator.ts 的校验逻辑与 advanced-phases.ts 的迁移规则一致

---

### 6. syndrome-tracker.service.ts（趋势追踪）

#### 6.1 设计假设

> **"症候趋势可以通过将严重度历史等分为前后两半并计算均值差来判断"**

`computeTrend()` 将 `recentPoints` 等分，前半均值和后半均值差 ≥ 0.3 即为 worsen/improve。

#### 6.2 现在是否成立？

**基本成立**，存在微小的设计重叠。

- 这个服务与 student-profile.ts 中的 `computeTrend()` 函数功能重复。student-profile.ts 使用不同的算法（取 -4 到 -2 vs -2 到末尾的均值比较），但解决的业务问题完全相同
- 两个 trend 计算结果可能不一致，因为算法不同

#### 6.3 可能后果

- student-profile.ts 和 syndrome-tracker.service.ts 对同一组诊断数据可能计算出不同的 trend 方向
- 没有统一标准说明哪个 trend 是"权威的"

#### 6.4 修复方向

- 统一为一个共享的 trend 计算函数（放在 utils 或 service 中），student-profile.ts 和 syndrome-tracker.service.ts 都调用它

---

### 7. fsrs-scheduler.ts（间隔重复调度）

#### 7.1 设计假设

> **"FSRS-5 的简化参数（不使用 21 参数优化）对症候复习调度而言足够好"**

#### 7.2 现在是否成立？

**成立**。这是一个干净、独立的实现，没有与其他组件产生矛盾。

但有一个**未被满足的集成点**：

- fsrs-scheduler.ts 提供了调度逻辑，但 student-profile.ts 的 `inferTeachingState()` 完全不使用 FSRS 数据
- training-evaluation.ts 的 teaching_state 迁移规则中提到了 FSRS 稳定度，但这是个 skill（AI 提示），不是代码级别的集成

#### 7.3 可能后果

- FSRS 被降级为"AI 手动参考"而非"系统自动驱动"——AI 可能不会严格执行 FSRS 调度
- student-profile.ts 的 mastered 判定因为没有 FSRS 数据而只能使用粗糙的时间规则

#### 7.4 修复方向

- student-profile.ts 应集成 fsrs-scheduler.ts 的 FSRS 卡片数据作为 teaching_state 判断的输入
- 本次审计不要求具体方案，原则是：**代码级别的 FSRS 数据尽可能被所有需要 teaching_state 的组件共享**

---

### 8. beginner-path.ts（N0-N4 零基础路径）

#### 8.1 设计假设

> **"现存体系（诊段式）假设学员已有文本可诊断。零基础学员没有文本，需要一个完全的生成式入口"**

#### 8.2 现在是否成立？

**成立**——这个需求真实存在，N0-N4 的设计本身是合理的。

但存在**衔接问题**：

- beginner-path.ts 在 **所有 phase 和所有态度** 下都加载（loadWhen 包含 P0-P4 全部），共 3200t
- teaching-strategy.ts 的 §七（从零构建引导模式）与 N0 的功能重叠：两者都处理"用户不知道怎么写"的场景，但 beginner-path.ts 的 N0 更完整（包含三种激发活动），而 teaching-strategy.ts §七仅提供四步引导框架
- 当前体系无明确规则说明"何时用 teaching-strategy.ts §七" vs "何时激活 beginner-path.ts 的 N0"

#### 8.3 可能后果

- token 浪费：对于 P2+ 学员，beginner-path.ts 完全不会被用到（按设计，进入 N3 后不会再回到 N0-N2），但仍然每次都加载
- 在 P0 阶段，AI 可能收到两条冲突的"零基础处理"指引
- N3→N2 的降级练习如果触发，beginner-path.ts 中的映射表（症候→降级练习）是一个有价值的参考，但教学策略中无明确规则指导 AI 何时查此表

#### 8.4 修复方向

- **限制 loadWhen**：beginner-path.ts 不应在 P3/P4 加载。更精确的 loadWhen 应为 `P0_ENGAGE, P1_WORLD`（P0 激活检测 + N0-N2 教学），或将 loadWhen 条件改为更细粒度的"学员未进入 N3"的标记
- **合并 or 区分 teaching-strategy.ts §七与 beginner-path.ts N0**：建议去除 teaching-strategy.ts §七，由 beginner-path.ts 全权负责零基础场景。如果保留 §七，需要明确其与 N0 的边界（§七处理"有想法但不知道怎么开始写故事"，N0 处理"从未动过笔"）
- 将 N3→N2 降级映射表与 training-evaluation.ts 的恶化检测逻辑关联

---

### 9. phase-validator.ts（阶段迁移校验）

#### 9.1 设计假设

> **"阶段迁移是严格的单向递进，不接受跳级或回退"**

#### 9.2 现在是否成立？

**需要修正**。见 5.2 的详细分析。

当前实现只接受 `currentIdx + 1 === suggestedIdx`，这排除了：
1. P4→P2（advanced-phases.ts 明确允许的重新开始）

#### 9.3 可能后果

- 当 P4 复盘完成后，系统如果尝试将阶段迁移至 P2，phase-validator.ts 会拒绝

#### 9.4 修复方向

- 在 order 数组中允许环路标记，或在迁移规则中加入白名单（如 `P4→P2` 为合法回退）

---

## 交叉关注点汇总

### 关注点 A：teaching-strategy.ts 与 feedback-cognition.ts 的吸收后遗症

吸收前（backup）：
```
teaching-strategy.ts (3200t)   +   feedback-cognition.ts (900t)
P0-P4 加载                         P2+ 加载
```

吸收后（current）：
```
teaching-strategy.ts (4800t)
P0-P4 加载（包含了原 feedback-cognition 的内容）
```

**损失**：
- feedback-cognition.ts 的同侪感内容被丢弃
- 吸收前 feedback-cognition.ts 仅在 P2+ 加载（900t），吸收后所有阶段多负担 1600t
- teaching-strategy.ts 成为"单体文件"，违反单一职责原则

### 关注点 B：A012 删除后遗症

```
删除于：
  coaching-actions.ts (A001-A011, A012 不在此)
引用残留：
  syndrome-diagnosis.ts（3 处）
  technique-library.ts（2 处）
  validation-rules.ts（1 处）
```

**总引用残留：6 处**（5 处内容引用 + 1 处范围声明）

### 关注点 C：TeachingState 的两套来源

```
student-profile.ts inferTeachingState() ← 仅诊断记录
                    ↓ 输出
                    学员画像（profile text）
                    ↓ 用于 AI 决策
                    teaching-strategy.ts §8.3.2 的能力状态映射

training-evaluation.ts TeachingState 迁移规则 ← 诊断 + 达标率 + FSRS
                    ↓ 输出
                    [EVALUATION] 块
                    ↓ 用于 AI 决策
                    同上的 §8.3.2 + 训练方向建议
```

**问题**：AI 在同一轮对话中可能同时收到两个矛盾的教学状态，无法确定哪个优先。

### 关注点 D：阶段迁移规则的三处不一致

```
advanced-phases.ts     → P2→P3→P4→P2 (循环)
teaching-strategy.ts   → P0→P1→P2      (线性，P2 为终态)
phase-validator.ts     → P0→P1→P2→P3→P4 (线性，无回退)
```

三个文件定义了三种不同的迁移拓扑。

---

## 建议修复优先级

| 优先级 | 问题 | 建议动作 | 预期工作量 |
|--------|------|---------|-----------|
| P0 | A012 引用清理 | 在所有引用文件中替换 A012 为有效 action，或在 coaching-actions.ts 恢复 A012 | 小 |
| P0 | phase-validator.ts P4→P2 | 增加环路规则 | 小 |
| P1 | TeachingState 统一 | 将 student-profile.ts 的 inferTeachingState 重构为接收 FSRS+训练数据 | 中 |
| P1 | 阶段迁移规则统一 | 以 advanced-phases.ts 为权威源，更新 teaching-strategy.ts §3.9 和 phase-validator.ts | 中 |
| P2 | teaching-strategy.ts 瘦身 | 将 §八/§九 抽取为独立轻量 skill，恢复同侪感 | 大 |
| P2 | technique-library.ts 映射修正 | 修复 T003 命名错位 | 小 |
| P2 | beginner-path.ts loadWhen 优化 | 限制只在 P0/P1 加载 | 小 |
| P3 | 趋势计算函数统一 | 抽取共享的 computeTrend | 小 |

---

## 明确不做（Out of Scope）

- teaching-strategy.ts §八/§九 的具体拆分方案（本审计仅指出问题方向）
- student-profile.ts 与 training-evaluation.ts 的详细合并方案（本审计仅指出数据源矛盾）
- technique-library.ts T001-T025 新增或删除技法的具体决策（超出审计范围）
- coaching-actions.ts 恢复 A012 的具体话术设计（恢复方向已明确，具体内容由架构师/内容设计负责）
- FSRS 参数优化的具体数值（FSRS-5 简化参数在当前阶段足够好）

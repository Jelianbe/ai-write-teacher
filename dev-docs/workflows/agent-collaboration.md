# 月笙写作教练 — 多 Agent 协作工作流（Trae 版）

> 灵感来源：[garrytan/gstack](https://github.com/garrytan/gstack)（Claude Code 上的 23-agent 虚拟工程团队）
> 适配 Trae 的 Task 工具能力，精简为 7 个核心 agent。

---

## 一、设计哲学

### 1.1 从 GStack 继承的核心思想

| 思想 | 在本项目的落地 |
|:-----|:---------------|
| **角色驱动而非流程驱动** | 每个 agent 有明确的角色定位、输入契约、输出契约、禁止事项 |
| **边界隔离** | Review/QA/CSO agent 只读不改代码，保证客观性 |
| **产物契约传递** | agent 之间通过 Markdown 文件传递（spec.md → plan-review.md → code → review-report.md） |
| **多闸门防自欺** | EXIT GATE（每阶段）+ FINAL GATE（用户确认）+ DECISION AUDIT TRAIL |
| **决策分级自治** | Mechanical（静默自动）/ Taste（自动+呈现）/ User Challenge（永不自动） |
| **Dual Voices** | 关键决策点可启动 2 个 subagent 独立审查，通过 Consensus Table 汇聚 |

### 1.2 与 GStack 的关键差异

| 维度 | GStack（Claude Code） | 本项目（Trae） |
|:-----|:---------------------|:---------------|
| Agent 载体 | SKILL.md 文件 + slash command | Task subagent + agent 定义文件 |
| 模型多样性 | Claude + Codex 双模型 | Trae Task subagent（同模型，但独立上下文） |
| 浏览器能力 | 常驻 Chromium 守护进程 | 通过 adb + BlueStacks 验证 |
| 远程协作 | 隧道 + 配对 agent | 不需要（solo 开发） |
| 并行审查 | 4-phase 顺序 + 层内双 voice | 2-3 个 subagent 并行审查 |

### 1.3 不照搬的部分

- **23 个 agent 过度设计**：solo 开发者不需要 iOS QA / CSO / Guard / Freeze 等角色
- **常驻浏览器守护进程**：项目是 React Native，不是 Web，用 BlueStacks + adb 替代
- **GitHub issue/worktree 编排**：项目用本地文件 + git，不需要 GitHub 集成
- **Codex 双模型**：Trae 暂无 Codex 集成，用"同模型独立上下文"替代（效果弱于跨模型，但仍有价值）

---

## 二、7 个 Agent 角色总览

```
Think → Plan → Build → Review → Test → Ship → Reflect
  │       │       │        │        │      │       │
  ▼       ▼       ▼        ▼        ▼      ▼       ▼
产品     架构    工程     审查     QA     发布    复盘
官       师      师       官       师     师      官
```

| 阶段 | Agent | 角色 | 改代码 | commit | 触发方式 |
|:-----|:------|:-----|:-------|:-------|:---------|
| Think | **产品官** | YC 导师灵魂拷问 | 否 | 否 | 用户发起 |
| Plan | **架构师** | 方案设计 + 多视角审查 | 否 | 否 | 用户确认后 |
| Build | **工程师** | 代码实现 | 是 | 否 | 架构师产出通过后 |
| Review | **审查官** | 代码审查 + 安全扫描 | 否 | 否 | 工程师完成后 |
| Test | **QA 师** | 功能测试 + 边界验证 | 否 | 否 | 审查通过后 |
| Ship | **发布师** | commit + 版本管理 | 否 | 是 | QA 通过后 |
| Reflect | **复盘官** | 经验沉淀 + 债务记录 | 否 | 否 | 每个 Phase 结束 |

---

## 三、Agent 协作流程

### 3.1 完整链路（一个功能的生命周期）

```
用户提出需求
    │
    ▼
[1. 产品官] ── 灵魂拷问 ──► spec.md（需求规格）
    │
    ▼ 用户确认 spec
    │
[2. 架构师] ── 方案设计 + 并行审查 ──► plan.md（技术方案）
    │         ├── 工程视角 subagent
    │         ├── 产品视角 subagent
    │         └── Consensus Table 汇聚
    │
    ▼ 用户确认 plan
    │
[3. 工程师] ── 代码实现 ──► 代码变更（未 commit）
    │
    ▼
[4. 审查官] ── 代码审查 ──► review-report.md
    │         ├── 结构性问题检查
    │         ├── 安全扫描
    │         └── 对抗式审查（独立 subagent）
    │
    ▼ 审查通过（或有条件通过）
    │
[5. QA 师] ── 功能测试 ──► qa-report.md
    │         ├── 核心链路验证
    │         ├── 边界用例测试
    │         └── BlueStacks 真机验证
    │
    ▼ QA 通过
    │
[6. 发布师] ── commit + 版本 ──► git commit + changelog
    │
    ▼
[7. 复盘官] ── 经验沉淀 ──► retro.md + debt.md（每 Phase 结束）
    │
    ▼
闭环：retro 的经验反馈到下一轮产品官的 Think
```

### 3.2 轻量链路（小改动/bugfix）

对于小改动（<50 行），可跳过产品官和架构师，走快速通道：

```
用户提出小改动
    │
    ▼
[3. 工程师] ── 代码实现
    │
    ▼
[4. 审查官] ── 快速审查（只检查 CRITICAL 类）
    │
    ▼
[5. QA 师] ── 快速验证（只验证核心链路）
    │
    ▼
[6. 发布师] ── commit
```

### 3.3 判断标准：走完整链路还是轻量链路

| 条件 | 链路 |
|:-----|:-----|
| 新功能 / 架构变更 / >100 行改动 | 完整链路 |
| 50-100 行改动 / 中等复杂度 | 完整链路（可跳过产品官） |
| <50 行 / bugfix / 配置调整 | 轻量链路 |

---

## 四、产物契约

每个 agent 的产物都是 Markdown 文件，存放在 `dev-docs/artifacts/` 下：

```
dev-docs/artifacts/
├── specs/           # 产品官产出
│   └── {feature}-spec.md
├── plans/           # 架构师产出
│   └── {feature}-plan.md
├── reviews/         # 审查官产出
│   └── {feature}-review-{YYYYMMDD}.md
├── qa-reports/      # QA 师产出
│   └── {feature}-qa-{YYYYMMDD}.md
├── retros/          # 复盘官产出
│   └── phase-{N}-retro-{YYYYMMDD}.md
└── decisions/       # 决策审计轨迹
    └── decision-log.md
```

### 产物格式规范

每个产物文件必须包含：
- **元信息**：日期、agent 角色、关联功能
- **结论**：PASS / FAIL / CONDITIONAL
- **详情**：检查项、发现、建议
- **签名**：agent 角色名 + 日期

---

## 五、Task 工具调用规范

### 5.1 主 Agent（编排器）的职责

主 agent（即与用户对话的 AI）承担 **autoplan 协调器** 的角色：
1. 根据需求判断走完整链路还是轻量链路
2. 按顺序调度各阶段的 subagent
3. 收集 subagent 的产物，传递给下一阶段
4. 在关键节点（spec 确认、plan 确认、最终验收）请求用户决策
5. 记录 Decision Audit Trail

### 5.2 Subagent 调用模板

调用 subagent 时，主 agent 必须在 `query` 参数中包含：
- **角色定义**：你是 XX agent（从 agent 定义文件加载）
- **任务上下文**：当前功能、前一阶段产物路径
- **输入契约**：需要读取哪些文件
- **输出契约**：产出什么文件、什么格式
- **禁止事项**：角色边界
- **验证命令**：如何验证产出（如 tsc --noEmit）

### 5.3 并行审查的 Consensus Table

当架构师阶段需要并行审查时，主 agent 同时启动 2-3 个 subagent：

```
主 agent
    ├── subagent A（工程视角）：读 plan.md，从架构/复杂度/可维护性评分
    ├── subagent B（产品视角）：读 plan.md + spec.md，从用户价值/需求覆盖评分
    └── subagent C（设计视角）：读 plan.md，从 UI/UX 一致性评分（可选）

主 agent 收集 3 个 subagent 的结果，汇聚为 Consensus Table：
| 维度 | 工程视角 | 产品视角 | 设计视角 | 状态 |
|------|---------|---------|---------|------|
| ...  | ...     | ...     | ...     | CONFIRMED / DISAGREE |
```

---

## 六、门禁机制

### 6.1 EXIT GATE（每阶段结束）

每个 agent 完成后，必须满足以下条件才能进入下一阶段：
- 产物文件已生成且格式正确
- 结论明确（PASS / FAIL / CONDITIONAL）
- FAIL 时必须提供具体修复建议
- CONDITIONAL 时必须列出残留风险

### 6.2 FINAL GATE（用户确认）

以下节点必须请求用户确认，不可自动决策：
- spec.md 确认（产品官 → 架构师）
- plan.md 确认（架构师 → 工程师）
- 最终验收（QA 通过后 → 发布）

### 6.3 Decision Audit Trail

所有决策（特别是"为什么这样做而不是那样做"）记录到 `dev-docs/artifacts/decisions/decision-log.md`，格式：

```markdown
## {日期} — {功能名} — {决策内容}

**决策**：{选择了什么}
**备选**：{放弃了什么}
**理由**：{为什么}
**决策级别**：Mechanical / Taste / User Challenge
**决策者**：{agent 角色} / {用户}
```

---

## 七、回退与降级

### 7.1 审查未通过

- **CRITICAL 问题**：必须修复后重新提交审查
- **INFORMATIONAL 问题**：可修复或记录为债务，条件性通过

### 7.2 QA 未通过

- **核心链路失败**：必须修复后重新 QA
- **边界用例失败**：记录为债务，条件性通过

### 7.3 降级为轻量链路

如果完整链路中某阶段发现问题较小，主 agent 可决定后续阶段降级为轻量链路。

---

## 八、与 R30 工作流的关系

R30 工作流（用户既有的反馈处理流程）与本工作流的关系：

| R30 步骤 | 对应 Agent | 说明 |
|:---------|:-----------|:-----|
| 预分类 | 产品官 | 判断反馈类型和优先级 |
| 查重 | 产品官 | 检查是否已有类似需求 |
| 溯源 | 产品官 | 追溯反馈来源 |
| 原子化拆分 | 架构师 | 拆分为可执行任务 |
| 用户确认 | FINAL GATE | 请求用户确认 |
| Git 备份 | 发布师 | commit 前备份 |
| 执行 | 工程师 | 代码实现 |
| 验收 | QA 师 | 功能验证 |
| 闭环 | 复盘官 | 状态更新 + 经验沉淀 |

R30 的 Step 4.5（skill 库检索）对应本工作流的"架构师加载 SKILL 文件"环节。

---

## 九、启动检查清单

在开始使用多 agent 工作流前，确认：

- [ ] `dev-docs/agents/` 目录下有 7 个 agent 定义文件
- [ ] `dev-docs/artifacts/` 目录结构已创建
- [ ] 主 agent 理解自己的编排器职责
- [ ] 用户理解 FINAL GATE 的确认义务
- [ ] BlueStacks + adb 环境可用（QA 师需要）

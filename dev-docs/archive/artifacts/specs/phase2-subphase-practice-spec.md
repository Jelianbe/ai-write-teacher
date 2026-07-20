# Spec: Phase 2 子阶段管理与练习任务系统

## 元信息
- 日期：2026-07-12
- Agent：产品官
- 关联 Phase：Phase 2

## 需求背景

Phase 1 已完成教学阶段递进（P0_ENGAGE → P1_WORLD → P2_PRACTICE_LOOP），但 P2 阶段是一个"黑盒"——用户进入训练循环后，缺乏明确的子流程指引和任务感。当前 `teaching_state` 表中已有 `current_subphase` 字段（预留但保持 NULL），需要激活这个字段来实现结构化的训练流程。

## 用户故事

### US-2-1 子阶段切换
作为 **正在写作训练的用户**，我希望 **AI 教练在 P2 阶段按"诊断→练习→反馈"流程引导我**，以便 **训练有明确的节奏，不迷失方向**。

### US-2-2 练习任务管理
作为 **有写作症候的用户**，我希望 **看到当前正在解决的问题清单和对应的练习任务**，以便 **清楚知道该做什么，追踪训练进度**。

### US-2-3 任务完成反馈
作为 **完成练习的用户**，我希望 **AI 评估我的练习成果并给出针对性反馈**，以便 **知道哪里改进了，下一步该怎么做**。

## 核心问题（灵魂拷问记录）

### Q1 真实需求在哪里？

**行为证据**：
- Phase 1.4 完成后，用户进入 P2_PRACTICE_LOOP 阶段，但 AI 教练的行为没有变化——还是"聊天"模式，没有任务感
- `active_problem` 表记录了症候，但用户在 UI 中无法看到当前正在解决的问题清单
- `diagnosis_results.suggested_actions` 字段记录了建议动作，但这些动作没有转化为可执行的任务

### Q2 现状 workaround 成本？

当前用户的 workaround 是"靠自己理解 AI 的建议"：
- 用户在 P2 阶段收到诊断后，需要自己决定下一步做什么
- AI 的建议散落在对话历史中，无法集中查看和追踪
- 缺乏"完成→评估→反馈→下一任务"的闭环，用户感觉"一直在聊天，没有真正进步"

### Q3 谁迫切需要？

1. **持续使用 App 的写作者**：用户坚持到 P2 阶段，说明有较强的学习动机，但缺乏结构化的训练路径会导致流失
2. **有明确症候的用户**：诊断出具体问题（如"节奏拖沓"、"人物扁平"）的用户，需要针对性的练习来改进
3. **自我驱动型用户**：这类用户需要清晰的任务列表和进度反馈来保持动力

## 验收标准（DoD）

1. **子阶段切换**：P2 阶段下，系统支持 DIAGNOSIS（诊断）→ PRACTICE（练习）→ FEEDBACK（反馈）三个子阶段的循环切换，用户进入 P2 后自动从 DIAGNOSIS 开始
2. **练习任务列表**：对话页侧边栏显示当前会话的 active_problem 列表，每个问题关联 suggested_actions，点击可查看详细信息
3. **任务完成标记**：用户完成练习后，可标记任务状态为"已完成"，系统记录完成时间并触发 AI 评估
4. **子阶段 UI 指示**：对话页 header 显示当前子阶段（如"训练中 - 练习阶段"），颜色区分
5. **练习反馈流程**：用户提交练习后，AI 给出评估反馈，根据反馈结果决定是否进入下一个子阶段循环

## 明确不做（Out of Scope）

- 不实现子阶段之间的自动迁移规则（Phase 2 先实现手动切换，自动规则留到后续）
- 不实现跨会话的任务同步（任务只属于当前会话）
- 不实现任务优先级排序（按创建时间顺序显示）
- 不实现练习任务的模板系统（当前使用 suggested_actions 作为任务内容）

## 关联文件

- 数据模型：[schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)（teaching_state.current_subphase, active_problem, diagnosis_results.suggested_actions）
- Phase 1.4 spec：[phase1-4-teaching-state-machine-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/phase1-4-teaching-state-machine-spec.md)
- Skill 系统：[skill-dispatcher.ts](file:///d:/teacher/yuesheng-android/src/services/skill-dispatcher.ts)
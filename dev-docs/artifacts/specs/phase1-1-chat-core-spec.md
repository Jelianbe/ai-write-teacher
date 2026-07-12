# Spec: Phase 1.1 聊天核心（Task 1.3）

## 元信息
- 日期：2026-07-12
- Agent：产品官
- 关联 Phase：Phase 1.1
- 关联 Task：P0 清单 Task 1.3（聊天功能 - 发消息收回复）

## 需求背景

Phase 0 已完成数据层（9 张表 + DAO）、LLM 封装（streamChat + 配置管理）、三 Tab 骨架。当前对话页是静态占位。

本 Task 的目标：**跑通"发消息 → 收流式回复 → 消息持久化"核心链路**，让应用第一次"活起来"——能和 AI 对话，且杀 App 后消息不丢。

## 用户故事

作为写作者，我希望在对话页能发消息并收到 AI 的流式回复，且重新打开 App 后历史消息还在，以便我有持续的对话体验。

## 核心问题（灵魂拷问记录）

### Q1 真实需求在哪里？
用户在 BlueStacks 上看到应用只有静态占位页，无法验证核心链路是否跑通。真实需求是"验证应用能和 LLM 对话且数据持久化"——这是后续所有功能（诊断、教学、Skill 系统）的基础。

### Q3 谁迫切需要？
用户自己（solo 开发者）。不跑通这个链路，Phase 1 的后续 Task（1.4 诊断解析、1.5 教学状态机）都无法验证。这是阻塞后续开发的基座。

### Q4 最小可付费版本？
- 跳过精细 UI（Task 1.1 的聊天气泡组件、输入栏组件先用最简版）
- 跳过 Skill 系统（Task 1.2 用硬编码 system prompt 代替）
- 只做：发消息 → 调 streamChat → 流式渲染 → 写 messages 表 → 会话列表更新

## 验收标准（DoD）

1. **能发消息**：在对话页输入文字，点击发送按钮，消息出现在界面上
2. **能收流式回复**：AI 回复以流式方式逐字显示在界面上（不是一次性出现）
3. **消息持久化**：发送和接收的消息都写入 messages 表，杀 App 再开后历史消息仍在
4. **会话列表更新**：发送消息后，会话的 preview 和 updated_at 自动更新
5. **无崩溃**：发送、接收、杀 App 重开的完整流程无运行时错误

## 明确不做（Out of Scope）

- **精细 UI**：不做聊天气泡组件的精致设计（圆角、头像、时间戳等），用最简样式
- **Skill 系统**：不加载 11 个 Skill 文件，用硬编码的简单 system prompt 代替
- **诊断解析**：不解析 AI 回复中的诊断 JSON，不做诊断卡片
- **教学状态机**：不做阶段切换、态度切换
- **离线态灰显**：不做无网络时输入栏禁用（LLM 封装已有网络检测，会报错但不灰显）
- **React.memo 优化**：不做气泡性能优化（消息量小，无性能问题）
- **会话列表页**：不做会话列表页的完整 UI（用最简列表展示 session 列表即可）
- **新建会话**：不新建会话，使用一个默认会话（或首次发消息时自动创建）
- **多会话切换**：不支持在多个会话间切换
- **流式取消**：不支持中途取消流式请求（abortSignal 已在 LLM 封装中预留，但 UI 不做取消按钮）

## 技术约束

- 使用现有 `src/services/llm-client.ts` 的 `streamChat` 函数
- 使用现有 `src/db/dao/` 的 DAO（如需要新增 DAO，在 plan 阶段确定）
- 使用 Zustand 管理聊天状态（新建 chat store）
- 硬编码 system prompt 内容：简单的"你是月笙写作教练，帮助用户提升写作能力"

## 关联文件
- P0 清单：[P0开发任务清单-修订版.md](file:///d:/teacher/yuesheng-android/P0开发任务清单-修订版.md)（Task 1.3 在第 83-89 行）
- 数据模型：[PRD-V2.1-数据模型规格.md](file:///d:/teacher/yuesheng-android/PRD-V2.1-数据模型规格.md)
- LLM 封装：[llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)
- 数据库 schema：[schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)（messages 表在第 45-52 行）
- 当前对话页：[index.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/index.tsx)

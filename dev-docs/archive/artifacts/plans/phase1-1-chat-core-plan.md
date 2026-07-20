# Plan: Phase 1.1 聊天核心（Task 1.3）

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase1-1-chat-core-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/phase1-1-chat-core-spec.md)

## 方案概述

利用现有数据层（basic-dao.ts 的 addMessage/listMessages/createBlankSession）和 LLM 封装（llm-client.ts 的 streamChat），新建 Zustand chat store + chat service，重写对话页 UI，跑通"发消息 → 流式回复 → 持久化"链路。

## 文件清单
| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | src/store/chat-store.ts | Zustand store，管理聊天状态 |
| 新建 | src/services/chat-service.ts | 业务逻辑层，串联 DAO + LLM |
| 修改 | src/app/(tabs)/index.tsx | 重写为可对话的页面 |

## 数据层影响
- 不需要新表/新字段
- 不需要迁移脚本
- 不影响 DAO（已有 addMessage/listMessages/createBlankSession/listSessions）

## 状态层影响
- 新增 Zustand store：chat-store
- state：currentSessionId, messages, isStreaming, streamingContent, error
- actions：initSession, sendMessage, loadMessages, clearError

## 实现步骤（原子化拆分）

### 步骤 1：新建 chat-store.ts（可独立验证）
- 定义 ChatState 接口：currentSessionId, messages, isStreaming, streamingContent, error
- 定义 ChatActions 接口：initSession, sendMessage, loadMessages, clearError, _setInternal
- 创建 Zustand store
- **依赖方向声明**：store action 调用 service 函数，service 通过回调参数返回数据（不反向写 store）
- 验证：tsc --noEmit 通过

### 步骤 2：新建 chat-service.ts（依赖步骤 1）
- 实现 `initSession()` 函数：
  1. 调用 `listSessions()` 取最近会话（已按 updated_at DESC 排序）
  2. 若有 → 返回首条 session.id
  3. 若空 → 调用 `createBlankSession()` 新建
  4. 返回 sessionId
- 实现 `sendMessage(sessionId, content, callbacks)` 函数：
  1. 调用 `addMessage(sessionId, 'user', content)` 写入用户消息
     - 注意：addMessage 内部已在事务中更新 sessions.preview 和 updated_at（DoD 4 自动满足）
  2. 从 `listMessages(sessionId)` 获取历史消息（此时已含刚写入的 user 消息）
  3. 构建 LLM messages 数组：`[{role:'system', content: SYSTEM_PROMPT}, ...history.map(m => ({role: m.role, content: m.content}))]`
     - **不重复追加 user 消息**（history 已含）
  4. 调用 `streamChat(messages, callback, abortSignal)`：
     - callbacks.onStream(contentDelta)：累加到 streamingContent
     - callbacks.onComplete(fullContent)：写入 `addMessage(sessionId, 'assistant', fullContent)`
     - callbacks.onError(error)：错误处理
  5. 错误处理（try/catch 包裹整个流程）：
     - catch 时：callbacks.onError(error)
     - 不写入部分内容到 DB（避免脏数据）
- 实现 `loadMessages(sessionId)` 函数：调用 `listMessages(sessionId)` 返回消息数组
- 验证：tsc --noEmit 通过

### 步骤 3：重写 index.tsx（依赖步骤 1+2）
- 使用 chat-store 的 state 和 actions
- 消息列表：FlatList 渲染 messages + streamingContent（流式时末尾追加"正在输入"气泡）
- 输入栏：TextInput + 发送按钮（发送时调用 store.sendMessage）
- 初始化：useEffect 中调用 initSession + loadMessages
- store.sendMessage 内部调用 service.sendMessage，传入 callbacks：
  - onStream：set({ streamingContent: prev + delta })
  - onComplete：set({ isStreaming: false, streamingContent: '' }) + loadMessages 刷新
  - onError：set({ isStreaming: false, streamingContent: '', error: msg })
- 验证：
  - tsc --noEmit 通过
  - BlueStacks 上能发消息、收流式回复
  - 杀 App 重开后历史消息仍在
  - 发送后 listSessions 的 preview/updated_at 已更新
  - 完整流程无运行时错误

## 复杂度评估
- 预估改动行数：~250 行（store ~80 + service ~60 + UI ~110）
- 涉及文件数：3
- 新增类/服务数：2（chat-store, chat-service）
- 复杂度判定：○ 简单 ● 中等 ○ 复杂

## 关键设计决策

### 1. System Prompt 硬编码
```typescript
const SYSTEM_PROMPT = '你是月笙写作教练，一位专业的写作指导老师。你的任务是通过对话帮助用户提升写作能力。';
```
不做 Skill 加载，后续 Task 1.2 替换。

### 2. 流式渲染策略
- store 中维护 `streamingContent` 字段
- streamChat 回调中累加 content 到 `streamingContent`
- UI 中 messages 列表末尾追加一个"正在输入"的气泡显示 `streamingContent`
- 完成后将完整内容写入 DB，清空 `streamingContent`，刷新 messages 列表

### 3. 会话管理策略
- App 启动时调用 `initSession()`：检查是否有最近会话，有则用，无则新建
- 不做多会话切换（Out of Scope）
- currentSessionId 存在 store 中

### 4. 消息历史构建
- 调用 LLM 前，先 addMessage 写入 user 消息，再 listMessages 获取历史（已含 user）
- 构建 messages 数组：`[{role:'system', content: SYSTEM_PROMPT}, ...history.map(m => ({role: m.role, content: m.content}))]`
- **不重复追加 user 消息**（history 已含）
- 不做 token 截断（P0 不做，消息量小）

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 7/10 — store-service 循环依赖风险 | 8/10 — 分层正确 | DISAGREE → 已修订：明确依赖方向 |
| 需求覆盖度 | — | 8/10 — DoD 4 隐式覆盖 | CONFIRMED → 已显式说明 |
| 错误处理 | 6/10 — 完全缺失 | 7/10 — try/catch 未定义 | CONFIRMED → 已补全 try/catch + callbacks |
| 消息历史构建 | P1 — 重复注入 bug | — | CONFIRMED → 已修复：不重复追加 user |
| 复杂度 | 8/10 — 合理 | — | CONFIRMED |
| Out of Scope | — | 9/10 — 全部合规 | CONFIRMED |

### P1 问题修复状态
1. ✅ 消息历史重复注入 → 已修订：listMessages 已含 user，不重复追加
2. ✅ store-service 循环依赖 → 已修订：明确依赖方向（store → service，service 通过 callbacks 返回）
3. ✅ 错误处理缺失 → 已修订：try/catch + onStream/onComplete/onError callbacks

### P2 问题处理
- initSession 逻辑统一：listSessions 取最近 → 空则 createBlankSession
- listMessages 排序：P0 消息量小，秒级精度足够，不加 seq
- 流式性能：P0 不做节流，后续 Task 1.3 优化时加 150ms 节流
- "刷新 messages"：明确为 loadMessages 重新查 DB（保证一致性）
- 回退方案精简：删除"回退为 useState"（不现实）

## 决策记录
- 选择"store + service 分离"而非"store 内部直接调 LLM"：职责分离，service 可独立测试
- 选择"streamingContent 单独字段"而非"直接 push 到 messages"：避免流式过程中频繁修改 messages 数组导致重渲染
- 选择"initSession 而非硬编码 sessionId"：为后续多会话留接口

## 回退方案
- 如果 streamChat 在 BlueStacks 上不工作，回退为非流式调用（fetch 一次性返回，需在 llm-client 中新增 stream=false 模式）
- 如果 FlatList 性能差，回退为 ScrollView（消息量小，无性能问题）

# Spec: Phase 1.3 诊断解析器

## 元信息
- 日期：2026-07-12
- Agent：产品官
- 关联 Phase：Phase 1.3
- 关联 Task：Task 1.4（诊断解析器）/ Task 1.5（诊断持久化与跨轮次锁定）

## 需求背景

Phase 1.2（Skill 系统 + 态度机 + API 配置 UI）已通过 QA 验收，应用现在具备"月笙人格"——5 个 core skill + 1 个 attitude skill 拼接进 system prompt，AI 回复有了教学骨架和态度差异。但当前存在一个阻塞产品价值显现的核心问题：

**AI 教练对用户的诊断是"一次性"的——每轮对话结束后，诊断结果就消失了。**

具体表现：
1. **无结构化诊断提取**：teaching-strategy 3.6 要求 AI 做"隐性诊断"（症候判断只在内部使用），3.7 要求"诊断锁定——跨轮次一致性"。但当前 AI 的回复是纯自然语言文本，没有任何机制从回复中提取结构化诊断数据（症候、建议动作、根因分析）。AI 在第 N 轮诊断出"说明书症候"，第 N+1 轮完全可能"忘记"这个判断，因为诊断结果既没有持久化，也没有注入回上下文。

2. **数据层已就绪但无人写入**：`diagnosis-dao.ts` 已实现完整的 `commitDiagnosis` 事务（INSERT diagnosis_results → UPSERT active_problem → UPDATE sessions.diagnosis_summary → UPDATE teaching_state.current_phase），数据库 schema（diagnosis_results / active_problem 表 + 索引）也已建好。但 `chat-service.ts` 的 `sendMessage` 流程在 `onComplete` 回调中只做了 `loadMessages()` 刷新消息列表，**从未调用过 `commitDiagnosis`**。数据管道是"断"的——有库、有 DAO、有类型，但没有数据流入。

3. **跨轮次诊断锁定无法实现**：teaching-strategy 3.7 的行为指引要求"第 2 轮起：先回顾锁定的症候"。但当前 system prompt 只拼接静态 skill 内容，不包含任何"已锁定诊断"上下文。AI 无法知道自己在之前轮次诊断过什么，自然无法"回顾"和"锁定"。

本 Phase 解决的核心问题：**打通"LLM 输出 → 结构化提取 → 持久化 → 下轮注入"的完整数据闭环**，让 AI 教练真正"记住"对用户的诊断。

## 用户故事

### 主故事
作为写作者，我希望 AI 教练能记住之前对话中对我的写作问题的诊断（比如"视角漂移""说明书症候"），在后续对话中围绕已诊断的问题持续训练我，而不是每轮都从头扫描、反复问同样的问题，以便我感受到 AI 教练是有连续记忆的、教学是递进深入的而非原地打转的。

### 子故事 1（诊断提取）
作为 AI 教练系统，我希望 LLM 的回复中能嵌入结构化诊断数据（用特殊标记包裹的 JSON 块），同时用户在界面上只看到自然语言部分、看不到诊断块，以便诊断数据能被程序提取但又不会违反"隐性诊断铁律"（teaching-strategy 3.6）和"禁止暴露内部编号"（validation-rules V-03）。

### 子故事 2（诊断持久化）
作为 AI 教练系统，我希望提取出的诊断数据能自动写入数据库（diagnosis_results 表记录每次诊断、active_problem 表追踪活跃症候、sessions.diagnosis_summary 缓存摘要），以便诊断结果跨会话存活、可供后续教学状态机和成长页查询使用。

### 子故事 3（跨轮次锁定）
作为写作者，当我第 N 轮被 AI 诊断出某个写作问题后，第 N+1 轮对话时 AI 能自动知道我之前被诊断的问题列表，围绕这些已有问题继续教学（训练、验证进步），而不是重新诊断，以便教学体验是连贯递进的——这对应 teaching-strategy 3.7"诊断锁定"。

## 核心问题（灵魂拷问记录）

### Q1 真实需求在哪里？

真实需求不是"实现一个 JSON 解析器"或"调用 commitDiagnosis 函数"——这些是手段。真实需求是：**当用户和 AI 教练进行到第 3 轮对话时，AI 仍然知道第 1 轮诊断出了什么问题，并且围绕那个问题继续训练用户**。

行为证据：
- 当前 sendMessage 流程：用户发消息 → AI 流式回复 → addMessage 存储 → loadMessages 刷新。整个过程中没有任何诊断数据的提取和持久化。AI 的回复是纯文本，`commitDiagnosis` 从未被调用，`diagnosis_results` 表永远是空的。
- teaching-strategy 3.7 明确要求"诊断锁定——跨轮次一致性"，3.7 的行为指引第 1 条说"第 2 轮起：先回顾锁定的症候"。但当前 system prompt 是静态拼接的 6 个 skill 文本，不包含任何动态的"已锁定诊断"信息。AI 无从回顾。
- 验证方式：在当前应用中发 3 轮消息，查询 `diagnosis_results` 表 → 结果为空；查询 `active_problem` 表 → 结果为空；查询 `sessions.diagnosis_summary` → 仍为初始值 `{}`。

### Q2 现状 workaround 成本？

当前没有 workaround——诊断数据根本不存在。用户和 AI 聊了 10 轮后，AI 对用户的理解和第 1 轮完全一样。这导致：
- AI 可能在每轮都问"你觉得你的叙事视角是什么"（因为不记得之前问过）
- 用户感觉 AI"没记性"，教学体验退化为"每次都从头来"
- 后续 Phase 1.4（教学状态机）完全没有数据基础——状态机需要读取 active_problem 来决定教学阶段迁移，但表是空的

### Q3 谁迫切需要？

1. **开发者自己（作为第一个真实用户和测试者）**：Phase 1.3 是 Phase 1.4（教学状态机）的前置依赖。不打通诊断数据闭环，Phase 1.4 的状态机没有输入可读、没有迁移依据可判。这是阻塞教学链路完整闭环的关键环节。

2. **任何持续使用 App 的写作者**：用户使用写作教练的核心期待是"AI 越聊越懂我"。如果 AI 每轮都失忆，用户会很快失去信心——"它根本不记得我说过什么"。跨轮次诊断锁定是"AI 教练"区别于"一次性问答工具"的底线能力。

不做的后果：
- Phase 1.4+ 全部建立在空数据之上 → 教学状态机无法运行
- 产品核心价值"AI 写作教练"退化为"AI 写作问答工具" → 无差异化竞争力

### Q4 最小可付费版本？

能想象的最小切入点：

- **输出协议**：LLM 在自然语言回复末尾附加一个 `[YS_DIAGNOSIS]...[/YS_DIAGNOSIS]` 标记包裹的 JSON 块。只定义协议格式，不做复杂的内容验证（只做 JSON 合法性 + 字段白名单检查）。
- **解析器**：在 onComplete 时解析完整文本，提取 JSON 块，清理用户可见内容。流式过程中拦截标记起始位置后的内容不转发给 UI。解析失败则静默降级（记日志、跳过诊断写入、照常存储回复）。
- **持久化**：复用已有的 `commitDiagnosis` 事务（diagnosis_results + active_problem + diagnosis_summary 三表联动），不新增 DAO 文件。
- **上下文注入**：新增 `listActiveProblems` 查询函数，在 buildSystemPrompt 或 sendMessage 中注入"已锁定诊断"上下文段。注入格式为自然语言描述列表（含内部编号，但只在 system prompt 内部，用户不可见）。
- **Skill 指导**：在 teaching-strategy.ts 新增 3.8 节"诊断输出协议"，指导 LLM 如何附加诊断块。

砍掉：教学状态机迁移逻辑（Phase 1.4）、问题自动解决（resolveProblem 调用）、confidence 阈值自动决策、诊断结果 UI 展示。

这四件事做完，AI 教练第一次具备了"记住诊断 → 跨轮一致 → 持续训练"的闭环能力——这是"教练"而非"问答工具"的分水岭。

---

## In Scope（P0 必做）

### 1. LLM 输出协议设计
- 定义分隔符格式：`[YS_DIAGNOSIS]` ... `[/YS_DIAGNOSIS]` 包裹的 JSON 块，位于回复末尾
- 定义 JSON schema：与 `DiagnosisResult` 类型对齐（不含 `session_id` / `message_id`，由解析器填充）
- 明确字段必填/可选规则（`syndromes` / `suggested_actions` / `confidence` 必填；`root_cause_analysis` / `next_focus` / `suggested_phase` 可选）

### 2. Skill 指导（修改 teaching-strategy.ts）
- 在 teaching-strategy.ts 中新增 **3.8 节"诊断输出协议"**，指导 LLM：
  - 何时附加诊断块（诊断场景）/ 何时不附加（闲聊、从零构建引导 6.3）
  - 诊断块的格式（分隔符 + JSON 字段说明）
  - 自然语言部分绝不能引用诊断块中的内部编号（V-03 红线）
  - `confidence` 取值范围与含义
  - `suggested_phase` 仅在需要阶段迁移时填写

### 3. 诊断解析器
- 从完整回复文本中提取 `[YS_DIAGNOSIS]` 与 `[/YS_DIAGNOSIS]` 之间的 JSON
- JSON.parse + 字段白名单校验（`syndromes` 数组结构、`severity` 枚举值、`confidence` 数值范围、`suggested_phase` 枚举值）
- 解析失败降级：`__DEV__` 下 `console.warn` 记录原因，不 throw、不阻断消息存储
- 返回 `{ displayContent: string, diagnosis: DiagnosisResult | null }`

### 4. 流式拦截
- 在 chat-service 的流式累加过程中维护状态：检测到 `[YS_DIAGNOSIS]` 起始标记后，停止向 `callbacks.onStream` 转发后续 delta
- 分隔符可能跨 chunk 到达（一个 delta 只包含 `[YS_DIAG`），解析器需基于累加内容 `fullContent` 判断是否已进入诊断块
- 进入诊断块前的部分仍正常转发给 onStream（用户看到的是干净的自然语言）

### 5. 显示内容清理
- `addMessage` 写入 messages 表的 content 是**清理后**的内容（诊断块之前的全部文本），不含 `[YS_DIAGNOSIS]` 标记及 JSON
- 历史消息加载（listMessages）返回的也是清理后内容，LLM 在后续轮次看到的上下文中不含诊断块

### 6. chat-service 集成
- `sendMessage` 的流程调整为：流式累加 + 拦截 → onComplete 时解析 → addMessage(清理后内容) 返回 messageId → 若 diagnosis 非空则 `commitDiagnosis({ ...diagnosis, session_id, message_id: messageId })`
- 诊断写入失败不阻断消息存储（消息已在 DB，诊断可后续补）

### 7. 跨轮次诊断上下文注入
- 新增 `listActiveProblems(sessionId)` 查询函数（diagnosis-dao.ts），返回当前会话 status='active' 的症候列表
- 在 `sendMessage` 构建 LLM messages 时，若会话有活跃症候，注入一段"已锁定诊断"上下文（作为 system message 的一部分或独立的 system message）
- 注入格式含 `syndrome_id` / `name` / `severity`（内部编号只在 system prompt 中，用户不可见）

### 8. P0 阶段 teaching_state 处理
- LLM 返回 `suggested_phase` 时，`commitDiagnosis` 已有逻辑直接写入 `teaching_state.current_phase`
- P0 **不做**阶段迁移校验（不校验 P0→P1→P2 的合法性），信任 LLM 建议
- Phase 1.4 将补齐状态机迁移规则与 subphase 逻辑

---

## Out of Scope（明确不做）

1. **教学状态机迁移逻辑**：不实现 P0→P1→P2 的迁移条件判断、迁移校验、entry/exit action。`suggested_phase` 直接写库，不做规则校验（推 Phase 1.4）。
2. **teaching_state.current_subphase 管理**：不写入或维护 subphase 字段（推 Phase 1.4）。
3. **诊断结果 UI 展示**：不在对话页或任何页面向用户展示诊断数据（症候列表、confidence、root_cause 等）。诊断是内部数据，用户不可见（teaching-strategy 3.6）。
4. **诊断驱动的内容过滤**：不基于诊断结果过滤或修改 LLM 的自然语言输出（如检测到低 confidence 时自动追加提示语）。
5. **历史诊断回溯查询 UI**：不在成长页或详情页展示历史诊断记录列表（`listDiagnosesForRef` 已存在但 P0 不接入 UI）。
6. **confidence 阈值自动决策**：不基于 confidence 值自动决定是否采纳诊断、是否提示用户、是否降级处理。confidence 只存储，不驱动逻辑。
7. **问题自动解决（resolveProblem 自动调用）**：`resolveProblem` 函数已存在于 diagnosis-dao.ts，但 P0 不在任何流程中自动调用。active_problem 只增不改状态（新增 active / 更新已有，不标记 resolved）。问题解决推 Phase 1.4（LLM 判定用户进步 → 信号化解决 → 调用 resolveProblem）。
8. **诊断驱动态度自动切换**：不基于诊断结果自动切换态度档位（如检测到 L3 严重症候自动切 sensei）。态度切换仍由用户手动操作。
9. **多轮诊断 diff 追踪**：不记录"第 N 轮诊断相比第 N-1 轮新增/变化了什么"。diagnosis_results 表按时间戳可追溯，但 P0 不做 diff 计算。
10. **非诊断场景的诊断块**：teaching-strategy 6.3"从零构建引导模式"下，诊断引擎不启动，LLM 不附加诊断块。闲聊、问候等非诊断场景同理不附加。
11. **诊断块 JSON Schema 的深度校验**：P0 只做字段白名单 + 类型检查 + 枚举值校验，不做 JSON Schema 完整规范验证（如 evidence 数组长度限制、explanation 字数限制等）。
12. **诊断块的 LLM 输出格式重试**：如果 LLM 输出的诊断块 JSON 不合法，P0 直接降级跳过，不自动请求 LLM 重新输出。
13. **诊断数据加密存储**：diagnosis_results 表中的数据明文存储，不做字段级加密（DB 本身已在设备本地，且诊断数据不含敏感个人信息）。

---

## 验收标准（DoD）

### 协议设计（3 条）

**DoD-1：分隔符格式明确且唯一**
- 回复中诊断块的起始分隔符为 `[YS_DIAGNOSIS]`，结束分隔符为 `[/YS_DIAGNOSIS]`
- 两个分隔符之间的内容为 JSON 文本
- 诊断块必须位于回复的最末尾（自然语言在前，诊断块在后）
- 验证方式：代码检查 teaching-strategy.ts 3.8 节内容，确认分隔符字符串与 spec 一致；grep `[YS_DIAGNOSIS]` 在 skill 文件中出现且格式正确

**DoD-2：JSON schema 与 DiagnosisResult 类型对齐**
- 诊断块 JSON 包含字段：`syndromes`（必填，Syndrome[]）、`suggested_actions`（必填，string[]）、`root_cause_analysis`（可选，string|null）、`next_focus`（可选，string|null）、`confidence`（必填，0-1 number）、`suggested_phase`（可选，'P0_ENGAGE'|'P1_WORLD'|'P2_PRACTICE_LOOP'）
- `session_id` 和 `message_id` 不在 LLM 输出的 JSON 中，由解析器从运行时上下文填充
- `target_ref_type` 和 `target_ref_id` 不在 LLM 输出的 JSON 中，由 `commitDiagnosis` 内部取会话主引用填充
- Syndrome 对象包含：`syndrome_id`（string）、`name`（string）、`severity`（'L1'|'L2'|'L3'）、`evidence`（string[]）、`explanation`（string）
- 验证方式：对比 spec 中定义的 JSON schema 与 `src/types/db.ts` 的 `DiagnosisResult` / `Syndrome` 类型定义，字段名和类型完全一致

**DoD-3：teaching-strategy.ts 新增 3.8 节诊断输出协议**
- teaching-strategy.ts 的 content 字符串中新增 `### 3.8 诊断输出协议` 章节
- 章节内容包含：分隔符格式说明、JSON 字段说明、何时附加/不附加诊断块的规则、自然语言部分禁止引用内部编号的红线（引用 V-03）、confidence 取值说明、suggested_phase 使用说明
- 新增内容不破坏 teaching-strategy.ts 现有的 3.1-3.7 节结构和内容
- 验证方式：Read teaching-strategy.ts，确认 3.8 节存在且内容完整；grep `3.8` 在文件中出现；现有 3.6/3.7 节内容未被修改

### 解析器（4 条）

**DoD-4：解析器能从完整文本中提取诊断 JSON**
- 输入：包含 `[YS_DIAGNOSIS]...[/YS_DIAGNOSIS]` 的完整回复文本
- 输出：`{ displayContent: string（诊断块之前的全部文本，trim 尾部空白）, diagnosis: DiagnosisResult | null }`
- diagnosis 对象的 `session_id` 和 `message_id` 由调用方填充（解析器返回时不含这两个字段，或由调用方覆盖）
- 验证方式：构造含诊断块的测试字符串，调用解析器，断言 displayContent 不含分隔符且 diagnosis 对象字段与 JSON 内容一致

**DoD-5：流式过程中检测到分隔符后停止转发给 onStream**
- chat-service 的 streamChat 回调中，当累加内容 `fullContent` 包含 `[YS_DIAGNOSIS]` 起始标记后，后续 delta 不再调用 `callbacks.onStream`
- 分隔符可能跨 chunk 到达（如一个 delta 只含 `[YS_DIAG`，下一个含 `NOSIS]`），解析逻辑基于 `fullContent` 累加判断而非单个 delta
- 进入诊断块前的内容（包括 `[YS_DIAGNOSIS]` 出现前的最后一个 delta 中属于自然语言的部分）仍正常转发给 onStream
- 验证方式：在 `__DEV__` 模式下打印 onStream 收到的完整内容，确认不含 `[YS_DIAGNOSIS]` 及后续 JSON；模拟跨 chunk 分隔符场景，确认拦截正确

**DoD-6：解析失败时优雅降级**
- 以下情况均不 throw、不阻断消息存储、不崩溃：
  - 回复中不含 `[YS_DIAGNOSIS]` 标记（非诊断场景）→ displayContent = 原文，diagnosis = null
  - 含起始标记但不含结束标记 `[/YS_DIAGNOSIS]` → displayContent = 标记前的文本，diagnosis = null，`__DEV__` 下 warn 日志
  - JSON.parse 失败（JSON 语法错误）→ displayContent = 起始标记前的文本，diagnosis = null，`__DEV__` 下 warn 日志
  - 字段校验失败（如 severity 不是 L1/L2/L3、confidence 不是 0-1 数值）→ displayContent = 起始标记前的文本，diagnosis = null，`__DEV__` 下 warn 日志
- 验证方式：构造 4 种异常输入分别调用解析器，确认返回值正确且无异常抛出；logcat 中可见 warn 日志

**DoD-7：用户可见内容（messages 表 + UI 流式）无诊断块残留**
- `addMessage` 写入 messages 表的 content 为清理后的文本（诊断块之前的全部内容），不含 `[YS_DIAGNOSIS]` / `[/YS_DIAGNOSIS]` / JSON
- 流式过程中 onStream 收到的拼接内容也不含诊断块
- `listMessages` 加载历史消息时返回的 content 不含诊断块（因为写入时已清理）
- 验证方式：发送一条触发诊断的消息后，查询 messages 表最新 assistant 消息的 content 字段，确认不含 `[YS_DIAGNOSIS]` / `[/YS_DIAGNOSIS]` / `syndrome_id` / `confidence` 等诊断 JSON 关键词

### 持久化（3 条）

**DoD-8：含诊断块时 diagnosis_results 表写入**
- 解析器返回非 null 的 diagnosis 且校验通过时，调用 `commitDiagnosis({ ...diagnosis, session_id, message_id })`
- diagnosis_results 表新增一行，`syndromes` / `suggested_actions` 字段为 JSON 字符串，`confidence` 为数值，`message_id` 关联到对应的 assistant 消息
- `target_ref_type` / `target_ref_id` 由 commitDiagnosis 内部取会话主引用填充（若会话有主引用）
- 验证方式：发送一条含诊断块的 AI 回复后，查询 `SELECT * FROM diagnosis_results WHERE session_id = ? ORDER BY created_at DESC LIMIT 1`，确认行存在且字段值与诊断 JSON 一致

**DoD-9：active_problem 表 UPSERT 同步**
- 诊断 JSON 中每个 syndrome 被 UPSERT 到 active_problem 表：新症候 → INSERT（status='active'），已有症候 → UPDATE（更新 name/severity，重置 status='active'，resolved_at=NULL）
- 不在诊断 JSON 中的已有 active 症候保持不变（不被标记为 resolved，不被删除）——对应 3.7"不替换已锁定症候，追加到锁定列表"
- 验证方式：第 1 轮诊断含 syndrome_id=P001 → 查询 active_problem 表有 P001 行 status='active'；第 2 轮诊断含 P001（更新 severity）+ P002 → 查询 P001 行 severity 已更新且 status 仍='active'，P002 行新增；P001 不在诊断中但 3.7 要求保留 → 查询确认 P001 行未被删除/未变 resolved

**DoD-10：sessions.diagnosis_summary 更新**
- commitDiagnosis 事务内重算 `diagnosis_summary` JSON：`latest_diagnosed_at`（当前时间戳）、`current_phase`（优先取 suggested_phase，否则取 teaching_state 现有值）、`total_problems`（active_problem 表该会话的总行数）、`resolved_problems`（status='resolved' 的行数）、`top_syndromes`（本次诊断 syndromes 按 severity 降序取前 3）
- sessions 表 `diagnosis_summary` 字段更新为该 JSON 字符串
- 验证方式：诊断写入后查询 `SELECT diagnosis_summary FROM sessions WHERE id = ?`，parse JSON 后确认各字段值与 DB 实际状态一致（total_problems = active_problem 行数，top_syndromes 长度 ≤ 3 且按 severity 排序）

### 集成（2 条）

**DoD-11：chat-service.sendMessage onComplete 接入解析与持久化**
- sendMessage 流程调整为：流式累加 + 拦截 → 流结束 → 解析 fullContent → addMessage(清理后内容) → 若 diagnosis 非空则 commitDiagnosis → 调用 callbacks.onComplete
- addMessage 写入的是清理后内容（DoD-7），commitDiagnosis 使用 addMessage 返回的 messageId
- 诊断写入失败（commitDiagnosis throw）不阻断 onComplete 回调（消息已存储），`__DEV__` 下 warn 日志
- 验证方式：代码检查 sendMessage 实现，确认调用链顺序为 addMessage → commitDiagnosis → onComplete；模拟 commitDiagnosis 抛异常，确认 onComplete 仍被调用且消息已在 messages 表中

**DoD-12：不含诊断块的回复正常工作（无回归）**
- 当 AI 回复不含 `[YS_DIAGNOSIS]` 标记时（闲聊、从零构建引导等场景），sendMessage 流程不受影响：正常流式、正常存储、onComplete 正常回调
- 不调用 commitDiagnosis（diagnosis 为 null 时不调用）
- 不写入 diagnosis_results / active_problem 表
- 验证方式：发一条普通消息（如"你好"），确认 AI 回复正常显示、messages 表正常写入、diagnosis_results 表无新增行

### 安全（2 条）

**DoD-13：用户在 UI 上看不到任何诊断数据**
- 流式过程中 onStream 收到的内容不含诊断块（DoD-5 拦截）
- messages 表存储的 content 不含诊断块（DoD-7 清理）
- 用户界面上显示的消息文本中不出现 `[YS_DIAGNOSIS]` / `[/YS_DIAGNOSIS]` / `syndrome_id` / `confidence` / `root_cause_analysis` / `suggested_actions` / `suggested_phase` 等诊断 JSON 的 key 名或 value 值
- 验证方式：adb shell uiautomator dump 对话页 UI，搜索诊断相关关键词（`YS_DIAGNOSIS` / `syndrome` / `confidence` / `root_cause`），结果为空

**DoD-14：用户可见内容中不暴露内部编号（V-03 合规）**
- messages 表 content 中不出现 P001-P010 / A001-A012 / I001-I006 / H001-H002 / E001-E005 等内部编号
- 内部编号只存在于：诊断 JSON 块（已被清理，不入 messages 表）、diagnosis_results 表 syndromes JSON 字段、active_problem 表 syndrome_id 字段、system prompt 的"已锁定诊断"上下文段
- 验证方式：查询 messages 表所有 assistant 消息的 content，正则匹配 `[PAIHE]\d{3}`，结果为空；查询 diagnosis_results 表 syndromes 字段，确认内部编号存在（证明内部使用正常）

### 性能（2 条）

**DoD-15：解析过程不阻塞 UI 线程**
- 解析器在 onComplete 回调（async 上下文）中执行，不在流式 onStream 回调中执行
- JSON.parse + 字段校验的耗时对用户不可感（单次 < 5ms，基于 RN JS 线程）
- commitDiagnosis 是 async 函数，不阻塞 UI 渲染
- 验证方式：在解析和 commitDiagnosis 前后打时间戳日志（`__DEV__` 模式），确认总耗时 < 50ms；流式过程中 UI 无卡顿（肉眼观察或帧率监控）

**DoD-16：所有 SQL 操作使用参数化查询，tsc 编译 0 错误**
- diagnosis-dao.ts 中所有 SQL 语句使用 `?` 占位符 + 参数数组，不使用字符串拼接 SQL（已有实现，确认不被破坏）
- 新增的 `listActiveProblems` 函数同样使用参数化查询
- `npx tsc --noEmit` 退出码 0，无类型错误
- 验证方式：代码检查 diagnosis-dao.ts 中所有 `db.runAsync` / `db.getFirstAsync` / `db.getAllAsync` 调用，确认 SQL 字符串中无变量插值；运行 `npx tsc --noEmit` 确认 0 错误

---

## 技术约束

1. **复用已有 DAO**：`diagnosis-dao.ts` 已实现 `commitDiagnosis` / `resolveProblem` / `listDiagnosesForRef`，不新增 DAO 文件。仅新增 `listActiveProblems` 查询函数到该文件中。
2. **复用已有类型**：`DiagnosisResult` / `Syndrome` / `DiagnosisSummary` 等类型已在 `src/types/db.ts` 定义，不新增类型文件。解析器产出直接复用 `DiagnosisResult`。
3. **不修改 DB schema**：9 张表的结构（schema.ts SCHEMA_V1）不改动。diagnosis_results / active_problem / sessions / teaching_state 表已满足需求。
4. **不修改 buildSystemPrompt 签名**：若跨轮次诊断上下文注入需要改变 system prompt 构建方式，优先在 sendMessage 中追加一条独立的 system message（包含诊断上下文），而非修改 buildSystemPrompt 的参数列表。保持 buildSystemPrompt 的"纯静态 skill 拼接"职责不变。
5. **解析器作为纯函数**：解析器是无副作用的纯函数（输入文本 → 输出 {displayContent, diagnosis}），不直接调用 DAO。持久化由 chat-service 编排。
6. **流式拦截在 chat-service 层实现**：不修改 llm-client.ts 的 streamChat 接口。llm-client 的 `LlmStreamResponse.diagnosis` 字段（已存在但未使用）在 P0 不启用——解析在 chat-service 层基于 fullContent 完成。

## 风险

### R1：LLM 不稳定输出诊断块
- **风险**：LLM 可能不总是按协议附加诊断块，或附加的 JSON 格式不合法（字段缺失、类型错误、多余逗号等）。
- **影响**：诊断数据缺失，跨轮次锁定中断。但不崩溃（DoD-6 降级保护）。
- **缓解**：DoD-6 的降级机制保证不崩溃；teaching-strategy 3.8 节的指导尽量明确；后续可通过 QA 阶段实测 LLM 遵从率，若低于 80% 则考虑改用 function calling / structured output（但当前 DeepSeek API 的流式模式下 function calling 支持有限，P0 先用文本标记协议）。

### R2：分隔符在自然语言中被意外触发
- **风险**：LLM 或用户在正常文本中写了 `[YS_DIAGNOSIS]` 字符串，导致误拦截。
- **影响**：用户可见内容被截断。
- **缓解**：`[YS_DIAGNOSIS]` 是极低概率出现在中文写作教学对话中的字符串；解析器只在 `[YS_DIAGNOSIS]` 后跟合法 JSON 时才认定为诊断块，否则按 DoD-6 降级（displayContent = 起始标记前的文本，不影响消息存储）。可接受此风险。

### R3：流式拦截的分隔符跨 chunk 拆分
- **风险**：`[YS_DIAGNOSIS]` 可能被拆分到多个 stream delta 中（如 `[YS_DIAG` + `NOSIS]`），导致拦截时机判断复杂。
- **影响**：如果实现不当，部分诊断块内容可能泄漏到 onStream。
- **缓解**：基于 `fullContent` 累加内容判断（而非单个 delta），一旦 `fullContent` 包含完整的 `[YS_DIAGNOSIS]` 字符串即进入拦截状态。对 `[YS_DIAGNOSIS]` 可能部分到达的情况，检测 `fullContent` 尾部是否匹配 `[YS_DIAGNOSIS]` 的任意前缀（如 `[YS_` / `[YS_DIA` 等），若匹配则暂存当前 delta 的可疑部分、不转发给 onStream，等下一个 delta 到达后确认。这是实现层面的细节，spec 只要求行为正确（DoD-5）。

### R4：跨轮次上下文注入的 token 开销
- **风险**：活跃症候列表注入 system prompt 会增加 token 消耗。当 active_problem 积累到 10+ 条时，注入内容可能较长。
- **影响**：system prompt token 预算压力（当前 5 core + 1 attitude ≈ 9700 tokens，加上注入内容可能超 10000）。
- **缓解**：P0 阶段 active_problem 不会很多（用户刚开始用），注入格式精简（每条一行：`[P001] 名称 (severity) — 简述`）。若后续 token 压力大，可限制注入条数（如只注入 top 5 按 severity 排序）。P0 可接受此开销。

### R5：LLM 的 suggested_phase 不可靠
- **风险**：P0 信任 LLM 的 `suggested_phase` 直接写库，但 LLM 可能给出不合理的阶段迁移建议（如 P0 直接跳 P2）。
- **影响**：teaching_state.current_phase 被写入不合理值，影响后续教学流程。
- **缓解**：P0 可接受此风险（状态机校验是 Phase 1.4 的职责）。Phase 1.4 会补齐迁移规则校验（P0→P1→P2 单向递进，不允许跳级）。若 QA 阶段发现 LLM 频繁给出不合理 suggested_phase，可在 P0 临时加一条简单校验：只允许 P0→P0 / P0→P1 / P1→P1 / P1→P2 / P2→P2，不允许回退。

---

## 关联文件

- 产品官 Agent 定义：[01-product.md](file:///d:/teacher/yuesheng-android/dev-docs/agents/01-product.md)
- Phase 1.2 spec（参考格式）：[phase1-2-skill-attitude-api-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/phase1-2-skill-attitude-api-spec.md)
- 类型定义（DiagnosisResult / Syndrome / DiagnosisSummary / DiagnosisRow / ActiveProblem / TeachingProgress）：[db.ts](file:///d:/teacher/yuesheng-android/src/types/db.ts)
- 诊断 DAO（commitDiagnosis / resolveProblem / listDiagnosesForRef 已实现，需新增 listActiveProblems）：[diagnosis-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/diagnosis-dao.ts)
- 聊天服务（sendMessage 流程，onComplete 接入点）：[chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)
- LLM 客户端（streamChat 流式接口，LlmStreamResponse.diagnosis 字段已预留）：[llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)
- Skill 拼接器（buildSystemPrompt，诊断上下文注入的集成点）：[skill-dispatcher.ts](file:///d:/teacher/yuesheng-android/src/services/skill-dispatcher.ts)
- 教学策略 skill（3.6 隐性诊断 / 3.7 诊断锁定，需新增 3.8 诊断输出协议）：[teaching-strategy.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/teaching-strategy.ts)
- 输出验证 skill（V-03 禁止暴露内部编号）：[validation-rules.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/validation-rules.ts)
- Chat store（onComplete 回调当前实现）：[chat-store.ts](file:///d:/teacher/yuesheng-android/src/store/chat-store.ts)
- DB 工具函数（parseJson / stringifyJson / uuid / nowSec）：[index.ts](file:///d:/teacher/yuesheng-android/src/db/index.ts)
- DB schema（diagnosis_results / active_problem / sessions / teaching_state 表结构）：[schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)
- 引用 DAO（getPrimaryReference，commitDiagnosis 内部取主引用用）：[reference-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/reference-dao.ts)

---

## EXIT GATE 自检

- [x] 有明确的用户故事（1 主故事 + 3 子故事）
- [x] 至少 3 条可验证的验收标准（共 16 条，覆盖协议设计 / 解析器 / 持久化 / 集成 / 安全 / 性能六大维度）
- [x] 明确了 Out of Scope（共 13 项）
- [x] 灵魂拷问至少记录了 2 个问答（Q1 + Q2 + Q3 + Q4）
- [ ] **用户已确认 spec**（FINAL GATE — 待用户确认）

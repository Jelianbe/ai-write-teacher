# 决策审计轨迹（Decision Audit Trail）

> 本文件记录所有关键决策，特别是"为什么这样做而不是那样做"。
> 格式遵循 agent-collaboration.md 6.3 节。

---

## 2026-07-12 — 多 Agent 协作架构 — 选择 GStack 完整版

**决策**：采用 GStack 完整版多 agent 协作架构，7 个 agent（产品官/架构师/工程师/审查官/QA师/发布师/复盘官）

**备选**：
1. 轻量版：单 AI + GStack 纪律
2. 混合版：单 AI + 关键门禁用 subagent
3. 完整版：7-agent 协作（本决策选择）

**理由**：
- 用户明确选择"架构最干净"的完整版
- solo 开发者 + AI 协作场景下，agent 边界隔离能保证审查/QA 的客观性
- 产物契约传递（spec → plan → code → review → qa）形成可追溯的决策链
- 与用户既有的 R30 工作流天然契合（预分类→产品官，执行→工程师，验收→QA师）

**决策级别**：User Challenge

**决策者**：用户

**关联文件**：
- [agent-collaboration.md](file:///d:/teacher/yuesheng-android/dev-docs/workflows/agent-collaboration.md)
- [agents/](file:///d:/teacher/yuesheng-android/dev-docs/agents/)

---

## 2026-07-12 — 中文路径问题 — NTFS Junction 方案

**决策**：通过 5 个 NTFS junction 将所有中文路径映射为英文路径

**备选**：
1. 修改 Windows 用户名（系统级风险高）
2. 新建英文用户账户切换（迁移成本高）
3. NTFS junction 映射（本决策选择）

**理由**：
- Gradle/CMake 生成的 prefab_command.bat 包含中文路径，cmd.exe 的 GBK 编码无法处理
- Junction 是 NTFS 原生功能，对应用透明，零性能损失
- 不需要修改系统用户配置，风险最低

**映射列表**：
- D:\teacher\jdk17 → C:\Users\月笙如歌\jdk17
- D:\teacher\gradle-home → C:\Users\月笙如歌\.gradle
- D:\teacher\android-sdk → C:\Users\月笙如歌\AppData\Local\Android\Sdk
- D:\teacher\temp → 新建目录
- D:\teacher\expo-home → 新建目录

**决策级别**：User Challenge

**决策者**：AI 提议 + 用户确认

---

## 2026-07-12 — LLM Streaming — XHR onprogress 替代 fetch ReadableStream

**决策**：将 streamChat 从 fetch + response.body.getReader() 改为 XMLHttpRequest + onprogress

**备选**：
1. 保持 fetch + ReadableStream（原实现）
2. 使用 react-native-fetch-api polyfill
3. XHR onprogress（本决策选择）

**理由**：
- QA 阶段发现 React Native 的 fetch polyfill 不支持 response.body streaming（getReader() 返回 null）
- 这是 RN 已知限制，fetch polyfill 不实现 ReadableStream
- XHR 的 onprogress 事件原生支持累积响应文本访问，可解析 SSE 格式
- XHR 是 RN 内置 API，无需额外依赖
- react-native-fetch-api 需要额外安装和配置，增加复杂度

**决策级别**：Mechanical

**决策者**：工程师（QA 过程中发现并修复）

**关联文件**：[llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)

---

## 2026-07-12 — API 配置 — 临时 dev fallback 硬编码

**决策**：在 llm-client.ts 中添加 DEV_FALLBACK_CONFIG 硬编码 DeepSeek API 配置

**备选**：
1. 实现 API 配置 UI（spec Out of Scope）
2. 通过 adb 预填 SecureStore（expo-secure-store 加密，不可行）
3. dev fallback 硬编码（本决策选择）

**理由**：
- Phase 1.1 spec 明确 API 配置 UI 为 Out of Scope
- QA 验证 DoD 2（流式回复）需要可用的 API 配置
- expo-secure-store 使用 Android Keystore 加密，无法通过 adb 预填
- dev fallback 是最小改动，仅用于 QA 验证
- 记为技术债务 D-008，Phase 1.2 实现 API 配置 UI 后移除

**决策级别**：Taste

**决策者**：工程师（QA 阻塞时临时决策）

**关联文件**：[llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)

---

## 2026-07-12 — Skill 系统 — .md → .ts 模块化迁移

**决策**：将 10 个 skill 文件从 .md 格式迁移为 .ts 模块，通过 SKILL_REGISTRY 注册表统一管理

**备选**：
1. 运行时读取 .md 文件（需 fs 模块，RN 不支持 Node fs）
2. 预编译为 JSON 资源（需构建步骤，复杂度高）
3. .ts 模块直接导入（本决策选择）

**理由**：
- React Native 不支持 Node.js fs 模块读取项目内文件
- .ts 模块在编译时内联，无需运行时 IO，性能最优
- SKILL_REGISTRY 提供类型安全的访问接口，IDE 自动补全
- meta + content 分离，便于后续按条件加载

**决策级别**：Mechanical

**决策者**：架构师

**关联文件**：[src/assets/skills/index.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/index.ts)

---

## 2026-07-12 — 态度持久化 — persistAttitudeTx 事务

**决策**：新增 persistAttitudeTx 函数，用 db.withTransactionAsync 包裹 teaching_state + student_model 两表 UPDATE

**备选**：
1. 分散调用 updateAttitude + updateAttitudePreference（原实现，审查发现 P1-1）
2. 在 chat-service 层内联 SQL + 事务（破坏 DAO 分层）
3. persistAttitudeTx 事务函数在 DAO 层（本决策选择）

**理由**：
- 分散调用无事务保护，部分失败导致两表 attitude 字段不一致
- chat-service 层内联 SQL 破坏 store → service → DAO 分层
- persistAttitudeTx 在 DAO 层封装跨表事务，保持分层 + 原子性
- INSERT IF NOT EXISTS + UPDATE 模式处理 student_model 行不存在场景

**决策级别**：Taste

**决策者**：工程师（审查 P1-1 后修复）

**关联文件**：[teaching-state-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/teaching-state-dao.ts)

---

## 2026-07-12 — Token 测量 — 字符估算降级为 P2 债务

**决策**：DoD #4 的 token 实测使用字符估算（中 1.5 char/token，英 4 char/token）而非 tiktoken，降级为 P2 债务

**备选**：
1. 安装 js-tiktoken/tiktoken 精确测量（增加 bundle 体积）
2. 字符估算 + 偏差说明（本决策选择）
3. 在线 API 测量（依赖外部服务，不稳定）

**理由**：
- tiktoken 为 Python 库，JS 对应包 @dqbd/tiktoken 需额外安装且增加 bundle
- P0 验收目标为"确认 context window 不超限"，字符估算 ±15% 偏差已充分
- DeepSeek context window 128K，~4056 tokens 占比 <3.2%，远低于阈值
- 后续如需 token 预算截断（P2_PRACTICE_LOOP），再引入精确测量

**决策级别**：Taste

**决策者**：工程师（审查 P1-3 后降级）

**关联文件**：[scripts/measure-tokens.js](file:///d:/teacher/yuesheng-android/scripts/measure-tokens.js)

---

## 2026-07-12 — 诊断输出协议 — [YS_DIAGNOSIS] 标记包裹 JSON

**决策**：LLM 在自然语言回复末尾附加 `[YS_DIAGNOSIS]...[/YS_DIAGNOSIS]` 标记包裹的 JSON 块，解析器从完整文本中提取

**备选**：
1. Function Calling / Tool Use（DeepSeek API 支持但增加复杂度）
2. 独立的诊断 API 调用（二次请求，延迟+成本翻倍）
3. 标记包裹 JSON 块（本决策选择）

**理由**：
- 单次请求即可获取自然语言回复 + 结构化诊断，无额外延迟/成本
- 标记协议简单，LLM 容易遵守，解析器实现轻量（纯函数 indexOf + JSON.parse）
- 不依赖 Function Calling 特性，与任何 OpenAI-compatible API 兼容
- 流式拦截只需基于 fullContent 累加判断，跨 chunk 保护已实现

**决策级别**：Taste

**决策者**：产品官（spec 阶段）+ 架构师（plan 阶段确认）

**关联文件**：[diagnosis-parser.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-parser.ts), [teaching-strategy.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/teaching-strategy.ts)

---

## 2026-07-12 — 跨轮次注入 — 独立 system message 而非修改 buildSystemPrompt

**决策**：在 sendMessage 构建 LLM messages 时，若有活跃症候则追加独立 system message，不修改 buildSystemPrompt 签名

**备选**：
1. 修改 buildSystemPrompt 接受 activeProblems 参数（侵入性强）
2. 在 buildSystemPrompt 内部调用 listActiveProblems（破坏纯函数性）
3. 独立 system message 注入（本决策选择）

**理由**：
- buildSystemPrompt 保持纯函数（phase + attitude → string），不依赖 DB
- 独立 system message 语义清晰：skill 静态上下文 + 诊断动态上下文分离
- sendMessage 作为集成层协调 DB 查询 + prompt 构建，职责合理
- formatActiveProblems 格式化含内部编号，只在 system prompt 中（V-03 合规）

**决策级别**：Taste

**决策者**：架构师

**关联文件**：[chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)

---

# Changelog

本文件记录月笙写作教练 Android 应用的版本变更。
遵循 [Keep a Changelog](https://keepachangelog.com/) 格式。

## [Unreleased]

### Added — Phase 1.2 Skill 系统 + 态度机 + API 配置 UI
- **Skill 系统**：10 个 skill 文件从 .md 迁移到 .ts 模块，SKILL_REGISTRY 注册表统一管理
- **SkillDispatcher**：按"5 core + 1 attitude"策略拼接 system prompt（~4056 tokens），替换硬编码 SYSTEM_PROMPT
- **态度机**：3 档切换（豆包🟢/月笙如歌🟡/sensei🔴），AttitudeIndicator 组件（色点 + label + 底部浮层）
- **态度持久化**：persistAttitudeTx 事务同时写 teaching_state.attitude_level + student_model.attitude_preference，App 重启后状态恢复
- **API 配置 UI**：应用页加 3 个 TextInput（apiKey/baseUrl/model）+ 保存按钮，存 expo-secure-store
- **安全修复**：移除 DEV_FALLBACK_CONFIG 硬编码 API key（D-008 偿还），getLlmConfig 不再 fallback
- **LlmConfig 扩展**：加 model 字段，streamChat 使用用户配置的 model 名
- **`__DEV__` 插桩**：chat-service 中 console.log('[SystemPrompt]', ...) 供 logcat 验证
- 未配置 API 时显示引导提示"尚未配置 API"
- 多 Agent 工作流产物：spec + plan + review + qa-report（14/14 DoD PASS，健康分 95/100）

### Added — Phase 1.1 聊天核心（Task 1.3）
- 对话页支持发消息和收 AI 流式回复（chat-store + chat-service + index.tsx）
- 消息持久化到 SQLite（messages 表 + sessions.preview 更新事务）
- 会话自动初始化（首次发消息时创建默认会话）
- 错误处理：API 未配置/网络异常时显示错误条，不崩溃
- 键盘适配：Android KeyboardAvoidingView behavior='height'
- 消息列表自动滚动到最新消息

### Added — Phase 0 基础设施
- Expo 52 + TypeScript + expo-router 项目骨架
- 三 Tab 导航（对话/书架/应用）
- 数据层：9 张表 schema + 5 个 DAO + WAL 模式 + 外键约束
- LLM 封装：streamChat（XHR onprogress SSE streaming）+ SecureStore 配置管理
- 类型系统：完整的 db.ts 类型定义
- 应用页 DB 自动测试（WAL/外键/CRUD/诊断事务）

### Added — 多 Agent 工作流
- 7 个 agent 定义文件（dev-docs/agents/01-07）
- 工作流规范（dev-docs/workflows/agent-collaboration.md）
- Phase 1.1 产物：spec + plan + review + qa-report
- 决策审计日志（dev-docs/artifacts/decisions/decision-log.md）
- 技术债务清单（dev-docs/artifacts/debt.md，D-001~D-008）

### Fixed — QA 过程中修复
- [B1] React Native fetch 不支持 response.body streaming → 改用 XHR onprogress
- [I1] useEffect 空依赖无 cleanup（React 18 严格模式重复调用）→ 添加 initializedRef guard
- [I4] Android 键盘遮挡 → KeyboardAvoidingView behavior='height'
- [I5] FlatList 泛型缺失 → useRef<FlatList<Message>>(null)

### Known Issues (Technical Debt)
- D-008 (High): llm-client.ts 临时硬编码 DeepSeek API key（dev fallback），需 Phase 1.2 移除
- D-003~D-007 (Low): 审查发现的 5 个 INFORMATIONAL 问题，不阻塞发布

## Versioning

- 遵循语义化版本（SemVer）
- Phase 0: 0.0.x
- Phase 1: 0.1.x
- Phase 2: 0.2.x
- 正式发布: 1.0.0

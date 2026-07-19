# Changelog

本文件记录月笙写作教练 Android 应用的版本变更。
遵循 [Keep a Changelog](https://keepachangelog.com/) 格式。

## [Unreleased]

### Fixed — Wave 7 T-73 Phase 2 实机功能回归修复
- **路径2 诊断链路死代码**：DiagnosisFloatingPanel 的 `selectedDiagnosis` 原本无 setter 导致面板永不显示；chapter-editor.tsx 添加 setter + `diagnosisItems`/`diagnosisIndex` 状态 + `mapSyndromeToItem` 映射 + `handleDiagnosisTagPress` 处理器；三个 countTag 从 `View` 改为 `TouchableOpacity` 绑定 onPress
- **路径2 多诊断切换**：DiagnosisFloatingPanel header 区域新增 ‹/› 切换控件 + `1/N` 索引显示，支持多条诊断切换
- **路径3 选择器分页**：ChapterSection 从无虚拟化改为搜索 + 分页（初始 50 章 + "加载更多"按钮），新增 `searchQuery` 状态 + `useMemo` 过滤
- **路径3 搜索防抖**：ReferencePicker 新增 300ms 防抖（`debouncedQuery` + `debounceTimerRef`），避免 487 章搜索每次按键扫描
- **路径4 双对话入口视觉差异**：ChatHeader 新增入口徽章（全局"自由对话" / 诊断模式"诊断模式"），ChatInput 占位符差异化（"和月笙聊聊..." / "描述你遇到的写作问题..."）
- **路径5 成长页空态**：growth-service 的 `getAbilityScores`/`getWritingCurve` 在无数据时返回空数组（原返回虚假基线数据）
- **路径5 循环导航**：growth.tsx 底部按钮从 `/(tabs)/apps` 改跳 `/(tabs)/bookshelf`，解除循环导航

### Fixed — Wave 7 T-73 P0 阻塞：DB 连接弹性恢复
- **根因**：Metro Fast Refresh / JS Reload 后，JS 侧 `_db` 单例与 native 侧 `cachedDatabases` 状态不一致，导致 `expo-sqlite NativeDatabase.prepareAsync` 报 NullPointerException（开发模式特有，生产构建不受影响）
- **修复**：`src/db/index.ts` 的 `getDb()` 新增连接健康检查（`SELECT 1`）+ 自动重建机制（closeAsync 旧连接 → 清空单例 → 重新 openDatabaseAsync + 重跑迁移）；用 `_dbInitPromise` 防并发初始化；close 失败 try/catch 忽略
- **验证**：冷启动 DB 正常 ✅ / Dev Menu Reload 后 DB 自动恢复 ✅ / Fast Refresh 后 DB 正常 ✅

### Changed — Wave 7 T-74/T-75 架构实施真源文档 v1.3/v1.4
- **v1.3 (T-74 P2-7 债务清偿)**：§1.1 light 任务完成定义细化，新增 4 种升级触发情形（文件 rename/删除、mock 修改、类型签名变更、共享配置改动）+ 不升级场景 + 禁止跳过 tsc
- **v1.4 (T-75 P2-5 债务清偿)**：新增 §8 技术栈变更门禁章节（触发条件 + 4 项必须产出物 + 升级流程 + 禁止场景 + 历史教训），P2-5 债务划除
- P2-5、P2-7 债务从 §6 已知债务清单划除

### Added — Wave 7 工程卫生
- **.gitignore 补全**：新增排除 `build.bat`（本地构建脚本）+ QA 测试中间产物（png/xml/txt），防止内部测试素材误入库
- **T-73 回归报告**：`dev-docs/artifacts/qa-reports/wave7-t73-回归报告.md`，6/6 路径 APPROVED
- **Wave 7 测试辅助脚本**：`scripts/wave7/` ADB 测试脚本入库

### Fixed — P2 集成迭代技术债清偿
- **D-P1-001**: evaluation-service Math.random() 模拟数据 → teaching_history 真实 DB 查询（训练次数=诊断记录数，达标率=confirmed/disputed 比，症候明细 passCount 来自症候级确认统计）
- **D-P1-002**: classifyTrend / getAverageSeverity 参数类型 any[] → DiagnosisRow[]
- **D-P1-003**: modal-store 新增 dismissedPhaseUpgrades: TeachingPhase[] 防重机制 + dismissPhaseUpgrade()/isPhaseUpgradeDismissed() 操作
- **D-P1-005**: 新建 evaluation-helpers.ts 共享工具函数（getTrendIcon/getTrendColor/getTrendLabel），消除 EvaluationReportPanel/PhaseSummaryCard/StudentProfilePanel 三处重复定义
- **D-P1-004**: P1 消息卡片（PhaseUpgradeCard/PartialAgreementCard/PhaseSummaryCard/DiagnosisFailedCard）已在 MessageBubble 中完整集成（前期提交已完成）
- **D-P1-006**: PartialAgreementCard setTimeout 问题已随 Modal→Card 重构消除（前期提交已完成）

### Changed — 症候 ID P003→P021 全链路辐射同步 + 架构升级
- **统一 ID 常量**：新建 `src/config/skill-ids.ts`，SYNDROME_IDS(19)/TECHNIQUE_IDS(31)/ATTITUDE_ACTION_IDS(15) 单一来源，消除 5+ 文件各自硬编码 ID 范围
- **症候-动作映射补全**：syndrome-action-map.json v1.2→v1.3，新增 P008(语言堆砌)/P014(结尾乏力)/P015(高潮疲软)/P016(情节巧合)/P017(伏笔失效)/P018(人设崩塌)/P019(情感失真)/P020(过渡生硬) 共 8 条映射
- **CHUNK_SYSTEM_PROMPT 扩展**：progressive-diagnosis.ts 症候列表 P013→P021，新增新症候例外情况指引（P014-P020），merge prompt ID 范围同步
- **诊断校验器重构**：diagnosis-validator.ts 本地 RE 定义 → skill-ids 导入，消除重复定义
- **GAP 分析扩展**：gap-analyzer.ts GAP_TO_SYNDROMES 新增 4 条关联（P015→G003, P016→G001, P017→G004, P018→G002）
- **CI 覆盖检查**：新建 `scripts/check-syndrome-coverage.ts`，构建时检查每个症候 ID 在 syndrome-action-map 中均有映射，缺失时 exit 1
- **验证脚本升级**：verify-skill-load.ts 新增 V3 架构验证（症候/技法/L1/L2 计数）+ V2 三级加载烟雾测试
- **测试覆盖**：diagnosis-service.test.ts 新增 P014+P018 扩展症候测试用例
- **审查修复**：review→codex→ship 流程补掉 2 个发现（未使用 import + 覆盖检查反向防护）

### Added — Phase 1.4 教学状态机
- **迁移规则校验**：新增 `validatePhaseTransition` 纯函数（src/services/phase-validator.ts），P0→P1→P2 单向递进，拒绝跳级（P0→P2）和回退（P2→P0/P1→P0 等），同阶段合法；无副作用、不依赖 DB、不 throw，9 种迁移组合全部正确
- **commitDiagnosis 接入校验**：diagnosis-dao.ts 在事务第 3 步调用 validatePhaseTransition，合法时 phase=suggested_phase，不合法时保持 currentPhase 并 `__DEV__` console.warn 记录拒绝原因；第 4 步 teaching_state UPDATE 加条件 `phase !== currentPhase` 仅合法迁移才写入
- **事务完整性**：不合法迁移只跳过 teaching_state UPDATE，诊断数据（diagnosis_results / active_problem / sessions.diagnosis_summary / teaching_progress）完整写入；summary.current_phase 与 teaching_state.current_phase 使用同一 phase 变量保证一致
- **教学阶段行为指引**：teaching-strategy.ts 新增 3.9 节，按 P0_ENGAGE / P1_WORLD / P2_PRACTICE_LOOP 三阶段分别说明教学重点/禁止行为/典型话术/迁移信号/迁移动作 + 系统强制迁移规则；3.8 节 suggested_phase 说明更新（迁移信号 + 日常不填 + 系统校验三层语义）
- **阶段进度 UI**：对话页 header 加阶段标签（P0→"建立投入" / P1→"暴露问题" / P2→"训练循环"），左标签 + flex spacer + 右态度指示器布局；不暴露枚举值（仅用于条件判断）与内部编号（V-03 合规）
- **状态刷新**：chat-store onComplete 回调增加 serviceLoadAttitudeState 读取最新 phase 并 set；commitDiagnosis → onComplete → serviceLoadAttitudeState sequential await，无竞态
- 多 Agent 工作流产物：spec + plan + review + qa-report（12/12 DoD PASS，健康分 91/100）

### Added — Phase 1.3 诊断解析器
- **诊断输出协议**：teaching-strategy.ts 新增 3.8 节，定义 `[YS_DIAGNOSIS]...[/YS_DIAGNOSIS]` 标记包裹的 JSON 块格式，位于 LLM 回复末尾
- **诊断解析器**（diagnosis-parser.ts）：纯函数 parseDiagnosis + validateDiagnosis + getPendingMarkerPrefix，4 种异常输入静默降级（无标记/缺结束标记/JSON 失败/校验失败），不 throw 不阻断
- **流式拦截**：chat-service 在 streamChat 回调中基于 fullContent 累加判断 + inDiagnosisBlock 状态 + displayLength 跟踪 + getPendingMarkerPrefix 跨 chunk 保护，阻止诊断块进入 onStream
- **显示内容清理**：addMessage 写入清理后的 displayContent（诊断块之前的全部文本），messages 表 + UI 均不含 [YS_DIAGNOSIS] 标记
- **诊断持久化**：onComplete 时 parseDiagnosis → addMessage → commitDiagnosis（复用已有 4 步事务：diagnosis_results → active_problem UPSERT → sessions.diagnosis_summary → teaching_state.current_phase）
- **跨轮次诊断锁定**：新增 listActiveProblems 查询 + formatActiveProblems 格式化，在 sendMessage 构建 LLM messages 时注入"已锁定诊断"独立 system message（内部编号只在 system prompt 中，用户不可见）
- **V-03 合规**：内部编号（P001 等）只在 system prompt + 诊断 JSON + 内部表，不进 messages 表
- 多 Agent 工作流产物：spec + plan + review + qa-report（16/16 DoD PASS，健康分 92/100）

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

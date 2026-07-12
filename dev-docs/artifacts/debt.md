# 技术债务清单

> 本文件记录所有技术债务，由复盘官维护。
> 格式遵循 agent-collaboration.md 7.2 节。

## 活跃债务

### D-001 — Metro bundler 缓存路径仍依赖中文 HOME
- 新增日期：2026-07-12
- 来源：build troubleshooting
- 严重度：Medium
- 描述：Metro bundler 的 .expo 缓存默认在用户目录下，需要设置 HOME/USERPROFILE 环境变量为英文路径才能避免
- 影响：每次启动 Metro 都需要设置环境变量，否则可能遇到缓存路径问题
- 计划处理：Phase 1 期间评估是否写入脚本自动化
- 关联文件：无

### D-002 — BlueStacks 5 设备检测与 Expo CLI 的兼容性
- 新增日期：2026-07-12
- 来源：build troubleshooting
- 严重度：Low
- 描述：Expo CLI 在检测 BlueStacks 时会尝试查询 emulator-5554 的 AVD 信息，可能失败
- 影响：`npx expo run:android` 可能需要手动指定设备
- 计划处理：后续验证 `--device 127.0.0.1:5555` 参数是否稳定
- 关联文件：无

### D-003 — initSession 失败后 sendMessage 静默 return
- 新增日期：2026-07-12
- 来源：review [I2]
- 严重度：Low
- 描述：chat-store 的 initSession 失败后 currentSessionId 为 null，sendMessage 静默 return 无用户反馈
- 影响：用户发消息无反应且无错误提示
- 计划处理：Phase 1.2 时增加错误提示 UI
- 关联文件：src/store/chat-store.ts

### D-004 — listMessages 按 timestamp 秒级排序
- 新增日期：2026-07-12
- 来源：review [I3]
- 严重度：Low
- 描述：同秒内写入的 user + assistant 消息顺序可能错乱
- 影响：P0 消息量小不触发，高并发时可能
- 计划处理：后续改为 ORDER BY timestamp, id
- 关联文件：src/db/dao/basic-dao.ts

### D-005 — onComplete 忽略 fullContent 参数
- 新增日期：2026-07-12
- 来源：review [I6]
- 严重度：Low
- 描述：store 的 onComplete 忽略 service 传入的 fullContent，改为重新 loadMessages
- 影响：多一次 DB 查询，但保证一致性
- 计划处理：可优化为直接 push 到 messages 数组
- 关联文件：src/store/chat-store.ts

### D-006 — onComplete 中 loadMessages 失败的边界
- 新增日期：2026-07-12
- 来源：review [I7]
- 严重度：Low
- 描述：AI 消息已入库但 loadMessages 失败时，UI 未刷新且 error 被设置
- 影响：极小概率，需要 DB 在正常写入后突然失败
- 计划处理：P1 时增加重试机制
- 关联文件：src/store/chat-store.ts

### D-007 — abortSignal 未传递给 streamChat
- 新增日期：2026-07-12
- 来源：review [I8]
- 严重度：Low
- 描述：chat-service 的 sendMessage 未将 abortSignal 传递给 streamChat
- 影响：无法中途取消流式请求（spec 明确 Out of Scope）
- 计划处理：后续 Task 增加 UI 取消按钮时补上
- 关联文件：src/services/chat-service.ts

### D-009 — skill meta 的 loadWhen.phases 含未定义枚举值
- 新增日期：2026-07-12
- 来源：Phase 1.2 review [P2]
- 严重度：Low
- 描述：部分 skill 的 meta.loadWhen.phases 含 P0_INIT / P3_TRAINING / P4_REVIEW 等值，不在 TeachingPhase 类型定义中
- 影响：P0 不触发（loadWhen 不作为运行时条件），P1 阶段如启用运行时条件加载会类型报错
- 计划处理：P1 阶段扩展 TeachingPhase 类型或修正 skill meta 值
- 关联文件：src/assets/skills/*.ts, src/types/db.ts

### D-010 — token 测量使用字符估算而非 tiktoken
- 新增日期：2026-07-12
- 来源：Phase 1.2 review [P1-3 降级]
- 严重度：Low
- 描述：DoD #4 的 token 实测使用字符估算（中 1.5 char/token，英 4 char/token），非 tiktoken 精确测量
- 影响：估算值 ~4056 tokens 可能有 ±15% 偏差，对 P0 "确认 context window 不超限"已充分
- 计划处理：后续如需精确 token 计数（如 token 预算截断），引入 js-tiktoken
- 关联文件：scripts/measure-tokens.js

### D-011 — BlueStacks XHR 网络失败阻止新鲜端到端测试
- 新增日期：2026-07-12
- 来源：Phase 1.3 QA
- 严重度：Medium
- 描述：BlueStacks 5 中 XMLHttpRequest.onerror 触发"网络请求失败"，但主机 curl.exe 和 BlueStacks ping 均可达 api.deepseek.com
- 影响：无法在 BlueStacks 上完成"发消息→LLM回复含诊断块→解析→写入→下轮注入"的新鲜端到端测试
- 计划处理：排查 BlueStacks HTTPS/SSL 配置或 SecureStore 中 URL 格式（是否含 /v1）；考虑切换到 Android Studio Emulator 或 Genymotion
- 关联文件：src/services/llm-client.ts

### D-013 — phaseLabel 文案映射使用三元表达式链，扩展性差
- 新增日期：2026-07-12
- 来源：Phase 1.4 review [MINOR-2]
- 严重度：Low
- 描述：index.tsx:77-78 phaseLabel 用嵌套三元表达式映射三阶段中文文字，else 分支隐式映射到 P2_PRACTICE_LOOP。若未来新增 TeachingPhase 枚举值（如 P3_REVIEW），else 分支会静默返回"训练循环"，导致文案错误
- 影响：Phase 1.4 只有 3 个阶段，当前功能正确；扩展时易遗漏修改
- 计划处理：改为 lookup map `Record<TeachingPhase, string>`，新增阶段时 tsc 报缺字段提醒
- 关联文件：src/app/(tabs)/index.tsx

### D-014 — validatePhaseTransition 无自动化单元测试
- 新增日期：2026-07-12
- 来源：Phase 1.4 review [INFO-1]
- 严重度：Low
- 描述：validatePhaseTransition 纯函数无对应 .test.ts 文件，spec DoD-1 验证方式为"代码检查 + 构造迁移组合断言"，QA 通过代码审查验证 9 种组合全部正确
- 影响：纯函数逻辑简单不易退化，但缺乏回归保障；后续如扩展迁移规则（如复合条件）时回归风险增加
- 计划处理：后续 Phase 引入 jest 测试框架后，为 validatePhaseTransition 补充 .test.ts（覆盖 9 种合法组合 + 非法值边界）
- 关联文件：src/services/phase-validator.ts

## 已偿还债务

### D-008 — DEV_FALLBACK_CONFIG 硬编码 API key ✅ 已偿还
- 新增日期：2026-07-12
- 偿还日期：2026-07-12（Phase 1.2）
- 来源：qa-report [B2]
- 严重度：High
- 描述：llm-client.ts 中临时硬编码了 DeepSeek API key 和 base URL 作为 dev fallback
- 偿还方式：Phase 1.2 实现 API 配置 UI（apps.tsx 3 个 TextInput + saveLlmConfig），删除 DEV_FALLBACK_CONFIG 常量 + DEFAULT_MODEL 常量，getLlmConfig 不再返回 fallback 值
- 验证：grep DEV_FALLBACK_CONFIG in src/ → 0，grep 硬编码 key in src/ → 0
- 关联文件：src/services/llm-client.ts

### D-012 — onError 未调用 loadMessages 导致用户消息不显示 ✅ 已偿还
- 新增日期：2026-07-12
- 偿还日期：2026-07-12（Phase 1.4 前置修复，commit 8e955c6）
- 来源：Phase 1.3 QA（继承 Phase 1.1 已知问题）
- 严重度：Low
- 描述：chat-store 的 onError 只 set error 状态，不调 loadMessages。sendMessage 中 addMessage 已写入用户消息到 DB，但 UI 不刷新
- 偿还方式：onError 回调中增加 `get().loadMessages()` 调用，在 set error 前刷新消息列表
- 验证：tsc 0 错误
- 关联文件：src/store/chat-store.ts

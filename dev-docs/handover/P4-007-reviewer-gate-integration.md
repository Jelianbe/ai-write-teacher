# P4-007 Reviewer Agent 接入主流程（两阶段调用）

> 类型：关键任务（修改 chat-service.ts 核心文件）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 来源：V2-方向2 验证最佳配置 + Editor Agent 工程化完成后的下一步

## 一、任务背景

三层 Agent 架构底层两个 Agent 已工程化完成：
- Reviewer Agent（`src/assets/skills/reviewer.ts` + `reviewer-parser.ts` + `reviewer-validator.ts`）— Precision 85.7% + 0 误报
- Editor Agent（`src/assets/skills/editor-observation.ts` + `editor-parser.ts` + `editor-validator.ts`）— smoke test 全通过

当前问题：两个 Agent 已存在但未接入主流程。`chat-service.ts` 仍是"单次 LLM 调用，LLM 自主决定是否输出 `[YS_DIAGNOSIS]`"的旧架构，未享受 Reviewer 门控带来的过度诊断减少。

用户决策：采用**两阶段调用**方式接入——先调 Reviewer LLM 判 PASS/FAIL，再调 Editor 或 Diagnosis LLM。

## 二、现状审计（只读）

### chat-service.ts `sendMessage` 流程（行 88-349）

1. 写用户消息 → 取历史 + teaching state + 活跃症候
2. `buildSystemPromptV2` 拼接 system prompt（L1+L2+L3 三级加载）
3. 构建 messages（system + profile + refs + files + activeProblems + L3 + history）
4. **单次** `streamChat` 调用，流式拦截 `[YS_DIAGNOSIS]` 块
5. `parseDiagnosis` + `validateDiagnosisOutput` 后置校验
6. `addMessage` + `commitDiagnosisWithHistory` + 插入诊断卡片

### LLM 调用接口（llm-client.ts）

- `chatCompletion(messages)` — 非流式同步调用，返回完整字符串（适合 Reviewer 门控阶段）
- `streamChat(messages, callback, abortSignal)` — 流式调用（适合 Editor/Diagnosis 阶段，用户体验好）

### 关键观察

- 现有流程"LLM 自主决定是否诊断"是过度诊断的根因——LLM 在"找问题"任务下有固有偏差
- Reviewer 门控的价值：先做 PASS/FAIL 二元判决，FAIL 才进 Diagnosis，大幅减少不必要诊断
- Editor 门控的价值：PASS 时改走叙事层观察（不贴标签），避免对合格文本强找问题

## 三、设计方案（两阶段调用）

### 阶段 0：触发判断

仅当满足以下条件时启用 Reviewer 门控：
- `ENABLE_REVIEWER_GATE` flag 为 true（默认 false，__DEV__ 启用）
- `primaryRef.ref_type === 'chapter'`（用户在写章节内容）
- 章节内容长度 > 500 字（太短不审稿）

不满足触发条件 → 走现有单次调用流程（零改动 fallback）。

### 阶段 1：Reviewer 调用（同步）

- 接口：`chatCompletion`（非流式，输出短需先拿 verdict）
- system prompt：`reviewer` skill content
- user prompt：审稿步骤 + 章节内容
- 输出：`[YS_REVIEW]{genre, verdict, matched_signals, reason, needs_editor}[/YS_REVIEW]`
- 解析：`parseReviewerReview` + `validateReviewerOutput`

### 阶段 2：路由

| Reviewer 输出 | 第二层调用 | 说明 |
|---|---|---|
| PASS + needs_editor=true | Editor LLM（流式） | 叙事层观察，不贴标签 |
| PASS + needs_editor=false | 无第二层 | displayContent = "审稿通过"摘要 |
| FAIL | Diagnosis LLM（流式） | 现有诊断流程 + matched_signals 提示 |

#### Editor 调用（PASS 路由）

- 接口：`streamChat`（流式，用户体验好）
- system prompt：`editor-observation` skill content + 现有 L1 writing-anchors（不含 diagnosis skills）
- user prompt：编辑观察 + 章节内容
- 输出：`[YS_EDITOR]` JSON
- 解析：`parseEditorObservation` + `validateEditorOutput`
- 存储：displayContent 存 message content；editor observation 暂不入库（批 1 不做，批 2 再考虑）

#### Diagnosis 调用（FAIL 路由）

- 接口：`streamChat`（流式）
- system prompt：现有 L1/L2 skills + reviewer 命中信号提示（"审稿人已判 FAIL，命中信号：X"）
- user prompt：诊断 + 章节内容 + matched_signals
- 输出：`[YS_DIAGNOSIS]` JSON
- 后置：现有 `parseDiagnosis` + `validateDiagnosisOutput` + `commitDiagnosisWithHistory` + 诊断卡片

### 降级策略

| 失败点 | 降级行为 |
|---|---|
| Reviewer 调用失败/超时 | 走现有单次调用流程（零 Reviewer 门控） |
| Reviewer 解析/校验失败 | 走现有单次调用流程 + DEV warn |
| Editor 调用失败 | displayContent = "审稿通过，但生成编辑观察失败" |
| Diagnosis 调用失败 | 现有错误处理（callbacks.onError） |

### feature flag

```typescript
// shared-constants.ts
export const REVIEWER_GATE = {
  ENABLED: false,  // 默认关闭，__DEV__ 模式手动开启
  MIN_TEXT_LENGTH: 500,  // 章节内容最短长度（字）
  REVIEWER_TEMPERATURE: 0.2,  // Reviewer 阶段温度（低，求稳定）
  REVIEWER_MAX_TOKENS: 800,  // Reviewer 输出上限
} as const;
```

## 四、分批计划

按用户偏好"保守策略"和"按顺序来"，分 3 批接入：

### 批 1（MVP）：Reviewer 门控 + Diagnosis 增强 + 降级 fallback

**目标**：Reviewer 先跑，FAIL 时 Diagnosis prompt 增强（加 matched_signals），PASS 时走现有流程（不接 Editor）。

**文件清单**：
1. `src/config/shared-constants.ts`（修改）— 加 `REVIEWER_GATE` 常量
2. `src/services/reviewer-service.ts`（新建）— `callReviewer(text)` 封装：用 `chatCompletion` + reviewer skill + parseReviewerReview + validateReviewerOutput
3. `src/services/chat-service.ts`（修改）— 在 `sendMessage` 中加 Reviewer 门控阶段：
   - 触发判断（ENABLE_REVIEWER_GATE + primaryRef 是 chapter + 内容 > 500 字）
   - 调 `callReviewer` → 拿 verdict + matched_signals
   - FAIL → 现有流程 + system prompt 加 matched_signals 提示
   - PASS → 现有流程（不接 Editor，批 2 再加）
   - 降级：Reviewer 失败 → 走现有流程
4. `src/services/chat-service.test.ts`（修改）— 补充测试：
   - Reviewer 门控触发/不触发
   - FAIL 路由（matched_signals 注入）
   - PASS 路由（走现有流程）
   - 降级路径（Reviewer 失败 → 现有流程）

**验收标准（批 1）**：
- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增测试）
- [ ] ENABLE_REVIEWER_GATE=false 时，`sendMessage` 行为与改动前完全一致（零回归）
- [ ] ENABLE_REVIEWER_GATE=true + chapter ref + 内容 > 500 字时，先调 Reviewer
- [ ] Reviewer FAIL 时，Diagnosis system prompt 含 matched_signals
- [ ] Reviewer 调用失败时，降级走现有流程，不抛错
- [ ] Reviewer PASS 时，走现有流程（批 1 不接 Editor）

### 批 2：Editor 路由

**目标**：Reviewer PASS + needs_editor=true 时，调 Editor LLM 生成叙事层观察。

**文件清单**：
1. `src/services/editor-service.ts`（新建）— `callEditor(text, streamCallback, abortSignal)` 封装：用 `streamChat` + editor-observation skill + parseEditorObservation + validateEditorOutput
2. `src/services/chat-service.ts`（修改）— PASS + needs_editor=true 路由到 `callEditor`
3. `src/services/chat-service.test.ts`（修改）— 补充 Editor 路由测试

**验收标准（批 2）**：
- [ ] 四闸全绿
- [ ] Reviewer PASS + needs_editor=true 时，调 Editor LLM
- [ ] Editor 输出经 `parseEditorObservation` + `validateEditorOutput` 校验
- [ ] Editor 失败时降级，不阻塞用户
- [ ] 现有 Diagnosis 流程不受影响

### 批 3：端到端验证 + 文档同步

**目标**：真实 LLM 端到端测试 + 治理文档同步。

**任务**：
1. 写 `scripts/smoke-test-three-layer.mjs`（三层联动 smoke test）
2. 跑 5 篇多风格文本验证
3. 更新 `dev-docs/architecture.md` 记录三层架构接入
4. 更新 `dev-docs/research/editor-agent-design.md` 标记工程化完成

## 五、风险与降级

| 风险 | 影响 | 降级 |
|---|---|---|
| Reviewer 调用增加延迟 | 用户等待时间 +2-5s | feature flag 可关闭；仅 chapter ref 触发 |
| Reviewer 误判（PASS 漏诊）| 技术问题未诊断 | Reviewer Precision 85.7% 已验证；批 3 端到端验证 |
| chat-service.ts 改动破坏现有功能 | 核心功能受损 | 严格文件清单；ENABLE_REVIEWER_GATE=false 零回归保证 |
| Editor 输出格式不稳定 | 解析失败 | parser 已有 markdown 容错；降级返回原文 |
| 双倍 LLM 调用成本 | API 费用增加 | needs_editor flag 控制；短文本不触发 |

## 六、执行对话指令

执行对话（批 1）应严格遵循以下指令：

1. **严格限制在批 1 文件清单范围内**，不修改其他文件
2. **ENABLE_REVIEWER_GATE 默认 false**，确保零回归
3. **降级路径必须覆盖**：Reviewer 失败/超时/解析失败 → 走现有流程
4. **matched_signals 注入方式**：在现有 system prompt 末尾追加一段"审稿人命中信号"提示，不破坏现有 prompt 结构
5. **不接 Editor**（批 2 任务），PASS 时走现有流程
6. **生成完成报告**：包含本交接文档的验收标准逐项验证结果

## 七、主对话验收指令

主对话验收（批 1 完成后）应：

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：对照本交接文档的文件清单，确认未超范围
3. **零回归验证**：ENABLE_REVIEWER_GATE=false 时，对照 git diff 确认 sendMessage 行为不变
4. **门控验证**：ENABLE_REVIEWER_GATE=true 时，确认 Reviewer 先调，FAIL 时 matched_signals 注入
5. **降级验证**：Reviewer 失败时，确认走现有流程不抛错
6. **生成验收报告**：逐项确认验收标准

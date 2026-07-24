# P4-007 批 2：Editor 路由接入主流程

> 类型：关键任务（修改 chat-service.ts 核心文件）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 前置：批 1 已完成并验收通过（Reviewer 门控 + FAIL 路由 + 降级 fallback）

## 一、任务背景

批 1 已实现 Reviewer 门控的 FAIL 路由（Reviewer 判 FAIL → Diagnosis 增强 matched_signals）。批 2 实现 PASS 路由的 Editor 调用。

按 reviewer skill 设计：
- PASS 时 needs_editor 总是 true（路由到 Editor 做叙事层观察）
- FAIL 时 needs_editor 默认 false（路由到 Diagnosis）

批 1 实现 PASS 时走现有流程（streamChat + 现有 skills）。批 2 改为 PASS 时调 Editor LLM（streamChat + editor skill，输出 `[YS_EDITOR]`）。

## 二、批 1 现状（已验收）

chat-service.ts `sendMessage` 中 Reviewer 门控逻辑（行 178-214）：
- 触发条件：`REVIEWER_GATE.ENABLED && primaryRef.ref_type==='chapter' && content.length >= 500`
- FAIL → `reviewerMatchedSignals = review.matched_signals` → 追加 system message 提示
- PASS → 仅 DEV log，走现有流程
- 降级 → 走现有流程

批 2 改动点：PASS 时不再走现有流程，改为调 Editor LLM。

## 三、设计方案

### Editor 调用（PASS 路由）

- 接口：`streamChat`（流式，用户体验好）
- system prompt：`editor-observation` skill content（独立，不含 diagnosis skills）
  - 从 `@/assets/skills/editor-observation` import content
  - 不调用 buildSystemPromptV2（避免加载 diagnosis skills，防止 LLM 混淆观察与诊断）
- user prompt：编辑观察请求 + 章节内容
  - 模板：`请对以下小说文本做编辑观察，输出 [YS_EDITOR] JSON。\n\n## 待观察文本\n\n${text}`
- 输出：`[YS_EDITOR]` JSON
- 解析：`parseEditorObservation` + `validateEditorOutput`
- 存储：displayContent 存 message content；observation 暂不入库（批 2 不做 DB schema 变更）

### 路由逻辑（批 2 更新）

| Reviewer 输出 | 第二层调用 | 说明 |
|---|---|---|
| PASS + needs_editor=true | Editor LLM（streamChat + editor skill） | 叙事层观察 |
| PASS + needs_editor=false | 走现有流程（streamChat + 现有 skills） | 保留聊天能力（边界情况，Reviewer skill 设计下罕见） |
| FAIL | Diagnosis LLM（批 1 已实现） | matched_signals 增强 |
| 降级（Reviewer 失败） | 走现有流程 | 零回归保证 |

### displayContent 处理

Editor LLM 输出含 `[YS_EDITOR]` JSON 块。`parseEditorObservation` 会分离 displayContent 和 observation：
- displayContent = `[YS_EDITOR]` 之前的文本（Editor 的自然语言部分，如 overall_impression 的呈现）
- observation = 解析后的 EditorResult（暂不入库，只 DEV log）

流式拦截：与现有 `[YS_DIAGNOSIS]` 拦截模式一致，用 `getEditorPendingMarkerPrefix` 拦截 `[YS_EDITOR]` 块，不转发给用户。

### 降级策略

| 失败点 | 降级行为 |
|---|---|
| Editor 调用失败 | displayContent = "审稿通过，但生成编辑观察失败，请稍后重试"；不抛错 |
| Editor 解析失败 | displayContent = Editor 原始输出（去标记）；DEV warn |
| Editor 校验失败 | displayContent = Editor 原始输出（去标记）；DEV warn |

### feature flag

复用批 1 的 `REVIEWER_GATE.ENABLED`。批 2 不新增 flag——ENABLED=false 时整个门控（含 Editor）不触发，零回归。

## 四、批 2 文件清单（严格限制）

1. `src/services/editor-service.ts`（新建）— `callEditorStream` 封装
2. `src/services/chat-service.ts`（修改）— PASS 路由到 callEditorStream
3. `src/services/chat-service.test.ts`（修改）— 补充 Editor 路由测试

**不修改**：reviewer-service / reviewer-parser / reviewer-validator / editor-parser / editor-validator / editor-observation skill / shared-constants / 其他文件。

## 五、执行对话指令

### 步骤 1：只读审计（必做）
读以下文件理解现状：
- `src/services/chat-service.ts`（重点读行 178-214 的 Reviewer 门控 + 行 241-271 的 streamChat 流式拦截）
- `src/services/chat-service.test.ts`（理解现有 Reviewer 门控测试的 mock 模式）
- `src/services/editor-parser.ts`（理解 parseEditorObservation + getEditorPendingMarkerPrefix 接口）
- `src/services/editor-validator.ts`（理解 validateEditorOutput 接口）
- `src/assets/skills/editor-observation.ts`（理解 content 导出）
- `src/services/reviewer-service.ts`（参考 callReviewer 的封装模式）

### 步骤 2：新建 src/services/editor-service.ts

设计要点：
- 导出 `callEditorStream(text, onStream, abortSignal): Promise<EditorStreamResult>`
- 用 `streamChat`（流式）调用 LLM
- system prompt = editor-observation skill 的 content（从 `@/assets/skills/editor-observation` import content）
- user prompt = `请对以下小说文本做编辑观察，输出 [YS_EDITOR] JSON。\n\n## 待观察文本\n\n${text}`
- 流式回调：用 `getEditorPendingMarkerPrefix` 拦截 `[YS_EDITOR]` 块，不转发给 onStream（与 chat-service 中 `[YS_DIAGNOSIS]` 拦截模式一致）
- 流式结束后：`parseEditorObservation` + `validateEditorOutput`
- 返回 `EditorStreamResult`：`{ displayContent: string; observation: EditorResult | null }`
- 任何失败（API 错误/解析失败/校验失败）都不 throw：
  - API 错误 → 返回 `{ displayContent: '审稿通过，但生成编辑观察失败，请稍后重试', observation: null }`
  - 解析/校验失败 → 返回 `{ displayContent: 去标记后的原文, observation: null }` + DEV warn
- 导入：`streamChat, type ChatMessage` from './llm-client'；`parseEditorObservation, getEditorPendingMarkerPrefix, EDITOR_START` from './editor-parser'；`validateEditorOutput` from './editor-validator'；`content as editorContent` from '@/assets/skills/editor-observation'；`type EditorResult` from './editor-validator'

### 步骤 3：修改 src/services/chat-service.ts

在 Reviewer 门控的 PASS 分支中调用 callEditorStream。关键约束：
- **PASS + needs_editor=true** → 调 `callEditorStream`，用其返回的 displayContent 作为最终回复（不走现有 streamChat）
- **PASS + needs_editor=false** → 走现有流程（保留聊天能力）
- **FAIL** → 批 1 已实现，不改
- **降级** → 走现有流程，不改

实现细节：
1. 在 Reviewer 门控块中，PASS 分支记录 `reviewerPassed = true` 和 `reviewerNeedsEditor = review.needs_editor`
2. 在 step 5（现有 streamChat）之前，插入 PASS + needs_editor=true 分支：
   ```
   if (reviewerPassed && reviewerNeedsEditor) {
     const editorResult = await callEditorStream(chapter.content, callbacks.onStream, options.abortSignal);
     // 用 editorResult.displayContent 作为最终回复
     // 走 addMessage + callbacks.onComplete 流程
     // 不走现有 streamChat + parseDiagnosis
     return; // 提前结束 sendMessage
   }
   ```
3. **流式转发**：callEditorStream 内部已处理流式拦截，callbacks.onStream 会收到 Editor 的自然语言部分
4. **observation 处理**：批 2 暂不入库，仅 DEV log

**关键约束**：
- 不破坏 FAIL 路由（批 1 已实现）
- 不破坏降级路径（Reviewer 失败走现有流程）
- 不破坏 ENABLED=false 的零回归保证
- PASS + needs_editor=true 时，不调现有 streamChat（避免双倍调用）

### 步骤 4：修改 src/services/chat-service.test.ts

补充测试（参考现有 Reviewer 门控测试的 mock 模式）：
- Reviewer PASS + needs_editor=true → 调 callEditorStream，不调现有 streamChat
- Reviewer PASS + needs_editor=false → 走现有流程（不调 callEditorStream）
- Reviewer FAIL → 走批 1 路由（不调 callEditorStream）
- Editor 调用失败 → 降级显示错误消息，不抛错
- Editor 解析失败 → displayContent = 去标记原文

注意：
- 需 mock `./editor-service` 的 `callEditorStream`
- 需 mock `./llm-client` 的 `streamChat`（现有 mock 已有）
- 现有 21 个测试不能破坏

### 步骤 5：四闸验证
依次运行（用 npx.cmd）：
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/services/editor-service.ts src/services/chat-service.ts src/services/chat-service.test.ts` — 0 problems
3. `npx.cmd jest src/services/chat-service.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 6：生成完成报告
逐项对照验收标准验证。

## 六、验收标准（批 2）

- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增测试）
- [ ] ENABLE_REVIEWER_GATE=false 时零回归（ sendMessage 行为与批 2 改动前一致）
- [ ] Reviewer PASS + needs_editor=true 时，调 callEditorStream
- [ ] Reviewer PASS + needs_editor=true 时，不调现有 streamChat（避免双倍调用）
- [ ] Reviewer PASS + needs_editor=false 时，走现有流程
- [ ] Reviewer FAIL 时，走批 1 路由（不调 callEditorStream）
- [ ] Editor 调用失败时降级，不抛错
- [ ] Editor 输出经 parseEditorObservation + validateEditorOutput 校验
- [ ] 现有 21 个测试不破坏

## 七、关键约束（铁律）

1. **严格限制在批 2 文件清单范围内**，不修改其他文件
2. **不破坏批 1 的 FAIL 路由和降级路径**
3. **ENABLE_REVIEWER_GATE=false 时零回归**
4. **PASS + needs_editor=true 时不调现有 streamChat**（避免双倍 LLM 调用）
5. **Editor 用独立 system prompt**（editor-observation skill content），不调 buildSystemPromptV2
6. **observation 暂不入库**（批 2 不做 DB schema 变更）
7. **不创建文档文件**（*.md），只改代码
8. **代码注释用中文**
9. **用 npx.cmd 而非 npx**（PowerShell 兼容）

## 八、主对话验收指令

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：对照批 2 文件清单，确认未超范围
3. **零回归验证**：ENABLE_REVIEWER_GATE=false 时 sendMessage 行为不变
4. **PASS+needs_editor=true 验证**：确认调 callEditorStream，不调现有 streamChat
5. **PASS+needs_editor=false 验证**：确认走现有流程
6. **FAIL 路由验证**：确认走批 1 路由，不调 callEditorStream
7. **降级验证**：Editor 失败时不抛错
8. **生成验收报告**：逐项确认验收标准

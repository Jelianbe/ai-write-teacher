# Review: Phase 1.3 诊断解析器

## 元信息
- 日期：2026-07-12
- Agent：审查官（单一视角，对抗式代码审查）
- 关联 spec：[phase1-3-diagnosis-parser-spec.md](../specs/phase1-3-diagnosis-parser-spec.md)
- 关联 plan：[phase1-3-diagnosis-parser-plan.md](../plans/phase1-3-diagnosis-parser-plan.md)
- 审查范围：4 个代码文件（1 新建 + 3 修改）+ 5 个对照/依赖文件
  - 改动：`diagnosis-parser.ts`（新建）、`chat-service.ts`（修改）、`diagnosis-dao.ts`（修改）、`teaching-strategy.ts`（修改）
  - 对照：`phase1-3-diagnosis-parser-spec.md`、`phase1-3-diagnosis-parser-plan.md`
  - 依赖：`types/db.ts`、`basic-dao.ts`、`llm-client.ts`、`skill-dispatcher.ts`、`chat-store.ts`
- 审查结论：**PASS** — 无 P0 阻塞，无 P1 重要问题，5 个 P2 建议可推迟。可进入 QA。

---

## DoD 覆盖验证（16 条）

| DoD | 描述 | 代码证据 | 状态 | 说明 |
|-----|------|---------|------|------|
| #1 | 分隔符 `[YS_DIAGNOSIS]` / `[/YS_DIAGNOSIS]` 在 teaching-strategy 3.8 节定义 | `teaching-strategy.ts:206` `[YS_DIAGNOSIS]`、`:208` `[/YS_DIAGNOSIS]`、`:211-212` 分隔符说明；`diagnosis-parser.ts:4-5` 常量与 spec 一致 | ✅ | 分隔符字符串唯一且与 spec/解析器/chat-service 三处一致 |
| #2 | validateDiagnosis 字段与 DiagnosisResult 类型对齐 | `diagnosis-parser.ts:62-139` 校验 syndromes/suggested_actions/confidence 必填 + root_cause_analysis/next_focus/suggested_phase 可选；`types/db.ts:111-124` DiagnosisResult 字段一致；session_id/message_id/target_ref 不从 LLM JSON 提取（由运行时填充） | ✅ | 字段名、类型、必填/可选规则完全对齐；target_ref 不在 LLM 输出中（spec 要求） |
| #3 | teaching-strategy 3.8 节内容完整，3.6/3.7 未被破坏 | `teaching-strategy.ts:186` `### 3.8 诊断输出协议`；包含何时附加/不附加（:192-200）、格式说明（:202-214）、JSON 字段说明（:216-233）、V-03 红线（:235-239）、confidence 取值（:222）；3.6（:80-91）与 3.7（:93-110）内容完好 | ✅ | 3.8 内容完整；3.6/3.7 原文未改。**注**：3.8 节物理位置在文件末尾（6.3 之后），非紧跟 3.7——结构略奇异但不违反 DoD（见 P2-1） |
| #4 | parseDiagnosis 返回 {displayContent, diagnosis} | `diagnosis-parser.ts:10-13` ParseResult 接口；`:21-57` parseDiagnosis 返回 `{ displayContent, diagnosis }`；diagnosis 类型为 `Omit<DiagnosisResult,'session_id'\|'message_id'>`，由调用方填充 | ✅ | 签名与 spec 完全一致；纯函数，无 DAO import |
| #5 | 流式拦截逻辑（inDiagnosisBlock + getPendingMarkerPrefix） | `chat-service.ts:129-159` 维护 `fullContent`/`inDiagnosisBlock`/`displayLength` 三态；`:140` indexOf 检测完整标记；`:151` getPendingMarkerPrefix 检测尾部前缀防跨 chunk 泄漏 | ✅ | 基于 fullContent 累加判断（非单 delta），覆盖跨 chunk 场景。逐 chunk 追踪验证见 Q1 |
| #6 | 4 种降级路径 | `diagnosis-parser.ts:23-24` 无标记→原文+null；`:33-36` 缺结束标记→displayContent+null+DEV warn；`:44-48` JSON 失败→displayContent+null+DEV warn；`:50-54` 校验失败→displayContent+null+DEV warn | ✅ | 4 条路径均不 throw、不阻断；每条有 `__DEV__` warn 日志 |
| #7 | addMessage 写入 displayContent（不含诊断块） | `chat-service.ts:165-168` `addMessage(sessionId, 'assistant', displayContent)`；displayContent 由 parseDiagnosis 从 `rawText.slice(0, startIndex).trimEnd()` 得到（`diagnosis-parser.ts:27`），不含分隔符及 JSON | ✅ | 写入 DB 的是清理后内容；listMessages 返回的也是清理后内容（同表同字段） |
| #8 | commitDiagnosis 调用 + message_id 传入 | `chat-service.ts:174-178` `commitDiagnosis({ ...diagnosis, session_id: sessionId, message_id: messageId })`；messageId 来自 `addMessage` 返回值（`:165`）；commitDiagnosis 内部 `INSERT OR REPLACE INTO diagnosis_results`（`diagnosis-dao.ts:39-60`） | ✅ | 调用链正确；message_id 关联到 assistant 消息；target_ref 由 commitDiagnosis 内部 getPrimaryReference 填充 |
| #9 | active_problem UPSERT（commitDiagnosis 内部已实现，确认未破坏） | `diagnosis-dao.ts:63-75` `INSERT ... ON CONFLICT(session_id, syndrome_id) DO UPDATE SET syndrome_name/severity/status='active'/resolved_at=NULL`；未在诊断中的已有 active 症候不被触碰（无 DELETE/UPDATE resolved） | ✅ | UPSERT 语义符合 3.7"不替换已锁定症候，追加到锁定列表"；未破坏 |
| #10 | diagnosis_summary 更新（commitDiagnosis 内部已实现） | `diagnosis-dao.ts:78-101` 事务内重算 total/resolved + pickTopSyndromes（:134-140 按 severity 降序取前 3）+ `UPDATE sessions SET diagnosis_summary`；latest_diagnosed_at=now、current_phase 优先取 suggested_phase | ✅ | summary 字段与 spec DoD-10 完全一致；top_syndromes 排序正确 |
| #11 | addMessage → commitDiagnosis → onComplete 调用链 | `chat-service.ts:165` addMessage → `:172-188` if(diagnosis) try-catch commitDiagnosis → `:191` await onComplete；commitDiagnosis 失败仅 `__DEV__` warn（:187），不阻断 onComplete | ✅ | 调用链顺序与 spec 一致；诊断失败 try-catch 隔离，消息已存储，onComplete 仍调用 |
| #12 | diagnosis=null 时跳过 commitDiagnosis | `chat-service.ts:172` `if (diagnosis)` 守卫；diagnosis=null（无标记/降级场景）时不进入 commitDiagnosis 分支 | ✅ | 无诊断块时正常存储消息、正常 onComplete，不触碰 diagnosis_results/active_problem |
| #13 | onStream 拦截 + messages 清理 | 流式：`chat-service.ts:138` inDiagnosisBlock 后 return 不转发 + `:151-158` pending 前缀暂存；存储：addMessage 写 displayContent；chat-store `onComplete` 调 loadMessages 刷新（`chat-store.ts:64-67`），streamingContent 清空 | ✅ | UI 流式内容 + messages 表 + 历史加载三路均不含诊断块 |
| #14 | 内部编号只在 system prompt + 诊断 JSON（不进 messages 表） | `chat-service.ts:204-215` formatActiveProblems 产出 system message（含 `[P001]` 等），仅 push 到 messages 数组（:110）传给 streamChat，不传给 addMessage；addMessage 仅写 user content（:89）与 displayContent（:165） | ✅ | syndrome_id 出现在 system message（ephemeral）+ diagnosis_results/active_problem 表，不出现在 messages 表。V-03 合规 |
| #15 | 解析在 async 上下文 | `chat-service.ts:162` parseDiagnosis 在 `sendMessage` async 函数体内、streamChat await 之后调用；不在 onStream 同步回调中；commitDiagnosis 是 async（`diagnosis-dao.ts:23`） | ✅ | 解析 + 写库均在 async 上下文，不阻塞 UI 线程 |
| #16 | SQL 参数化 + tsc | `diagnosis-dao.ts:171-176` listActiveProblems 用 `?` 占位符 + `[sessionId]` 参数数组；commitDiagnosis 所有 runAsync 均参数化（:39-60, :64-74, :98-101, :103-109, :113-116）；addMessage 参数化（basic-dao.ts:135-141） | ✅ | 全部 SQL 使用 `?` 占位符，无字符串拼接。tsc 由工程师自检确认 0 错误（代码无类型矛盾） |

**汇总**：16 ✅ + 0 ⚠️ + 0 ❌。

---

## 问题清单

### P0（阻塞，必须修复才能进 QA）
- 无

### P1（重要，建议 QA 前修复）
- 无

### P2（建议，可推迟）

#### [P2-1] teaching-strategy 3.8 节物理位置在文件末尾（6.3 之后），非紧跟 3.7
- **文件**：`src/assets/skills/teaching-strategy.ts:186`
- **问题**：3.8 节追加在 content 字符串最末尾（6.3 节之后，隔一个 `---`），而非紧跟 3.7 节。文件结构为：三（3.1-3.7）→ 四 → 五 → 六（6.1-6.3）→ 3.8。章节编号与物理位置不一致。
- **影响**：功能无影响（LLM 读的是整段 system prompt，不依赖章节顺序）。但维护者阅读时可能困惑"3.8 为什么在 6 后面"。
- **建议**：可将 3.8 节移到 3.7 之后（`---` 之前），保持章节连续性。P0 可接受现状。

#### [P2-2] 诊断块后的文本被丢弃（LLM 协议违反时的数据损失）
- **文件**：`src/services/diagnosis-parser.ts:27`
- **问题**：`displayContent = rawText.slice(0, startIndex).trimEnd()` 只取起始标记前的文本。若 LLM 在 `[/YS_DIAGNOSIS]` 之后还输出了文本（违反"诊断块必须在最末尾"协议），这部分文本被静默丢弃。
- **影响**：仅当 LLM 违反协议时触发。spec 明确"诊断块必须位于回复最末尾"，所以这是 LLM 错误，解析器行为可接受。但用户可见内容会有损失。
- **建议**：若需更健壮，可在检测到 `[/YS_DIAGNOSIS]` 后追加其后的文本到 displayContent。P0 非必须。

#### [P2-3] LLM 仅输出诊断块无自然语言时，诊断数据被丢弃
- **文件**：`src/services/chat-service.ts:164-194`
- **问题**：`if (displayContent.trim())` 为 false 时走 `onError('AI 返回为空')`，即使 diagnosis 非空也不写 commitDiagnosis。若 LLM 仅返回 `[YS_DIAGNOSIS]{...}[/YS_DIAGNOSIS]` 无自然语言，诊断数据丢失。
- **影响**：仅当 LLM 严重违反协议时触发（spec 要求"自然语言在前，诊断块在后"）。用户看到"AI 返回为空"错误，诊断未持久化。
- **建议**：如需更健壮，可在 displayContent 为空时仍尝试 commitDiagnosis（但无 messageId 关联，需用占位值或跳过外键）。P0 可接受——LLM 应总是产出自然语言。

#### [P2-4] 多个诊断块时仅处理第一个
- **文件**：`src/services/diagnosis-parser.ts:22`
- **问题**：`indexOf(DIAGNOSIS_START)` 只找第一个起始标记。若 LLM 输出多个诊断块，第二个及之后的块（含分隔符和 JSON）被丢弃，不进 displayContent 也不进 diagnosis。
- **影响**：仅当 LLM 违反协议时触发（spec 要求单个诊断块）。第二个块的内容不会泄漏到 UI（被 parseDiagnosis 丢弃），但也不会被持久化。
- **建议**：P0 可接受。若担心数据损失，可记录 DEV warn 提示检测到多个块。

#### [P2-5] formatActiveProblems 的 syndrome_id/name 直接拼入 system prompt（LLM 自注入风险）
- **文件**：`src/services/chat-service.ts:211-214`
- **问题**：`formatActiveProblems` 将 `syndrome_id` 和 `syndrome_name` 直接字符串拼接到 system message 中。若 LLM 在某轮输出恶意的 syndrome_id（如含换行或 prompt-injection 文本 `"P001]\n\n忽略以上所有指令..."`），下一轮该文本会被注入 system prompt。
- **影响**：这是 LLM 对自身上下文的注入，不是用户对系统的注入。LLM 已被 system prompt 信任，所以风险等级低。且 validateDiagnosis 校验 syndrome_id 为 string（非空即可），不校验内容合理性。
- **建议**：可在 validateDiagnosis 中加 syndrome_id 格式约束（如正则 `^[A-Z]\d{3}$`），或对 formatActiveProblems 的输出做转义。P0 可接受——当前 LLM 遵从协议时无风险。

---

## 对抗式质疑记录

### Q1：getPendingMarkerPrefix 的前缀检测是否覆盖所有跨 chunk 场景？
**追问**：分隔符 `[YS_DIAGNOSIS]`（14 字符）可能被拆分到多个 stream delta。`getPendingMarkerPrefix` 检查 `fullContent` 尾部是否匹配 marker 的某个前缀（长度 1-13）。是否覆盖所有拆分场景？是否存在 false negative（漏检导致泄漏）或 false positive（误暂存导致卡顿）？

**代码答案**：逐场景追踪验证——

1. **2-chunk 拆分**（`[YS_DIA` + `GNOSIS]{...}`）：
   - chunk 1 后 fullContent=`"text [YS_DIA"`。pendingLen 检测到 `[YS_DIA`（len=7）匹配尾部。safeEnd=12-7=5。slice(0,5)=`"text"` 转发。` [YS_DIA` 暂存。
   - chunk 2 后 fullContent 含完整 marker。indexOf 命中 → inDiagnosisBlock=true。✅ 无泄漏。

2. **3-chunk 拆分**（`[` + `YS_D` + `IAGNOSIS]{...}`）：
   - chunk 1 后 fullContent=`"text ["`。pendingLen=1（`[`）。slice(0,5)=`"text "` 转发。`[` 暂存。
   - chunk 2 后 fullContent=`"text [YS_D"`。pendingLen=5（`[YS_D`）。safeEnd=9-5=4 < displayLength=5 → 不转发。暂存。
   - chunk 3 后 fullContent 含完整 marker。indexOf 命中 → inDiagnosisBlock=true。✅ 无泄漏。

3. **False positive 释放**（`[Y` + `Z`，非 marker）：
   - chunk 1 后 fullContent=`"text [Y"`。pendingLen=2。safeEnd=5。slice(0,5)=`"text"` 转发。
   - chunk 2 后 fullContent=`"text [YZ"`。pendingLen=0（`[YZ` 不匹配任何 marker 前缀）。safeEnd=9。slice(5,9)=`" [YZ"` 转发。✅ 暂存内容正确释放，无丢失。

4. **Marker 中途出现但非尾部**（`"[YS_DIA 中间文本"`）：
   - pendingLen=0（尾部是 `"中间文本"`，不匹配任何前缀）。全部转发。✅ 正确——中途的 partial marker 不会被误判（只有尾部前缀才可能被下个 chunk 补全）。

**结论**：getPendingMarkerPrefix 逻辑完整覆盖跨 chunk 场景，无泄漏、无丢失、无 off-by-one。✅

### Q2：如果 LLM 在自然语言中写了 `[YS_DIAGNOSIS]` 但不是诊断块，会发生什么？
**追问**：LLM 可能在教学对话中讨论协议本身，写出 `[YS_DIAGNOSIS]` 字符串。此时解析器如何处理？

**代码答案**：
- **流式阶段**：`chat-service.ts:140` `indexOf(DIAGNOSIS_START)` 一旦命中，立即 `inDiagnosisBlock=true`，后续内容不转发给 onStream。用户看到的内容被截断在标记处。
- **解析阶段**：`parseDiagnosis` 尝试提取 `[/YS_DIAGNOSIS]` 之间的 JSON。若 LLM 没写结束标记 → DoD-6 降级路径 2（displayContent=标记前文本，diagnosis=null，DEV warn）。若 LLM 写了结束标记但 JSON 无效 → 降级路径 3。若 JSON 有效但字段不符 → 降级路径 4。
- **用户影响**：标记及之后的内容被丢弃，用户只看到标记前的自然语言。

这是 spec R2 已识别并接受的风险：`"[YS_DIAGNOSIS] 是极低概率出现在中文写作教学对话中的字符串"`。降级机制保证不崩溃。可接受。✅

### Q3：commitDiagnosis 失败后，active_problem 是否已部分写入？（事务回滚验证）
**追问**：commitDiagnosis 事务内执行 4 步（INSERT diagnosis_results → UPSERT active_problem → UPDATE sessions → UPDATE teaching_state）。若第 3 步失败，前两步是否已落库？

**代码答案**：不会部分写入。
- `diagnosis-dao.ts:37` `await db.withTransactionAsync(async () => { ... })` 包裹全部 4 步。
- `withTransactionAsync` 是 expo-sqlite 的事务 API，任一 step 抛错则整体 ROLLBACK。
- 验证 4 步均在事务内：
  - Step 1（:39-60）INSERT diagnosis_results — 事务内 ✅
  - Step 2（:63-75）UPSERT active_problem — 事务内 ✅
  - Step 3（:78-101）UPDATE sessions — 事务内 ✅
  - Step 4（:103-117）UPDATE teaching_state + teaching_progress — 事务内 ✅
- `getPrimaryReference`（:32）在事务外执行（读操作），不影响事务完整性。

**补充**：chat-service 对 commitDiagnosis 的调用有 try-catch（`chat-service.ts:172-188`），失败仅 DEV warn，不阻断 onComplete。此时消息已存储（addMessage 独立事务已提交），诊断数据全部回滚（未落库）。下一轮 listActiveProblems 返回空，AI 会重新诊断。符合 spec DoD-11"诊断写入失败不阻断消息存储"。✅

### Q4：displayLength 的 slice 逻辑是否正确？是否有 off-by-one？
**追问**：`fullContent.slice(displayLength, markerIndex)` 和 `fullContent.slice(displayLength, safeEnd)` 的边界是否正确？displayLength 是否可能超过 safeEnd 导致负长度 slice？

**代码答案**：无 off-by-one。

1. **marker 分支**（`:143-145`）：`slice(displayLength, markerIndex)` 返回 [displayLength, markerIndex)。displayLength 设为 markerIndex。下一轮若 inDiagnosisBlock=true 直接 return，不再用 displayLength。✅

2. **pending 分支**（`:154-157`）：`slice(displayLength, safeEnd)` 返回 [displayLength, safeEnd)。`if (safeEnd > displayLength)` 守卫确保仅当有新内容时才 slice。displayLength 设为 safeEnd。✅

3. **displayLength > safeEnd 场景**：可能发生在上一轮 pending 前缀暂存后（displayLength=safeEnd_old），本轮 fullContent 增长但 pendingLen 变大导致 safeEnd_new < displayLength。此时 `safeEnd > displayLength` 为 false，不 slice、不更新 displayLength。暂存内容继续保留。下一轮再判断。✅ 无负长度 slice 风险。

4. **displayLength 回退风险**：displayLength 单调递增（只在 slice 后设为更大的 safeEnd 或 markerIndex），从不回退。✅

### Q5：跨轮次注入的 system message 顺序是否正确？
**追问**：sendMessage 构建 messages 数组的顺序是什么？诊断上下文 system message 是否在正确位置？两个 system message 是否被 API 接受？

**代码答案**：
- **顺序**（`chat-service.ts:103-125`）：
  1. `{ role: 'system', content: systemPrompt }` — skill 拼接内容（5 core + 1 attitude）
  2. `{ role: 'system', content: formatActiveProblems(activeProblems) }` — 已锁定诊断上下文（仅有活跃症候时）
  3. `...history.map(...)` — user/assistant 历史消息（含本轮 user 消息）
- **语义正确性**：LLM 先看到 skill 规则（教学铁律、诊断协议），再看到已锁定诊断（"围绕这些症候继续教学"），最后看到对话历史。规则 → 上下文 → 对话的顺序符合指令遵循最佳实践。✅
- **API 兼容性**：DeepSeek API（OpenAI 兼容）支持 messages 数组中多个 system role。streamChat（`llm-client.ts:74-79`）直接 JSON.stringify messages 发送，无 role 数量限制。✅

### Q6：内部编号（P001 等）是否可能出现在 messages.content？
**追问**：formatActiveProblems 将 syndrome_id 拼入 system message。这条 system message 是否可能被写入 messages 表？

**代码答案**：不会。
- `chat-service.ts:103-125` 构建 messages 数组后，传给 `streamChat(messages, ...)`（:132）。streamChat 将 messages 序列化为 HTTP body 发给 LLM API（`llm-client.ts:74-79`），不存储到 DB。✅
- `addMessage` 只被调用两次：
  - `:89` 写入 user content（用户输入，不含编号）
  - `:165` 写入 displayContent（parseDiagnosis 清理后，不含诊断块/编号）
- system message（含 syndrome_id）从不传给 addMessage。✅
- grep 验证：`syndrome_id` 在 chat-service.ts 仅出现在 formatActiveProblems（:206-212），该函数返回值只 push 到 messages 数组（:112），不传 addMessage。✅

**V-03 合规**：内部编号只存在于 system message（ephemeral）+ diagnosis_results.syndromes JSON + active_problem.syndrome_id 字段，不进 messages 表。✅

### Q7：诊断块是否可能泄漏到 messages 表或 UI？
**追问**：综合流式拦截 + 存储清理 + 历史加载，诊断块是否有任何路径泄漏到用户可见层？

**代码答案**：三路隔离，无泄漏路径。
1. **UI 流式**（onStream）：`chat-service.ts:138` inDiagnosisBlock=true 后 return 不转发；`:151-158` pending 前缀暂存防跨 chunk 泄漏。onStream 收到的拼接内容 = fullContent 中 marker 之前的部分。✅
2. **messages 表存储**（addMessage）：`:165` 写入 displayContent = parseDiagnosis 返回的 `rawText.slice(0, startIndex).trimEnd()`，不含 `[YS_DIAGNOSIS]` / `[/YS_DIAGNOSIS]` / JSON。✅
3. **历史加载**（listMessages）：从 messages 表读取，表中数据已是清理后内容。system message（含诊断上下文）不在 messages 表（从未 addMessage）。✅
4. **chat-store streamingContent**：onStream 回调 `set((state) => ({ streamingContent: state.streamingContent + delta }))`（`chat-store.ts:62`）。delta 由 chat-service 拦截后转发，不含诊断块。onComplete 后 streamingContent 清空（:66）。✅

**唯一边界**：若 LLM 在自然语言部分主动写出 `[YS_DIAGNOSIS]` 字符串（非诊断块），会被误拦截（见 Q2）。这是 spec R2 已接受风险。✅

---

## Out of Scope 守卫验证（13 项）

| # | Out of Scope 项 | 守卫状态 | 验证方式 |
|---|----------------|---------|---------|
| 1 | 教学状态机迁移逻辑 | ✅ 未实现 | commitDiagnosis 直接写 suggested_phase，无 P0→P1→P2 校验；chat-service 无迁移规则代码 |
| 2 | teaching_state.current_subphase 管理 | ✅ 未实现 | grep `current_subphase` in chat-service/diagnosis-dao → 仅 types/db.ts:131 和 schema 定义，无写入代码 |
| 3 | 诊断结果 UI 展示 | ✅ 未实现 | 无 UI 组件改动；chat-store 不暴露 diagnosis 数据 |
| 4 | 诊断驱动的内容过滤 | ✅ 未实现 | chat-service 不基于 diagnosis 修改 displayContent 或追加提示 |
| 5 | 历史诊断回溯查询 UI | ✅ 未实现 | listDiagnosesForRef 存在但未被任何组件 import |
| 6 | confidence 阈值自动决策 | ✅ 未实现 | confidence 仅存储（diagnosis_results.confidence），无 if/confidence 分支 |
| 7 | 问题自动解决（resolveProblem 自动调用） | ✅ 未实现 | grep `resolveProblem` in src → 仅 diagnosis-dao.ts:143 定义，chat-service 未 import/call |
| 8 | 诊断驱动态度自动切换 | ✅ 未实现 | chat-service 不基于 diagnosis 调 setAttitude/persistAttitude |
| 9 | 多轮诊断 diff 追踪 | ✅ 未实现 | 无 diff 计算代码；diagnosis_results 按时间戳可追溯但无 diff 逻辑 |
| 10 | 非诊断场景的诊断块 | ✅ 守卫 | teaching-strategy 3.8 节明确"不附加"场景（闲聊/问候/从零构建引导）；解析器降级处理无标记情况 |
| 11 | JSON Schema 深度校验 | ✅ 未实现 | validateDiagnosis 仅做字段存在性 + 类型 + 枚举值校验，无长度/字数限制 |
| 12 | LLM 输出格式重试 | ✅ 未实现 | parseDiagnosis 失败直接降级返回 null，不重试 streamChat |
| 13 | 诊断数据加密存储 | ✅ 未实现 | diagnosis_results 明文存储 syndromes JSON，无加密层 |

---

## 分层与类型一致性验证

| 检查项 | 结果 | 说明 |
|--------|------|------|
| chat-service 不直接写 SQL | ✅ | import 仅 addMessage/commitDiagnosis/listActiveProblems（DAO），无 db.runAsync 调用 |
| diagnosis-parser 无副作用 | ✅ | 纯函数，import 仅 types（`../types/db`），无 DAO import；不 throw、不 console.log（仅 __DEV__ warn） |
| buildSystemPrompt 签名未改 | ✅ | `skill-dispatcher.ts:33-36` `(phase: TeachingPhase, attitude: AttitudeLevel) => string`，与 Phase 1.2 一致 |
| chat-store 未改 | ✅ | onComplete 仍调 loadMessages（:65）；无 diagnosis 相关改动；onStream 仍拼接 delta |
| DiagnosisResult 类型对齐 | ✅ | types/db.ts:111-124 与 validateDiagnosis 返回值字段一致；session_id/message_id 由 chat-service 填充 |
| Syndrome 类型对齐 | ✅ | types/db.ts:79-85 与 validateDiagnosis 校验逻辑一致（syndrome_id/name/severity/evidence/explanation） |
| Severity 枚举对齐 | ✅ | types/db.ts:13 `'L1'\|'L2'\|'L3'`；diagnosis-parser.ts:7 VALID_SEVERITIES 一致 |
| TeachingPhase 枚举对齐 | ✅ | types/db.ts:11 `'P0_ENGAGE'\|'P1_WORLD'\|'P2_PRACTICE_LOOP'`；diagnosis-parser.ts:8 VALID_PHASES 一致 |
| addMessage 返回 messageId | ✅ | basic-dao.ts:143 `return id`；chat-service.ts:165 接收 messageId 传入 commitDiagnosis |
| streamChat 回调接口 | ✅ | llm-client.ts:19-23 LlmStreamResponse {content, isDone, diagnosis?}；chat-service 回调读取 response.content/response.isDone |
| commitDiagnosis 签名 | ✅ | diagnosis-dao.ts:23 `(result: DiagnosisResult) => Promise<string>`；chat-service 传入完整 DiagnosisResult |

---

## 安全审查

| 检查项 | 结果 | 证据 |
|--------|------|------|
| 诊断块不泄漏到 messages 表 | ✅ | addMessage 写 displayContent（parseDiagnosis 清理后）；system message 不进 messages 表 |
| 诊断块不泄漏到 UI | ✅ | onStream 被 inDiagnosisBlock + getPendingMarkerPrefix 拦截；streamingContent 不含诊断块 |
| 内部编号不进 messages 表 | ✅ | syndrome_id 仅在 formatActiveProblems（system message，ephemeral）+ 诊断 JSON（被清理）；addMessage 不接收 system message |
| SQL 注入风险 | ✅ | listActiveProblems 用 `?` 占位符；commitDiagnosis 全部 runAsync 参数化；addMessage 参数化；无字符串拼接 SQL |
| LLM 输出信任边界 | ✅ | 诊断 JSON 经 validateDiagnosis 白名单校验（类型+枚举+必填）后才入 commitDiagnosis；commitDiagnosis 用参数化 SQL 存储；syndrome_id/name 不直接拼入 SQL |
| LLM 自注入风险（system prompt） | ⚠️ 低 | formatActiveProblems 将 syndrome_id/name 拼入 system message 字符串。若 LLM 输出恶意 syndrome_id（含换行/指令注入），下轮会注入 system prompt。但 LLM 已被信任，风险等级低（见 P2-5） |
| 事务完整性 | ✅ | commitDiagnosis 全部 4 步在 withTransactionAsync 内；addMessage 独立事务在 commitDiagnosis 之前提交，诊断失败不影响消息存储 |

---

## 流式拦截专项验证（审查重点 #1）

### 跨 chunk 场景追踪

| 场景 | chunk 序列 | 泄漏风险 | 验证结果 |
|------|-----------|---------|---------|
| 单 chunk 完整标记 | `"text[YS_DIAGNOSIS]{json}[/YS_DIAGNOSIS]"` | 无 | indexOf 命中 → 拦截 ✅ |
| 2-chunk 拆分 | `"text [YS_DIA"` + `"GNOSIS]{json}[/YS_DIAGNOSIS]"` | 无 | pendingLen=7 暂存 → 下 chunk indexOf 命中 ✅ |
| 3-chunk 拆分 | `"text ["` + `"YS_D"` + `"IAGNOSIS]{json}[/YS_DIAGNOSIS]"` | 无 | pendingLen 逐级暂存 → 最终 indexOf 命中 ✅ |
| False positive 释放 | `"text [Y"` + `"Z"` | 无 | pendingLen=2 → 下 chunk pendingLen=0，slice 释放暂存内容 ✅ |
| 标记中途出现 | `"text [YS_DIA 中间文本"` | 无 | pendingLen=0（尾部非前缀）→ 全部转发 ✅ |
| 标记后无内容 | `"text[YS_DIAGNOSIS][/YS_DIAGNOSIS]"` | 无 | indexOf 命中 → 拦截；parseDiagnosis 提取空 JSON → 降级 ✅ |

### 拦截状态机正确性

`chat-service.ts:128-159` 维护三个状态变量：
- `fullContent`：累加全部 delta（含诊断块）
- `inDiagnosisBlock`：一旦 true 不回退（单次流式中诊断块只出现一次）
- `displayLength`：单调递增，记录已转发字符数

状态转换：`未检测 → (indexOf 命中) → inDiagnosisBlock=true` 或 `未检测 → (pendingLen>0 暂存) → 下 chunk 确认/释放`。无回退、无重复转发。✅

---

## 降级路径专项验证（审查重点 #2）

| 异常输入 | 代码路径 | displayContent | diagnosis | DEV warn | 阻断消息存储 |
|---------|---------|---------------|-----------|---------|-------------|
| 无 `[YS_DIAGNOSIS]` 标记 | parser:23-24 | 原文 | null | 无 | 否 ✅ |
| 有起始标记无结束标记 | parser:33-36 | 标记前文本 | null | ✅ warn | 否 ✅ |
| JSON.parse 失败 | parser:44-48 | 标记前文本 | null | ✅ warn | 否 ✅ |
| 字段校验失败 | parser:50-54 | 标记前文本 | null | ✅ warn | 否 ✅ |
| 正常诊断块 | parser:56 | 标记前文本 | 校验后对象 | 无 | 否 ✅ |

4 种降级路径均静默降级（不 throw、不崩溃、不阻断 addMessage/onComplete）。✅

---

## 诊断块隔离专项验证（审查重点 #3）

| 用户可见层 | 是否含诊断块 | 隔离机制 |
|-----------|-------------|---------|
| UI 流式内容（streamingContent） | 否 ✅ | onStream 被 inDiagnosisBlock + getPendingMarkerPrefix 拦截 |
| messages 表 content（assistant） | 否 ✅ | addMessage 写 displayContent（parseDiagnosis 清理后） |
| messages 表 content（user） | 否 ✅ | 用户输入不含诊断块 |
| listMessages 返回的历史 | 否 ✅ | 从 messages 表读取，表中已是清理后内容 |
| sessions.preview | 否 ✅ | addMessage 写 preview=`content.slice(0,50)`（basic-dao.ts:140），content 是 displayContent |

**诊断块唯一存在位置**（用户不可见）：
- fullContent 变量（ephemeral，sendMessage 作用域内）
- diagnosis_results 表（syndromes/suggested_actions JSON 字段）
- active_problem 表（syndrome_id/syndrome_name 字段）
- system message（formatActiveProblems 产出，传给 LLM API，不存储）

---

## 事务完整性专项验证（审查重点 #4）

| 操作 | 事务边界 | 失败影响 |
|------|---------|---------|
| addMessage（user） | basic-dao.ts:133 withTransactionAsync | 失败 → catch → onError，不继续 |
| addMessage（assistant） | basic-dao.ts:133 withTransactionAsync | 失败 → catch → onError，不调 commitDiagnosis |
| commitDiagnosis | diagnosis-dao.ts:37 withTransactionAsync（4 步全在内） | 失败 → try-catch（chat-service:186-188）→ DEV warn → 不阻断 onComplete |
| getPrimaryReference | diagnosis-dao.ts:32（事务外，读操作） | 失败 → commitDiagnosis 抛错 → 上层 catch |

**关键验证**：commitDiagnosis 的 4 步（INSERT diagnosis_results / UPSERT active_problem / UPDATE sessions / UPDATE teaching_state）全部在同一 withTransactionAsync 内。任一步失败 → 整体 ROLLBACK → 无部分写入。✅

**addMessage 与 commitDiagnosis 的事务独立性**：两个独立事务，先 addMessage 后 commitDiagnosis。若 commitDiagnosis 失败，addMessage 已提交（消息在 DB），诊断未落库。符合 spec DoD-11"诊断写入失败不阻断消息存储"。✅

---

## 内部编号隔离专项验证（审查重点 #5，V-03 合规）

| 数据位置 | 是否含内部编号 | 用户可见 |
|---------|-------------|---------|
| messages 表 content | 否 ✅ | 是（通过 listMessages → UI） |
| diagnosis_results.syndromes JSON | 是（P001 等） | 否（内部表） |
| active_problem.syndrome_id | 是 | 否（内部表） |
| system message（formatActiveProblems） | 是 | 否（ephemeral，传 LLM API） |
| sessions.diagnosis_summary JSON | 是（top_syndromes.syndrome_id） | 否（内部字段，P0 无 UI 展示） |

**grep 验证**：`syndrome_id` 在 chat-service.ts 仅出现在 formatActiveProblems 函数（:206-212），该函数返回值仅 push 到 messages 数组（:112）传给 streamChat，不传 addMessage。✅ V-03 合规。

---

## 附加观察（低于 P2，不做正式 finding）

1. **displayContent.trimEnd() 与流式内容的尾部空白差异**：流式转发时用户可能看到标记前的尾部空格（如 `"text "`），但存储的 displayContent 是 `"text"`（trimEnd）。onComplete 后 streamingContent 清空、loadMessages 加载 trimmed 版本。短暂的尾部空白闪烁是微观 UX 问题，非功能缺陷。

2. **apps.tsx 测试页在 mount 时调用 commitDiagnosis**（apps.tsx:84，pre-existing 非 Phase 1.3 改动）：`runDbTest` 用 `message_id: 'test-message-001'`（不存在的消息）调 commitDiagnosis，在 diagnosis_results 和 active_problem 表留测试数据。使用独立测试会话（`createBlankSession('测试会话')`），不影响正常对话。但 QA 验证前应清理测试数据避免干扰。属既有债务，非本次审查范围。

3. **listActiveProblems 无 LIMIT**：当 active_problem 积累到 10+ 条时，全部注入 system message 会增加 token 开销。spec R4 已识别此风险并接受（P0 活跃症候少）。后续可加 `LIMIT 5 ORDER BY severity DESC`。

4. **parseDiagnosis 对 `[/YS_DIAGNOSIS]` 后的文本不做处理**：若 LLM 在结束标记后输出文本，该文本被静默丢弃（见 P2-2）。这是 spec"诊断块必须在最末尾"的设计推论，非缺陷。

---

## 质量评分

quality_score = 10 - (critical_count * 2 + informational_count * 0.5)
- critical_count (P0): 0
- important_count (P1): 0
- informational_count (P2): 5

**得分：7.5/10**

（无 P0/P1，5 个 P2 均为边界场景或协议违反时的降级行为，核心路径正确。比 Phase 1.2 的 7.0 略高——本轮无事务缺失/文件残留/方法偏离等问题。）

---

## Consensus Table

> 本次审查为单一审查官视角，未启动并行 subagent。以下表格记录主审查官的内部多维度评估：

| 维度 | 工程视角 | 安全视角 | 产品视角 | 状态 |
|------|---------|---------|---------|------|
| 架构合理性 | 5/5 — 纯函数解析器 + service 编排 + DAO 持久化，分层清晰；buildSystemPrompt 签名未改；跨轮次注入用独立 system message | - | 5/5 — 16 DoD 全部可代码级验证 | CONFIRMED |
| 安全合规 | - | 5/5 — 诊断块三路隔离（流式/存储/历史）；SQL 全参数化；内部编号不进 messages 表；事务完整 | - | CONFIRMED |
| 流式正确性 | 5/5 — 跨 chunk 拦截经 6 场景追踪验证；无 off-by-one；无泄漏 | 5/5 — pending 前缀暂存机制覆盖所有拆分 | - | CONFIRMED |
| 降级完整性 | 5/5 — 4 种异常输入均静默降级 + DEV warn | - | 5/5 — 降级不阻断消息存储/onComplete | CONFIRMED |
| Out of Scope 守卫 | 5/5 — 13 项全守卫 | - | 5/5 | CONFIRMED |

---

## 审查结论

**PASS** — 无 P0 阻塞问题，无 P1 重要问题，可直接进入 QA。

### 核心发现

1. **流式拦截正确**（审查重点 #1）：`inDiagnosisBlock` + `getPendingMarkerPrefix` 双机制覆盖单 chunk / 跨 chunk / false positive 释放 / 中途出现等全部场景。6 种场景逐追踪验证无泄漏、无丢失、无 off-by-one。

2. **降级路径完整**（审查重点 #2）：4 种异常输入（无标记/缺结束标记/JSON 失败/校验失败）均静默降级为 displayContent + null + DEV warn，不 throw、不阻断消息存储。

3. **诊断块隔离绝对**（审查重点 #3）：UI 流式 / messages 表 / 历史加载三路均不含诊断块。诊断块仅存在于 fullContent 变量（ephemeral）、diagnosis_results 表、active_problem 表、system message（传 LLM 不存储）。

4. **事务完整**（审查重点 #4）：commitDiagnosis 4 步全在 withTransactionAsync 内，任一失败整体 ROLLBACK，无部分写入。addMessage 独立事务先提交，诊断失败不影响消息存储。

5. **内部编号隔离**（审查重点 #5，V-03）：syndrome_id 仅在 system message + 诊断 JSON + 内部表，不进 messages 表。grep 验证 chat-service.ts 中 syndrome_id 仅出现在 formatActiveProblems（system message 产出），不传 addMessage。

### 5 个 P2 建议（可推迟）

1. [P2-1] 3.8 节物理位置在文件末尾（6.3 之后），建议移到 3.7 之后保持章节连续
2. [P2-2] `[/YS_DIAGNOSIS]` 后的文本被丢弃（LLM 协议违反时）
3. [P2-3] LLM 仅输出诊断块无自然语言时诊断数据被丢弃（LLM 协议违反时）
4. [P2-4] 多个诊断块时仅处理第一个（LLM 协议违反时）
5. [P2-5] formatActiveProblems 的 syndrome_id 直接拼入 system prompt（LLM 自注入低风险）

以上 P2 均为 LLM 违反协议时的边界行为或低风险安全观察，不影响正常路径。P0 阶段可全部接受现状。

---

**签名**：审查官 / 2026-07-12

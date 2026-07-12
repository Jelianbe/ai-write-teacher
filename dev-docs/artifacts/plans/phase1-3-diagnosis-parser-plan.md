# Plan: Phase 1.3 诊断解析器

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase1-3-diagnosis-parser-spec.md](../specs/phase1-3-diagnosis-parser-spec.md)
- 改动规模：1 新建 + 3 修改 + 0 删除（约 250 行净增）
- 工作流：Full link（新功能，>100 行）

## 关键接口现状（实现前必读）

| 接口 | 签名 | 关键点 |
|------|------|--------|
| `addMessage` | `(sessionId, role, content) => Promise<string>` | **返回 messageId**（basic-dao.ts:129）|
| `commitDiagnosis` | `(result: DiagnosisResult) => Promise<string>` | 已实现三表事务（diagnosis-dao.ts:22），返回 diagnosisId |
| `streamChat` | `(messages, callback, abortSignal?) => Promise<void>` | 回调 `LlmStreamResponse { content, isDone, diagnosis? }` |
| `buildSystemPrompt` | `(phase?, attitude?) => string` | 纯静态 skill 拼接，不改签名 |
| `DiagnosisResult` | 类型 | `session_id` + `message_id` 必填，由调用方填充 |

## 实现步骤（6 步）

---

### 步骤 1：teaching-strategy.ts 新增 3.8 节诊断输出协议

**文件**：`src/assets/skills/teaching-strategy.ts`
**改动**：在 content 字符串末尾（6.3 节之后）追加 `### 3.8 诊断输出协议` 章节

**章节内容要点**：
- 分隔符格式：`[YS_DIAGNOSIS]` + JSON + `[/YS_DIAGNOSIS]`，位于回复最末尾
- JSON 字段说明（与 DiagnosisResult 对齐，不含 session_id/message_id/target_ref）
- 何时附加：诊断场景（用户展示文本/主动请求评价）必附加；闲聊/问候/从零构建引导（6.3）不附加
- V-03 红线重申：自然语言部分绝不能引用诊断块中的 syndrome_id 等内部编号
- confidence 取值：0.0-1.0，0.7+ 为高置信
- suggested_phase：仅在需要阶段迁移时填（P0_ENGAGE/P1_WORLD/P2_PRACTICE_LOOP）

**验证**：
- grep `3.8` teaching-strategy.ts → 有匹配
- grep `[YS_DIAGNOSIS]` teaching-strategy.ts → 有匹配
- 现有 3.1-3.7 节内容未被修改（grep `3.6` / `3.7` 仍在）

---

### 步骤 2：新建 diagnosis-parser.ts（纯函数解析器）

**文件**：`src/services/diagnosis-parser.ts`（新建）
**职责**：从完整回复文本中提取诊断 JSON，返回清理后内容 + 结构化诊断

**常量**：
```typescript
const DIAGNOSIS_START = '[YS_DIAGNOSIS]';
const DIAGNOSIS_END = '[/YS_DIAGNOSIS]';
```

**主函数**：
```typescript
export interface ParseResult {
  displayContent: string;
  diagnosis: Omit<DiagnosisResult, 'session_id' | 'message_id'> | null;
}

export function parseDiagnosis(rawText: string): ParseResult
```

**逻辑**：
1. `indexOf(DIAGNOSIS_START)` 找起始标记
2. 未找到 → `{ displayContent: rawText, diagnosis: null }`
3. 找到 → `displayContent = rawText.slice(0, startIndex).trimEnd()`
4. `indexOf(DIAGNOSIS_END, startIndex + START.length)` 找结束标记
5. 未找到结束标记 → 降级（displayContent + diagnosis=null + DEV warn）
6. 提取 JSON 字符串 → `JSON.parse`
7. parse 失败 → 降级（DEV warn）
8. `validateDiagnosis(parsed)` 字段白名单校验
9. 校验失败 → 降级（DEV warn）
10. 返回 `{ displayContent, diagnosis }`

**validateDiagnosis 函数**（字段校验）：
- `syndromes` 必填，数组，每项含 `syndrome_id`(string) / `name`(string) / `severity`('L1'|'L2'|'L3') / `evidence`(string[]) / `explanation`(string)
- `suggested_actions` 必填，string[]
- `confidence` 必填，number，0-1 范围
- `root_cause_analysis` 可选，string|null
- `next_focus` 可选，string|null
- `suggested_phase` 可选，'P0_ENGAGE'|'P1_WORLD'|'P2_PRACTICE_LOOP'
- 校验失败返回 null（不 throw）

**getPendingMarkerPrefix 函数**（流式拦截辅助）：
- 检查 `fullContent` 尾部是否匹配 `[YS_DIAGNOSIS]` 的某个前缀
- 返回匹配的前缀长度（0 表示不匹配，14 表示完整匹配）
- 用于防止分隔符跨 chunk 到达时误转发

**验证**：
- 纯函数，无副作用，无 import DAO
- tsc 0 错误

---

### 步骤 3：diagnosis-dao.ts 新增 listActiveProblems

**文件**：`src/db/dao/diagnosis-dao.ts`
**改动**：新增 `listActiveProblems` 查询函数

```typescript
export async function listActiveProblems(
  sessionId: string,
): Promise<Array<{ syndrome_id: string; syndrome_name: string; severity: Severity }>>
```

**SQL**：
```sql
SELECT syndrome_id, syndrome_name, severity
  FROM active_problem
 WHERE session_id = ? AND status = 'active'
 ORDER BY severity DESC
```

**验证**：
- 参数化查询（`?` 占位符）
- import `Severity` 类型
- tsc 0 错误

---

### 步骤 4：chat-service.ts 流式拦截 + 解析集成

**文件**：`src/services/chat-service.ts`
**改动**：重构 `sendMessage` 的流式回调 + onComplete 逻辑

#### 4.1 新增 imports
```typescript
import { parseDiagnosis } from './diagnosis-parser';
import { commitDiagnosis, listActiveProblems } from '../db/dao/diagnosis-dao';
```

#### 4.2 流式拦截逻辑
在 streamChat 回调中维护状态：
```typescript
let fullContent = '';
let inDiagnosisBlock = false;
let displayLength = 0; // 已转发给 onStream 的字符数

await streamChat(messages, (response) => {
  if (response.isDone) return;
  if (!response.content) return;

  fullContent += response.content;

  if (inDiagnosisBlock) return; // 已进入诊断块，不转发

  const markerIndex = fullContent.indexOf(DIAGNOSIS_START);
  if (markerIndex !== -1) {
    // 检测到起始标记，转发标记前的未转发部分
    const newDisplay = fullContent.slice(displayLength, markerIndex);
    if (newDisplay) callbacks.onStream(newDisplay);
    displayLength = markerIndex;
    inDiagnosisBlock = true;
    return;
  }

  // 检查尾部是否可能是分隔符前缀（跨 chunk 保护）
  const pendingLen = getPendingMarkerPrefix(fullContent);
  const safeEnd = pendingLen > 0 ? fullContent.length - pendingLen : fullContent.length;
  if (safeEnd > displayLength) {
    const newDisplay = fullContent.slice(displayLength, safeEnd);
    if (newDisplay) callbacks.onStream(newDisplay);
    displayLength = safeEnd;
  }
});
```

#### 4.3 onComplete 逻辑（流结束后）
```typescript
// 解析完整文本
const { displayContent, diagnosis } = parseDiagnosis(fullContent);

// 写入清理后内容，拿到 messageId
if (displayContent.trim()) {
  const messageId = await addMessage(sessionId, 'assistant', displayContent);

  // 诊断写入（不阻断消息存储）
  if (diagnosis) {
    try {
      await commitDiagnosis({
        ...diagnosis,
        session_id: sessionId,
        message_id: messageId,
      });
    } catch (e) {
      if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
    }
  }

  await callbacks.onComplete(displayContent);
} else {
  callbacks.onError('AI 返回为空');
}
```

#### 4.4 DIAGNOSIS_START 常量
在 chat-service.ts 顶部定义或从 diagnosis-parser.ts 导出：
```typescript
import { parseDiagnosis, DIAGNOSIS_START, getPendingMarkerPrefix } from './diagnosis-parser';
```

**验证**：
- onStream 收到的内容不含 `[YS_DIAGNOSIS]` 及后续 JSON
- addMessage 写入的是 displayContent（清理后）
- commitDiagnosis 失败不阻断 onComplete
- 不含诊断块时（diagnosis=null）不调用 commitDiagnosis

---

### 步骤 5：跨轮次诊断上下文注入

**文件**：`src/services/chat-service.ts`
**改动**：在 sendMessage 构建 LLM messages 时注入活跃诊断

#### 5.1 注入逻辑（在 buildSystemPrompt 之后）
```typescript
const systemPrompt = buildSystemPrompt(options.phase, options.attitude);

const messages: ChatMessage[] = [
  { role: 'system', content: systemPrompt },
];

// 跨轮次诊断锁定注入
const activeProblems = await listActiveProblems(sessionId);
if (activeProblems.length > 0) {
  const diagnosisContext = formatActiveProblems(activeProblems);
  messages.push({ role: 'system', content: diagnosisContext });
}

messages.push(...history.map((m) => ({ role: m.role, content: m.content })));
```

#### 5.2 formatActiveProblems 函数（chat-service 内部辅助）
```typescript
function formatActiveProblems(
  problems: Array<{ syndrome_id: string; syndrome_name: string; severity: Severity }>,
): string {
  const lines = problems.map(
    (p) => `- [${p.syndrome_id}] ${p.syndrome_name} (${p.severity})`,
  );
  return `# 已锁定诊断（跨轮次上下文，内部使用，不可对用户暴露编号）\n\n以下是你之前已诊断出的活跃症候，本轮对话请围绕这些症候继续教学（训练/验证进步），不要重新诊断：\n\n${lines.join('\n')}`;
}
```

**验证**：
- 首次对话（无活跃症候）不注入
- 有活跃症候时注入为独立 system message
- buildSystemPrompt 签名未改
- 内部编号只在 system prompt 中，不进入 messages 表

---

### 步骤 6：工程师自检

#### 6.1 tsc 编译
```powershell
npx tsc --noEmit
```
- 退出码 0，无类型错误

#### 6.2 grep 验证
- `grep -r "DEV_FALLBACK_CONFIG" src/` → 空（未被引入）
- `grep -r "YS_DIAGNOSIS" src/` → 仅 diagnosis-parser.ts + teaching-strategy.ts + chat-service.ts
- `grep -rn "syndrome_id" src/services/chat-service.ts` → 仅在 formatActiveProblems 中（system prompt 注入，不写入 messages）

#### 6.3 DoD 预检（16 条）
- 逐条对照 spec 的 DoD，代码级别确认
- 无法代码确认的（需运行时验证）标记为"待 QA"

#### 6.4 __DEV__ 插桩
- diagnosis-parser.ts 的 warn 日志（DoD-6）
- chat-service.ts 的 commitDiagnosis 失败 warn（DoD-11）
- 可选：解析耗时的 time log（DoD-15）

---

## 文件变更清单

| 文件 | 操作 | 行数变化 | 说明 |
|------|------|---------|------|
| `src/assets/skills/teaching-strategy.ts` | 修改 | +40 | 新增 3.8 节 |
| `src/services/diagnosis-parser.ts` | 新建 | +120 | 纯函数解析器 + 校验 + 前缀检测 |
| `src/db/dao/diagnosis-dao.ts` | 修改 | +15 | 新增 listActiveProblems |
| `src/services/chat-service.ts` | 修改 | +50 | 流式拦截 + 解析集成 + 上下文注入 |
| **合计** | 1 新建 + 3 修改 | ~+225 | |

## 不改动的文件（明确边界）

- `src/services/llm-client.ts` — streamChat 接口不变（spec 约束 6）
- `src/services/skill-dispatcher.ts` — buildSystemPrompt 签名不变（spec 约束 4）
- `src/store/chat-store.ts` — onComplete 回调不变（仍调 loadMessages）
- `src/types/db.ts` — 类型复用，不新增
- `src/db/schema.ts` — 表结构不变
- `src/components/*` — 无 UI 改动

## DoD 预检清单

| DoD | 步骤 | 代码级预检 | QA 待验 |
|-----|------|-----------|---------|
| #1 分隔符格式 | 步骤 1 | grep `[YS_DIAGNOSIS]` in teaching-strategy.ts | - |
| #2 JSON schema 对齐 | 步骤 2 | validateDiagnosis 字段与 DiagnosisResult 对齐 | - |
| #3 teaching-strategy 3.8 节 | 步骤 1 | Read 确认 3.8 存在，3.6/3.7 未改 | - |
| #4 解析器提取 | 步骤 2 | 纯函数，返回 {displayContent, diagnosis} | - |
| #5 流式拦截 | 步骤 4 | inDiagnosisBlock 状态 + getPendingMarkerPrefix | logcat 验证 |
| #6 解析失败降级 | 步骤 2 | 4 种异常输入降级路径 | logcat warn |
| #7 无诊断块残留 | 步骤 4 | addMessage 写 displayContent | DB 查询验证 |
| #8 diagnosis_results 写入 | 步骤 4 | commitDiagnosis 调用 | DB 查询验证 |
| #9 active_problem UPSERT | 步骤 4 | commitDiagnosis 内部已实现 | DB 查询验证 |
| #10 diagnosis_summary 更新 | 步骤 4 | commitDiagnosis 内部已实现 | DB 查询验证 |
| #11 onComplete 接入 | 步骤 4 | addMessage → commitDiagnosis → onComplete | 代码检查 |
| #12 无诊断块无回归 | 步骤 4 | diagnosis=null 时跳过 commitDiagnosis | 运行时验证 |
| #13 UI 无诊断数据 | 步骤 4+5 | onStream 拦截 + messages 清理 | uiautomator |
| #14 不暴露内部编号 | 步骤 5 | 编号只在 system prompt | messages 表正则 |
| #15 解析不阻塞 UI | 步骤 4 | async 上下文 + 纯函数 | time log |
| #16 SQL 参数化 + tsc | 步骤 3 | listActiveProblems 用 `?` | tsc 运行 |

## 风险与缓解

| 风险 | 缓解 |
|------|------|
| LLM 不按协议输出诊断块 | DoD-6 降级保护，不崩溃；QA 实测遵从率 |
| 分隔符跨 chunk 拆分 | getPendingMarkerPrefix 检测尾部前缀，暂存可疑部分 |
| commitDiagnosis 失败阻断消息 | try-catch 包裹，失败仅 warn，onComplete 仍调用 |
| 上下文注入 token 开销 | P0 活跃症候少，每条一行精简格式；后续可限 top 5 |

## 依赖关系

```
步骤 1 (teaching-strategy 3.8)  ──┐
步骤 2 (diagnosis-parser)       ──┼──→ 步骤 4 (chat-service 集成) ──→ 步骤 6 (自检)
步骤 3 (listActiveProblems)     ──┘                                   │
                                                                      ↓
步骤 5 (上下文注入) ←── 依赖步骤 3 + 步骤 4 ───────────────────────┘
```

步骤 1/2/3 可并行，步骤 4 依赖 2/3，步骤 5 依赖 3/4，步骤 6 依赖全部。

实际执行顺序：1 → 2 → 3 → 4 → 5 → 6（顺序执行，避免并行冲突）。

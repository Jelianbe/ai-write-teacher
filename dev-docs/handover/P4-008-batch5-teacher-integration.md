# P4-008 批 5：Teacher 接入主流程

> 类型：关键任务（新建 1 文件 + 修改 2 文件）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 前置：P4-008 批 4 已完成并验收（Teacher 核心工程化）
> 设计文档：[teacher-agent-design.md](file:///d:/teacher/yuesheng-android/dev-docs/research/teacher-agent-design.md)

## 一、任务背景

批 4 已完成 Teacher 的核心工程化（skill + parser + validator + 测试 + 注册 + feature flag）。批 5 将 Teacher 接入主流程：在 Editor/Diagnosis 完成后，按已决策的方案 A（代码层条件触发）调用 Teacher LLM。

**本期不持久化**（持久化方案 A 决策：批 6 才做 DB schema 变更）。Teacher 输出仅流式展示 + DEV log。

## 二、批 5 文件清单（严格限制）

### 新建（1 文件）
1. `src/services/teacher-service.ts` — callTeacherStream 封装（含 skills 检索注入）

### 修改（2 文件）
2. `src/services/chat-service.ts` — Editor/Diagnosis 完成后条件触发 Teacher
3. `src/services/chat-service.test.ts` — 补充 Teacher 路由测试（≥ 5 用例）

**不修改**：teacher.ts / teacher-parser.ts / teacher-validator.ts / reviewer-* / editor-* / diagnosis-* / schema.ts / migrations.ts / 其他文件

## 三、执行对话指令

### 步骤 1：只读审计（必做，不改代码）

读以下文件理解现状和接入点：
- `src/services/chat-service.ts` 行 175-430（sendMessage 主流程，重点看 Editor 分支 291-319 和 Diagnosis 分支 382-425）
- `src/services/editor-service.ts`（callEditorStream 模式参考——teacher-service 遵循同样模式）
- `src/services/teacher-parser.ts`（parseTeacherDecision + getTeacherPendingMarkerPrefix）
- `src/services/teacher-validator.ts`（validateTeacherOutput + TeacherResult 类型）
- `src/assets/skills/teacher.ts`（teacher skill content——作为 Teacher LLM 的 system prompt）
- `src/config/shared-constants.ts` 的 TEACHER_GATE 配置块（feature flag + 触发阈值）
- `src/services/chat-service.test.ts`（现有测试模式，特别是 Editor 路由测试）
- `dev-docs/research/teacher-agent-design.md`（设计文档，重点读第二章触发规则 + 第三章输入格式）

### 步骤 2：新建 src/services/teacher-service.ts

参考 editor-service.ts 模式。导出：

```typescript
import { streamChat, type ChatMessage } from './llm-client';
import {
  parseTeacherDecision,
  getTeacherPendingMarkerPrefix,
  TEACHER_START,
} from './teacher-parser';
import { validateTeacherOutput } from './teacher-validator';
import type { TeacherResult } from './teacher-validator';
import { content as teacherContent } from '@/assets/skills/teacher';
import type { EditorResult } from './editor-validator';
import type { DiagnosisResult } from '../types/db';

export interface TeacherStreamResult {
  displayContent: string;
  teacher: TeacherResult | null;
}

/**
 * 输入类型：Editor 分支或 Diagnosis 分支
 */
export type TeacherInput =
  | { source: 'editor'; editorResult: EditorResult; chapterContent: string }
  | { source: 'diagnosis'; diagnosis: DiagnosisResult; chapterContent: string };

/**
 * 调用 Teacher Agent 做教学决策。
 *
 * @param input Editor observation 或 Diagnosis syndromes
 * @param onStream 流式回调（收到的是去除 [YS_TEACHER] 块的自然语言部分）
 * @param abortSignal 可选中断信号
 * @returns displayContent = 自然语言部分；teacher = 校验通过的 TeacherResult 或 null
 *
 * 失败处理（不 throw，与 editor-service 一致）：
 * - API 错误 → 返回空 displayContent + null teacher（调用方决定是否展示）
 * - 解析失败 → 返回去标记原文 displayContent + null teacher + DEV warn
 * - 校验失败 → 同解析失败
 */
export async function callTeacherStream(
  input: TeacherInput,
  onStream: (delta: string) => void,
  abortSignal?: AbortSignal,
): Promise<TeacherStreamResult> {
  try {
    const systemPrompt = teacherContent;
    const userPrompt = buildTeacherUserPrompt(input);
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    // 流式拦截 [YS_TEACHER]（与 editor-service 模式一致）
    let fullContent = '';
    let inTeacherBlock = false;
    let displayLength = 0;

    await streamChat(
      messages,
      (response) => {
        if (response.isDone) return;
        if (!response.content) return;
        fullContent += response.content;
        if (inTeacherBlock) return;

        const markerIndex = fullContent.indexOf(TEACHER_START);
        if (markerIndex !== -1) {
          const newDisplay = fullContent.slice(displayLength, markerIndex);
          if (newDisplay) onStream(newDisplay);
          displayLength = markerIndex;
          inTeacherBlock = true;
          return;
        }

        const pendingLen = getTeacherPendingMarkerPrefix(fullContent);
        const safeEnd = pendingLen > 0 ? fullContent.length - pendingLen : fullContent.length;
        if (safeEnd > displayLength) {
          const newDisplay = fullContent.slice(displayLength, safeEnd);
          if (newDisplay) onStream(newDisplay);
          displayLength = safeEnd;
        }
      },
      abortSignal,
    );

    const { displayContent, teacher } = parseTeacherDecision(fullContent);

    if (!teacher) {
      if (__DEV__) {
        console.warn('[callTeacherStream] teacher 解析失败, 仅返回 displayContent');
      }
      return { displayContent, teacher: null };
    }

    const validation = validateTeacherOutput(teacher);
    if (!validation.valid || !validation.data) {
      if (__DEV__) {
        console.warn('[callTeacherStream] teacher 校验失败, 仅返回 displayContent');
      }
      return { displayContent, teacher: null };
    }

    return { displayContent, teacher: validation.data };
  } catch (e) {
    if (__DEV__) {
      console.warn('[callTeacherStream] 失败, 降级返回空', e);
    }
    return { displayContent: '', teacher: null };
  }
}

/**
 * 根据 TeacherInput 构造 user prompt。
 * Editor 分支：传入 observation JSON
 * Diagnosis 分支：传入 syndromes JSON
 */
function buildTeacherUserPrompt(input: TeacherInput): string {
  if (input.source === 'editor') {
    const obs = input.editorResult;
    return `请基于以下编辑观察做教学决策，输出 [YS_TEACHER] JSON。\n\n## 编辑观察\n\n${JSON.stringify(obs, null, 2)}\n\n## 待观察文本\n\n${input.chapterContent}`;
  } else {
    const diag = input.diagnosis;
    return `请基于以下诊断结果做教学决策，输出 [YS_TEACHER] JSON。\n\n## 诊断结果\n\n${JSON.stringify({
      syndromes: diag.syndromes,
      suggested_actions: diag.suggested_actions,
      confidence: diag.confidence,
      feedback_summary: diag.feedback_summary,
    }, null, 2)}\n\n## 待诊断文本\n\n${input.chapterContent}`;
  }
}
```

### 步骤 3：修改 src/services/chat-service.ts

**核心设计：Editor/Diagnosis 完成后串联 Teacher，Teacher 输出追加流式展示**

#### 3.1 新增 import

```typescript
import { callTeacherStream } from './teacher-service';
import { TEACHER_GATE } from '@/config/shared-constants';
```

#### 3.2 新增 Teacher 触发条件判断函数

在 sendMessage 函数外（文件适当位置）新增：

```typescript
/**
 * 判断 Editor observation 是否满足 Teacher 触发条件（方案 A）
 * - pronounced visibility 观察数 >= EDITOR_PRONOUNCED_THRESHOLD
 * - 或 against alignment 观察数 >= EDITOR_AGAINST_THRESHOLD
 */
function shouldTriggerTeacherForEditor(observation: EditorResult): boolean {
  if (!TEACHER_GATE.ENABLED) return false;
  const pronouncedCount = observation.observations.filter(
    (o) => o.observation_visibility === 'pronounced',
  ).length;
  const againstCount = observation.observations.filter(
    (o) => o.intent_alignment === 'against',
  ).length;
  return (
    pronouncedCount >= TEACHER_GATE.EDITOR_PRONOUNCED_THRESHOLD ||
    againstCount >= TEACHER_GATE.EDITOR_AGAINST_THRESHOLD
  );
}

/**
 * 判断 Diagnosis syndromes 是否满足 Teacher 触发条件（方案 A）
 * - 命中 L2 或 L3 严重度
 * - 或症候总数 >= DIAGNOSIS_SYNDROME_COUNT_THRESHOLD
 */
function shouldTriggerTeacherForDiagnosis(diagnosis: DiagnosisResult): boolean {
  if (!TEACHER_GATE.ENABLED) return false;
  const hasL2Plus = diagnosis.syndromes.some(
    (s) => s.severity === 'L2' || s.severity === 'L3',
  );
  return (
    hasL2Plus ||
    diagnosis.syndromes.length >= TEACHER_GATE.DIAGNOSIS_SYNDROME_COUNT_THRESHOLD
  );
}
```

#### 3.3 修改 Editor 分支（行 294-319 附近）

**当前逻辑**：Editor 返回 → addMessage → onComplete → return

**修改后逻辑**：Editor 返回 → 如果触发条件满足 → 调 Teacher → Teacher 输出追加流式 → 合并后 addMessage → onComplete → return

```typescript
// P4-007 批 2：Reviewer PASS + needs_editor=true → 调 Editor LLM
// P4-008 批 5：Editor 完成后，条件触发 Teacher（追加教学反馈）
if (reviewerPassed && reviewerNeedsEditor && chapterContent) {
  const editorResult = await callEditorStream(
    chapterContent,
    callbacks.onStream,
    options.abortSignal,
  );

  // P4-008 批 5：Editor observation 满足条件时触发 Teacher
  let teacherDisplayContent = '';
  let teacherResult = null;
  if (editorResult.observation && shouldTriggerTeacherForEditor(editorResult.observation)) {
    try {
      const teacherStream = await callTeacherStream(
        { source: 'editor', editorResult: editorResult.observation, chapterContent },
        callbacks.onStream,  // Teacher 输出追加流式展示
        options.abortSignal,
      );
      teacherDisplayContent = teacherStream.displayContent;
      teacherResult = teacherStream.teacher;
      if (teacherResult && __DEV__) {
        console.log('[TeacherGate] Editor 分支触发教学:', teacherResult.teaching_decision);
      }
    } catch (e) {
      if (__DEV__) console.warn('[TeacherGate] Teacher 失败, 不影响 Editor 输出', e);
    }
  }

  // 合并 Editor + Teacher 输出
  const combinedContent = editorResult.displayContent + (teacherDisplayContent ? '\n\n' + teacherDisplayContent : '');

  if (combinedContent.trim()) {
    const messageId = await addMessage(sessionId, 'assistant', combinedContent);
    // observation 暂不入库（批 2 不做 DB schema 变更），仅 DEV log
    if (editorResult.observation && __DEV__) {
      console.log('[EditorGate] 观察到', editorResult.observation.observations.length, '个维度');
    }
    // teacher 暂不入库（批 5 不做 DB schema 变更），仅 DEV log
    if (teacherResult && __DEV__) {
      console.log('[TeacherGate] 教学决策:', teacherResult.teaching_decision);
    }
    await callbacks.onComplete(combinedContent, messageId);
  } else {
    callbacks.onError('AI 返回为空');
  }
  return; // 提前结束 sendMessage，不走现有 streamChat
}
```

#### 3.4 修改 Diagnosis 分支（行 382-425 附近）

**当前逻辑**：streamChat → parseDiagnosis → validateDiagnosis → addMessage → commitDiagnosis → onComplete

**修改后逻辑**：上述流程完成后，如果触发条件满足 → 调 Teacher → Teacher 输出追加到 displayContent（但 diagnosis 已 commit，Teacher 不影响诊断数据）

在 addMessage 之前插入 Teacher 调用：

```typescript
// P4-008 批 5：Diagnosis 完成后，条件触发 Teacher（追加教学反馈）
let teacherDisplayContent = '';
let teacherResult = null;
if (diagnosis && shouldTriggerTeacherForDiagnosis(diagnosis)) {
  try {
    const teacherStream = await callTeacherStream(
      { source: 'diagnosis', diagnosis, chapterContent: chapterContent ?? '' },
      callbacks.onStream,  // Teacher 输出追加流式展示
      options.abortSignal,
    );
    teacherDisplayContent = teacherStream.displayContent;
    teacherResult = teacherStream.teacher;
    if (teacherResult && __DEV__) {
      console.log('[TeacherGate] Diagnosis 分支触发教学:', teacherResult.teaching_decision);
    }
  } catch (e) {
    if (__DEV__) console.warn('[TeacherGate] Teacher 失败, 不影响 Diagnosis 输出', e);
  }
}

// 合并 Diagnosis + Teacher 输出
const combinedContent = displayContent + (teacherDisplayContent ? '\n\n' + teacherDisplayContent : '');

if (combinedContent.trim()) {
  const messageId = await addMessage(sessionId, 'assistant', combinedContent);
  if (diagnosis) {
    // ... commitDiagnosisWithHistory 逻辑不变（基于原 displayContent，不含 Teacher 输出）
    // ... insertDiagnosisResultCard 逻辑不变
  }
  // teacher 暂不入库（批 5 不做 DB schema 变更），仅 DEV log
  if (teacherResult && __DEV__) {
    console.log('[TeacherGate] 教学决策:', teacherResult.teaching_decision);
  }
  await callbacks.onComplete(combinedContent, messageId);
} else {
  callbacks.onError('AI 返回为空');
}
```

**关键时序注意**：
- Teacher 的 onStream 回调直接用 callbacks.onStream，Teacher 输出会**追加流式**展示给用户（在 Editor/Diagnosis 输出之后）
- addMessage 存的是**合并后**的 combinedContent（Editor/Diagnosis + Teacher）
- commitDiagnosisWithHistory 仍基于原 diagnosis 对象（不受 Teacher 影响）
- Teacher 失败不影响 Editor/Diagnosis 已有输出（降级：teacherDisplayContent = ''）

### 步骤 4：修改 src/services/chat-service.test.ts

补充 ≥ 5 个 Teacher 路由测试：
1. **TEACHER_GATE.ENABLED=false 零回归**：Teacher 不触发，走现有流程
2. **Editor 分支 + 触发条件满足 → 调 callTeacherStream**：mock callEditorStream 返回 pronounced observation，验证 callTeacherStream 被调用
3. **Editor 分支 + 触发条件不满足 → 不调 callTeacherStream**：mock callEditorStream 返回全 subtle observation，验证 callTeacherStream 不被调用
4. **Diagnosis 分支 + 触发条件满足 → 调 callTeacherStream**：mock streamChat 返回含 L2 症候的诊断，验证 callTeacherStream 被调用
5. **Teacher 失败降级**：mock callTeacherStream 抛错，验证 Editor/Diagnosis 输出不受影响

### 步骤 5：四闸验证

依次运行（用 npx.cmd）：
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/services/teacher-service.ts src/services/chat-service.ts src/services/chat-service.test.ts` — 0 problems
3. `npx.cmd jest src/services/chat-service.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 6：生成完成报告

逐项对照验收标准验证。

## 四、验收标准（批 5）

- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增 Teacher 路由测试）
- [ ] 现有 1483 测试零回归
- [ ] TEACHER_GATE.ENABLED=false 零回归（Teacher 不触发）
- [ ] Editor 分支触发条件正确（pronounced >= 1 或 against >= 2）
- [ ] Diagnosis 分支触发条件正确（L2/L3 或症候数 >= 3）
- [ ] 前置失败保护（observation 为 null / syndromes 为空时不触发）
- [ ] Teacher 失败降级（不影响 Editor/Diagnosis 已有输出）
- [ ] Teacher 输出追加流式展示（onStream）
- [ ] Teacher 输出合并到 message content（addMessage 存 combinedContent）
- [ ] Teacher 不持久化（不写 DB，仅 DEV log）
- [ ] 不修改 teacher.ts / teacher-parser.ts / teacher-validator.ts / reviewer-* / editor-* / diagnosis-* / schema.ts / migrations.ts

## 五、关键约束（铁律）

1. **严格限制在批 5 文件清单范围内**
2. **TEACHER_GATE.ENABLED 默认 false**（零回归保证）
3. **不修改批 4 的 teacher.ts / teacher-parser.ts / teacher-validator.ts**
4. **不做 DB schema 变更**（批 6 做）
5. **Teacher 失败不影响 Editor/Diagnosis 已有输出**
6. **commitDiagnosisWithHistory 基于原 diagnosis 对象**（不受 Teacher 影响）
7. **不创建文档文件**（*.md），只改代码
8. **代码注释用中文**
9. **用 npx.cmd 而非 npx**
10. **teacher-service 遵循 editor-service 模式**：纯函数不 throw、流式拦截、降级返回

## 六、主对话验收指令

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：对照批 5 文件清单，确认未超范围
3. **零回归验证**：现有 1483 测试全通过
4. **TEACHER_GATE.ENABLED = false 验证**：默认关闭
5. **触发条件验证**：Editor/Diagnosis 两分支触发规则正确
6. **降级验证**：Teacher 失败不影响 Editor/Diagnosis
7. **时序验证**：Teacher 输出追加流式，合并到 message
8. **生成验收报告**：逐项确认验收标准

# R9-R12：低优先级修复合并（判决词共享 + skill 边界注释 + FAIL 路由意图 + TaskPanel prop 说明）

> 类型：小修复合并（修改 4 文件，纯注释/常量提取，不改业务逻辑）
> 机制：单对话执行（低风险，无需双对话）
> 前置：R1-R8 已完成

## 一、任务背景

P4-001~008 代码评审报告剩余 4 个低优先级风险点，合并为一次提交。全部是注释补充或常量提取，不改业务行为。

## 二、文件清单（严格限制 4 改）

### 修改（4 文件）
1. `src/config/shared-constants.ts` — 新增 VERDICT_DANGEROUS_WORDS 共享常量（R9）
2. `src/services/editor-validator.ts` — DANGEROUS_WORDS 改为引用共享常量（R9）
3. `src/services/teacher-validator.ts` — TEACHER_DANGEROUS_WORDS 改为引用共享常量（R9）+ 删除本地定义
4. `src/assets/skills/teacher.ts` — 补充"代码层触发"与"skill 内部档位判断"边界注释（R10）
5. `src/services/chat-service.ts` — 补充 FAIL 路由设计意图注释（R11）
6. `src/components/chat/TaskPanel.tsx` — onSkipSuggestion prop 补注释说明调用方始终传入（R12）

**实际是 6 个文件**（R9 涉及 3 文件，R10/R11/R12 各 1 文件）。

**不修改**：chat-service.test.ts / teacher-validator.test.ts / editor-validator.test.ts / schema.ts / migrations.ts / 其他文件

## 三、执行对话指令

### 步骤 1：只读审计（必做，不改代码）

读以下文件理解现状：
- `src/services/editor-validator.ts` 行 110-130（DANGEROUS_WORDS 定义 + detectVerdictWords）
- `src/services/teacher-validator.ts` 行 112-145（TEACHER_DANGEROUS_WORDS 定义 + detectTeacherVerdictWords）
- `src/config/shared-constants.ts`（现有常量导出模式，重点看 TEACHER_GATE 配置块附近）
- `src/assets/skills/teacher.ts` 行 1-30（meta + content 开头，重点看"触发"说明）
- `src/services/chat-service.ts` 行 188-240（Reviewer 门控 + FAIL 路由注入提示）
- `src/components/chat/TaskPanel.tsx`（TaskPanelProps 接口定义，重点看 onSkipSuggestion）
- `src/app/chat.tsx` 行 90-100 + 行 405-415（确认 skipTeacherSuggestion 始终传入 TaskPanel）

### 步骤 2：R9 — 提取 VERDICT_DANGEROUS_WORDS 到 shared-constants.ts

**现状对比**：
- editor-validator DANGEROUS_WORDS（行 114-119）：含 "你可以试着"
- teacher-validator TEACHER_DANGEROUS_WORDS（行 117-122）：不含 "你可以试着"

**差异分析**：
- "你可以试着" 在 editor 场景是判决词（命令式建议），但在 teacher 场景可能用于鼓励性表达（"你可以试着多描写内心活动"）
- 但实际 teacher skill 姿态是"教练而非评判器"，"你可以试着"仍偏命令式
- **决策**：统一为共享常量，包含 "你可以试着"。如果 teacher 场景误报，后续再调整

**修改 shared-constants.ts**：

在 TEACHER_GATE 配置块后新增：

```typescript
/**
 * 判决词黑名单（R9：从 editor-validator 和 teacher-validator 提取共享）
 *
 * 这些词几乎只出现在"评判/命令"语境，与"教练而非评判器"姿态冲突。
 * editor-validator 用于检测 observation，teacher-validator 用于检测 natural_language。
 * 不包含"不足"等上下文词（合法描述也可能用，避免误杀）。
 */
export const VERDICT_DANGEROUS_WORDS = [
  '应该', '必须', '务必', '应当', '你要', '你可以试着',
  '需要修改', '需要重写', '需要调整', '需要增加', '需要删除', '需要补充',
  '重写', '不好', '失败', '糟糕', '拖沓', '平庸', '缺陷', '建议你',
  '修改成', '改成',
] as const;
```

### 步骤 3：R9 — editor-validator.ts 改为引用共享常量

删除行 114-119 的本地 DANGEROUS_WORDS 定义，改为 import：

```typescript
import { VERDICT_DANGEROUS_WORDS } from '@/config/shared-constants';
```

行 127 的 `for (const word of DANGEROUS_WORDS)` 改为 `for (const word of VERDICT_DANGEROUS_WORDS)`。

**保留**行 110-113 的注释（更新引用说明）。

### 步骤 4：R9 — teacher-validator.ts 改为引用共享常量

删除行 112-122 的本地 TEACHER_DANGEROUS_WORDS 定义，改为 import：

```typescript
import { VERDICT_DANGEROUS_WORDS } from '@/config/shared-constants';
```

行 137 的 `for (const word of TEACHER_DANGEROUS_WORDS)` 改为 `for (const word of VERDICT_DANGEROUS_WORDS)`。

**保留**行 112-116 的注释（更新引用说明）。

### 步骤 5：R10 — teacher.ts 补充边界注释

在 teacher.ts 行 9 "触发: 代码层条件触发（不是默认动作）"后补充：

```typescript
 * 触发: 代码层条件触发（不是默认动作）
 *   - 代码层（chat-service.ts 的 shouldTriggerTeacherFor*）：基于 Editor observation
 *     的 pronounced/against 计数或 Diagnosis syndromes 的 L2+ 严重度判断是否调用 Teacher LLM
 *   - skill 内部（本 skill 内容）：Teacher LLM 被调用后，基于输入判断四档决策
 *     （encourage/guide/train/defer），这是"教学动作判断"而非"是否调用"判断
 *   - 边界：代码层决定"是否调用"，skill 内部决定"调用后做什么"
```

### 步骤 6：R11 — chat-service.ts 补充 FAIL 路由设计意图注释

在 chat-service.ts 行 192-194 的现有注释后补充设计意图：

```typescript
    // FAIL → 在 messages 中追加 matched_signals 提示（批 1）
    // PASS + needs_editor=true → 调 Editor LLM（批 2）
    // PASS + needs_editor=false / 降级 → 走现有流程
    //
    // R11 设计意图说明：FAIL 路由不走 Editor 的原因——
    // FAIL 表示文本已有明确写作技术问题，Diagnosis 技术层诊断会直接识别症候（P001-P021），
    // 无需 Editor 叙事层再做 9 维度观察（会与 Diagnosis 重复且增加 token 成本）。
    // PASS + needs_editor=true 时才走 Editor，因为文本整体合格但需叙事层优化建议。
    // 这种不对称是设计决策，不是遗漏。
```

### 步骤 7：R12 — TaskPanel.tsx 补充 prop 注释

在 TaskPanel.tsx 的 TaskPanelProps 接口中，给 onSkipSuggestion 补注释：

```typescript
interface TaskPanelProps {
  problems: ActiveProblemView[];
  onMarkComplete?: (problemId: string) => void;
  // 教学建议相关 props（批 6b）
  // R12：onSkipSuggestion 设为可选 prop 是为未来扩展（其他调用方可能不需要跳过功能），
  // 但当前唯一调用方 chat.tsx 始终传入 skipTeacherSuggestion（从 useTeacherSuggestionStore 解构）。
  teacherSuggestions?: TeacherSuggestion[];
  onSkipSuggestion?: (suggestionId: string) => void;
}
```

### 步骤 8：四闸验证

依次运行（用 npx.cmd）：
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/config/shared-constants.ts src/services/editor-validator.ts src/services/teacher-validator.ts src/assets/skills/teacher.ts src/services/chat-service.ts src/components/chat/TaskPanel.tsx` — 0 problems
3. `npx.cmd jest src/services/teacher-validator.test.ts src/services/editor-validator.test.ts src/services/chat-service.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 9：生成完成报告

逐项对照验收标准验证。

## 四、验收标准

### R9（判决词共享）
- [ ] shared-constants.ts 导出 VERDICT_DANGEROUS_WORDS 常量
- [ ] editor-validator.ts 删除本地 DANGEROUS_WORDS，改 import 共享常量
- [ ] teacher-validator.ts 删除本地 TEACHER_DANGEROUS_WORDS，改 import 共享常量
- [ ] detectVerdictWords / detectTeacherVerdictWords 行为不变（测试全通过）

### R10（skill 边界注释）
- [ ] teacher.ts 行 9 附近补充"代码层触发"与"skill 内部档位判断"边界说明
- [ ] 明确"代码层决定是否调用，skill 内部决定调用后做什么"

### R11（FAIL 路由意图注释）
- [ ] chat-service.ts 行 192-194 附近补充设计意图注释
- [ ] 说明 FAIL 不走 Editor 的原因（Diagnosis 已覆盖，避免重复）

### R12（TaskPanel prop 注释）
- [ ] TaskPanel.tsx 的 onSkipSuggestion prop 补注释
- [ ] 说明"设为可选是为未来扩展，当前 chat.tsx 始终传入"

### 四闸 + 零回归
- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含 validator 测试 + chat-service 测试）
- [ ] 现有 1561 测试零回归

### 不变量
- [ ] 判决词检测行为不变（含 "你可以试着" 统一）
- [ ] Teacher 触发/写入行为不变
- [ ] FAIL 路由 / PASS 路由逻辑不变
- [ ] TaskPanel 渲染行为不变
- [ ] 不修改 DAO / schema / migrations / chat-gates / teacher-service

## 五、关键约束（铁律）

1. **严格限制在 6 改文件清单范围内**（实际 6 个文件：shared-constants + editor-validator + teacher-validator + teacher.ts + chat-service + TaskPanel）
2. **不改业务逻辑**——纯注释 + 常量提取
3. **R9 统一含 "你可以试着"**（原 teacher 版不含，统一后包含，如误报后续调整）
4. **不修改测试文件**（除非 mock 路径变化导致失败，此时才调整）
5. **不修改 chat-gates.ts**（R4+R5+R6 刚完成，不再次改动）
6. **不创建文档文件**（*.md），只改代码
7. **代码注释用中文**
8. **用 npx.cmd** 而非 npx

## 六、风险点

1. **R9 "你可以试着" 统一**：原 teacher 版不含此词，统一后包含。如果 teacher-validator 测试中有针对此词的用例，可能需要调整测试期望。建议先跑测试，失败再检查。
2. **import 路径**：shared-constants 用 `@/config/shared-constants` 路径，确认 tsconfig.json 的 `@` 别名配置正确（其他文件已用此路径，应无问题）。
3. **VERDICT_DANGEROUS_WORDS 类型**：用 `as const` 保证字面量类型，但 editor-validator / teacher-validator 的 detect 函数返回 `string[]`，类型兼容性需确认。

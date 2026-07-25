# R4+R5+R6：chat-gates 抽取（Teacher 触发条件 + suggestion 写入去重）

> 类型：中等重构（新建 1 文件 + 修改 2 文件，纯函数抽取，不改业务逻辑）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 前置：R1（editor_observation 持久化）+ R3（FIFO 事务包裹）已完成

## 一、任务背景

chat-service.ts 782 行职责过载（R4），其中 Teacher 触发条件判断函数未导出（R5），且 insertTeacherSuggestion 调用代码在 Editor/Diagnosis 两分支重复（R6）。

本次重构采用**方案 B（保守）**：只新建 chat-gates.ts，抽取 3 个 Teacher 相关函数，不改 context-builder 部分。

**不做**：不拆 context-builder（formatAttachedFilesContext / buildReferencesContext 留在 chat-service.ts）；不改 sendMessage 主流程逻辑；不改任何业务行为。

## 二、文件清单（严格限制 1 新 + 2 改）

### 新建（1 文件）
1. `src/services/chat-gates.ts` — Teacher 触发条件判断 + suggestion 写入

### 修改（2 文件）
2. `src/services/chat-service.ts` — 删除 3 个函数定义，改为 import
3. `src/services/chat-service.test.ts` — 调整 mock 路径（如有）

**不修改**：teacher-service.ts / teacher-validator.ts / teacher-suggestion-dao.ts / editor-observation-dao.ts / schema.ts / migrations.ts / 其他文件

## 三、执行对话指令

### 步骤 1：只读审计（必做，不改代码）

读以下文件理解现状：
- `src/services/chat-service.ts` 行 94-128（shouldTriggerTeacherForEditor / shouldTriggerTeacherForDiagnosis 现状）
- `src/services/chat-service.ts` 行 433-458（Editor 分支 insertTeacherSuggestion 调用）
- `src/services/chat-service.ts` 行 598-623（Diagnosis 分支 insertTeacherSuggestion 调用）
- `src/services/chat-service.ts` 行 1-33（import 现状）
- `src/services/chat-service.test.ts`（现有测试模式，特别是 Teacher 路由测试的 mock）
- `src/config/shared-constants.ts`（TEACHER_GATE 配置）
- `src/services/teacher-validator.ts`（TeacherResult 类型）
- `src/db/dao/teacher-suggestion-dao.ts`（insertTeacherSuggestion 函数签名）

### 步骤 2：新建 src/services/chat-gates.ts

抽取 3 个函数到新文件：

```typescript
import { insertTeacherSuggestion } from '../db/dao/teacher-suggestion-dao';
import { TEACHER_GATE } from '@/config/shared-constants';
import type { EditorResult } from './editor-validator';
import type { Severity } from '../types/db';
import type { TeacherResult } from './teacher-validator';

/**
 * 判断 Editor observation 是否满足 Teacher 触发条件（方案 A）。
 * - pronounced visibility 观察数 >= EDITOR_PRONOUNCED_THRESHOLD
 * - 或 against alignment 观察数 >= EDITOR_AGAINST_THRESHOLD
 *
 * R5：从 chat-service.ts 抽出并导出，便于单元测试直接覆盖。
 */
export function shouldTriggerTeacherForEditor(observation: EditorResult): boolean {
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
 * 判断 Diagnosis syndromes 是否满足 Teacher 触发条件（方案 A）。
 * - 命中 L2 或 L3 严重度
 * - 或症候总数 >= DIAGNOSIS_SYNDROME_COUNT_THRESHOLD
 *
 * 前置失败保护：syndromes 为空数组时不触发（length 0 < 阈值 3，且 some 返回 false）。
 * 注：severity 用枚举检查（=== 'L2' || === 'L3'）而非字典序（>= 'L2'），
 * 避免未来新增 L4 时语义歧义。
 *
 * R5：从 chat-service.ts 抽出并导出，便于单元测试直接覆盖。
 */
export function shouldTriggerTeacherForDiagnosis(
  diagnosis: { syndromes: Array<{ severity: Severity }> },
): boolean {
  if (!TEACHER_GATE.ENABLED) return false;
  const hasL2Plus = diagnosis.syndromes.some(
    (s) => s.severity === 'L2' || s.severity === 'L3',
  );
  return (
    hasL2Plus ||
    diagnosis.syndromes.length >= TEACHER_GATE.DIAGNOSIS_SYNDROME_COUNT_THRESHOLD
  );
}

/**
 * 持久化 Teacher suggestion（guide/train 档位且有 training_task 时写入 DB）。
 *
 * R6：从 chat-service.ts 的 Editor/Diagnosis 两分支抽出，消除重复代码。
 * DB 写入失败不影响 Teacher 输出（降级 + DEV warn）。
 *
 * @param teacherResult Teacher 校验通过的结果
 * @param sessionId 当前会话 ID
 * @param messageId 关联消息 ID
 * @param source 来源分支（'editor' 或 'diagnosis'）
 * @returns 写入成功返回 suggestionId，失败或未写入返回 null
 */
export async function persistTeacherSuggestion(
  teacherResult: TeacherResult,
  sessionId: string,
  messageId: string,
  source: 'editor' | 'diagnosis',
): Promise<string | null> {
  // 只有 guide/train 档位（有 training_task）才写入；encourage/defer 不入库
  if (
    teacherResult.teaching_decision !== 'guide' &&
    teacherResult.teaching_decision !== 'train'
  ) {
    return null;
  }
  if (!teacherResult.training_task) {
    return null;
  }

  try {
    const suggestionId = await insertTeacherSuggestion({
      session_id: sessionId,
      message_id: messageId,
      source,
      teaching_decision: teacherResult.teaching_decision,
      target_syndrome_id: teacherResult.training_task.target_syndrome_id ?? null,
      target_dimension: teacherResult.training_task.target_dimension ?? null,
      task_type: teacherResult.training_task.task_type,
      task_description: teacherResult.training_task.task_description,
      difficulty: teacherResult.training_task.difficulty,
      evaluation_criteria: teacherResult.training_task.evaluation_criteria,
    });
    if (__DEV__) console.log('[TeacherGate] suggestion 写入 DB');
    return suggestionId;
  } catch (e) {
    if (__DEV__) console.warn('[TeacherGate] suggestion 写入 DB 失败', e);
    return null;
  }
}
```

### 步骤 3：修改 src/services/chat-service.ts

#### 3.1 调整 import

删除：
```typescript
import { insertTeacherSuggestion } from '../db/dao/teacher-suggestion-dao';
```

新增：
```typescript
import {
  shouldTriggerTeacherForEditor,
  shouldTriggerTeacherForDiagnosis,
  persistTeacherSuggestion,
} from './chat-gates';
```

**保留**：`insertEditorObservation` import（R1 的写入逻辑仍在 chat-service.ts，不在本次抽取范围）；`TEACHER_GATE` import（sendMessage 内可能仍有引用，保留以防遗漏）。

#### 3.2 删除函数定义

删除行 94-128 的 `shouldTriggerTeacherForEditor` 和 `shouldTriggerTeacherForDiagnosis` 两个函数定义（已移到 chat-gates.ts）。

#### 3.3 替换 Editor 分支的 insertTeacherSuggestion 调用

将行 433-458 的：
```typescript
// P4-008 批 6a：Teacher 完成后，guide/train 档位且有 training_task 时写入 DB
// DB 写入失败不影响 Teacher 输出（降级 + DEV warn）
if (
  teacherResult &&
  (teacherResult.teaching_decision === 'guide' ||
    teacherResult.teaching_decision === 'train') &&
  teacherResult.training_task
) {
  try {
    await insertTeacherSuggestion({
      session_id: sessionId,
      message_id: messageId,
      source: 'editor',
      teaching_decision: teacherResult.teaching_decision,
      target_syndrome_id: teacherResult.training_task.target_syndrome_id ?? null,
      target_dimension: teacherResult.training_task.target_dimension ?? null,
      task_type: teacherResult.training_task.task_type,
      task_description: teacherResult.training_task.task_description,
      difficulty: teacherResult.training_task.difficulty,
      evaluation_criteria: teacherResult.training_task.evaluation_criteria,
    });
    if (__DEV__) console.log('[TeacherGate] suggestion 写入 DB');
  } catch (e) {
    if (__DEV__) console.warn('[TeacherGate] suggestion 写入 DB 失败', e);
  }
}
```

替换为：
```typescript
// R6：Teacher suggestion 写入抽到 chat-gates.ts，消除两分支重复
if (teacherResult) {
  await persistTeacherSuggestion(teacherResult, sessionId, messageId, 'editor');
}
```

#### 3.4 替换 Diagnosis 分支的 insertTeacherSuggestion 调用

将行 598-623 的相同代码块替换为：
```typescript
// R6：Teacher suggestion 写入抽到 chat-gates.ts，消除两分支重复
if (teacherResult) {
  await persistTeacherSuggestion(teacherResult, sessionId, messageId, 'diagnosis');
}
```

### 步骤 4：检查 chat-service.test.ts

**关键**：现有测试可能 mock 了 `../db/dao/teacher-suggestion-dao` 的 `insertTeacherSuggestion`。抽取后，调用点变为 `./chat-gates` 的 `persistTeacherSuggestion`，但 `persistTeacherSuggestion` 内部仍调用 `insertTeacherSuggestion`。

**两种处理方式**（执行对话需根据实际测试代码选择）：

**方式 A**（推荐）：保持现有 mock 不变。`persistTeacherSuggestion` 内部调用 `insertTeacherSuggestion`，jest mock 仍能拦截。测试验证行为（suggestion 写入 / 降级）而非实现。

**方式 B**：如果测试直接 mock 了 chat-service 的依赖路径，需调整 mock 路径为 `./chat-gates`。

**建议**：先用方式 A 跑测试，如果失败再用方式 B。

### 步骤 5：四闸验证

依次运行（用 npx.cmd）：
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/services/chat-gates.ts src/services/chat-service.ts src/services/chat-service.test.ts` — 0 problems
3. `npx.cmd jest src/services/chat-service.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 6：生成完成报告

逐项对照验收标准验证。

## 四、验收标准（R4+R5+R6）

### R5（导出 shouldTrigger*）
- [ ] chat-gates.ts 导出 `shouldTriggerTeacherForEditor`
- [ ] chat-gates.ts 导出 `shouldTriggerTeacherForDiagnosis`
- [ ] 函数行为完全不变（TEACHER_GATE.ENABLED 检查 / pronouncedCount / againstCount / hasL2Plus 逻辑）
- [ ] chat-service.ts 不再有这两个函数的定义（改为 import）

### R6（persistTeacherSuggestion 去重）
- [ ] chat-gates.ts 导出 `persistTeacherSuggestion`
- [ ] persistTeacherSuggestion 封装 guide/train 档位检查 + training_task 检查
- [ ] persistTeacherSuggestion 封装 insertTeacherSuggestion 调用 + 降级（DEV warn）
- [ ] persistTeacherSuggestion 返回 suggestionId（成功）或 null（失败/未写入）
- [ ] chat-service.ts Editor 分支调用 `persistTeacherSuggestion(teacherResult, sessionId, messageId, 'editor')`
- [ ] chat-service.ts Diagnosis 分支调用 `persistTeacherSuggestion(teacherResult, sessionId, messageId, 'diagnosis')`
- [ ] chat-service.ts 不再有 insertTeacherSuggestion 的直接调用

### R4（部分解决职责过载）
- [ ] chat-service.ts 行数减少（预期 782 → ~720）
- [ ] 不拆 context-builder（formatAttachedFilesContext / buildReferencesContext 留在 chat-service.ts）

### 四闸 + 零回归
- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含 chat-service.test.ts）
- [ ] 现有 1561 测试零回归

### 不变量
- [ ] Teacher 触发条件行为不变（pronounced/against 阈值 / L2+ / 症候数阈值）
- [ ] Teacher suggestion 写入行为不变（guide/train + training_task 才写入）
- [ ] 降级行为不变（DB 写入失败 → DEV warn + 不影响输出）
- [ ] 不修改 teacher-service.ts / teacher-validator.ts / teacher-suggestion-dao.ts / editor-observation-dao.ts / schema.ts / migrations.ts

## 五、关键约束（铁律）

1. **严格限制在 1 新 + 2 改文件清单范围内**
2. **不改业务逻辑**——纯函数抽取，行为完全不变
3. **不拆 context-builder**（R4 的另一半留待后续，保守策略）
4. **不改 sendMessage 主流程**（Editor 分支 / Diagnosis 分支 / Teacher 接入时序不变）
5. **不修改 DAO / schema / migrations / teacher-* / reviewer-* / editor-***
6. **不创建文档文件**（*.md），只改代码
7. **代码注释用中文**
8. **用 npx.cmd** 而非 npx
9. **persistTeacherSuggestion 的降级行为与原代码完全一致**（DEV warn + 不影响输出）
10. **保留 insertEditorObservation 在 chat-service.ts**（R1 的写入逻辑不在本次抽取范围）

## 六、主对话验收指令

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：对照文件清单，确认未超范围
3. **零回归验证**：现有 1561 测试全通过
4. **R5 验证**：chat-gates.ts 导出两个 shouldTrigger* 函数，chat-service.ts 改为 import
5. **R6 验证**：chat-gates.ts 导出 persistTeacherSuggestion，chat-service.ts 两分支调用点替换
6. **行为不变验证**：测试全通过（含 Teacher 路由测试的 5 个用例）
7. **行数验证**：chat-service.ts 行数减少

## 七、风险点

1. **测试 mock 路径**：如果 chat-service.test.ts 直接 mock 了 chat-service 的依赖路径，需调整。建议先保持现有 mock 跑测试，失败再调整。
2. **TEACHER_GATE import**：chat-service.ts 内可能仍有其他 TEACHER_GATE 引用（如 DEV log），保留 import 以防遗漏。
3. **TeacherResult 类型导入**：chat-gates.ts 需从 teacher-validator 导入 TeacherResult 类型，确认导出路径正确。

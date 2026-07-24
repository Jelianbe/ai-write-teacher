# P4-008 批 4：Teacher Agent 核心工程化

> 类型：关键任务（新建 7 文件 + 修改 2 文件）
> 机制：双对话执行（主对话设计+验收 / 执行对话实现）
> 前置：P4-007 批 1+2+3 已完成并验收（Reviewer + Editor + Diagnosis 三层架构已接入主流程）
> 设计文档：[teacher-agent-design.md](file:///d:/teacher/yuesheng-android/dev-docs/research/teacher-agent-design.md)

## 一、任务背景

Teacher Agent 是三层架构的第三层（Reviewer → Editor/Diagnosis → Teacher）。批 4 实现 Teacher 的核心工程化（skill + parser + validator + 测试 + 注册 + feature flag），**不接入主流程**（批 5 做），**不持久化**（持久化方案待用户决策，批 6 做）。

## 二、批 4 文件清单（严格限制）

### 新建（7 文件）

1. `src/assets/skills/teacher.ts` — Teacher skill（meta + content）
2. `src/services/teacher-validator.ts` — zod schema + 业务校验
3. `src/services/teacher-parser.ts` — 解析 `[YS_TEACHER]` JSON
4. `src/services/teacher-validator.test.ts` — 单元测试（≥ 15 用例）
5. `src/services/teacher-parser.test.ts` — 单元测试（≥ 10 用例）

### 修改（2 文件）

6. `src/assets/skills/index.ts` — 注册 teacher skill（import + SKILL_REGISTRY 条目）
7. `src/config/shared-constants.ts` — 新增 `TEACHER_GATE` 配置块

**不修改**：chat-service / reviewer-* / editor-* / diagnosis-* / schema.ts / migrations.ts / 其他文件

## 三、执行对话指令

### 步骤 1：只读审计（必做，不改代码）

读以下文件理解现状和模式：
- `src/assets/skills/reviewer.ts`（skill 模式参考：meta + content 结构）
- `src/assets/skills/editor-observation.ts`（reference group skill 参考）
- `src/services/reviewer-validator.ts`（zod schema + 业务校验模式）
- `src/services/reviewer-parser.ts`（parser 模式：纯函数、不 throw、无标记返回原文）
- `src/services/editor-parser.ts`（pending marker 模式）
- `src/services/reviewer-parser.test.ts`（测试模式参考）
- `src/services/reviewer-validator.test.ts`（测试模式参考）
- `src/assets/skills/index.ts`（SKILL_REGISTRY 注册位置）
- `src/config/shared-constants.ts` 行 380-393（REVIEWER_GATE 配置块模式）
- `dev-docs/research/teacher-agent-design.md`（设计文档，重点读第三、四章）

### 步骤 2：新建 src/assets/skills/teacher.ts

**meta**：
```typescript
export const meta: SkillMeta = {
  id: 'teacher',
  group: 'reference',  // 与 reviewer/editor-observation 同 group
  estimatedTokens: 1500,
  tokenPriority: 8,
  loadWhen: {
    phases: ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'],
    attitudes: ['doubao', 'yuesheng', 'sensei'],
  },
};
```

**content**（≤ 1500 tokens，包含以下内容）：

```
# SKILL: 教学决策（Teacher Decision）

> 定位: 三层架构第三层——教学决策
> 姿态: 教练，不是评判器——根据 Editor/Diagnosis 输出决定教学动作
> 触发: 代码层条件触发（不是默认动作）

## 一、核心姿态

- **诊断不是默认动作，教学也不是默认动作**——先判断是否需要教学
- **输入感知**：Editor observation（叙事层）或 Diagnosis syndromes（技术层）
- **教学决策四档**：encourage / guide / train / defer
- **不总是布置任务**：encourage/defer 不布置任务，只给自然语言反馈

## 二、教学决策四档

| decision | 触发条件 | training_task |
|---|---|---|
| encourage | Editor 观察 visibility 全 subtle + 无 against | 省略 |
| guide | Editor 观察 moderate + 部分 against | 必填 |
| train | Diagnosis 命中 L2+ 症候 | 必填 |
| defer | 文本太短/学员在 N0/状态不适合教学 | 省略 |

## 三、training_task 字段（仅 guide/train）

- target_syndrome_id：Diagnosis 分支填症候 ID（如 P003）；Editor 分支填 null
- target_dimension：Editor 分支填观察维度（如 character_agency）；Diagnosis 分支填 null
- task_type：rewrite（重写）/ analyze（分析）/ compare（对比）/ generate（生成）
- task_description：具体任务描述（一句话，可执行）
- difficulty：easy / medium / hard
- evaluation_criteria：评估标准数组（供下一轮训练评估用）

## 四、四类训练任务说明

- rewrite：让学员重写指定片段（针对 L2+ 技术问题）
- analyze：让学员分析范例文本（建立认知）
- compare：让学员对比好差写法（建立鉴别力）
- generate：让学员生成新片段（应用能力）

## 五、自然语言反馈规范

- 含态度档位话术（doubao 温和 / yuesheng 锐利 / sensei 严格）
- 不暴露症候 ID（P003 等）
- 不使用判决词（"应该"/"必须"/"重写"等）
- 先肯定优点，再提改进点（encourage 档位尤其重要）

## 六、输出格式（JSON，包裹在 [YS_TEACHER] 标签内）

[YS_TEACHER]
{
  "teaching_decision": "encourage | guide | train | defer",
  "teaching_reason": "为什么选这个教学动作",
  "natural_language": "给学员的自然语言反馈",
  "training_task": {
    "target_syndrome_id": "P003 | null",
    "target_dimension": "character_agency | null",
    "task_type": "rewrite | analyze | compare | generate",
    "task_description": "具体任务描述",
    "difficulty": "easy | medium | hard",
    "evaluation_criteria": ["评估标准1", "评估标准2"]
  }
}
[/YS_TEACHER]

注：encourage/defer 时 training_task 整个字段省略。
```

### 步骤 3：新建 src/services/teacher-validator.ts

参考 reviewer-validator.ts 模式。导出：

```typescript
// 常量
export const TEACHING_DECISIONS = ['encourage', 'guide', 'train', 'defer'] as const;
export type TeachingDecision = (typeof TEACHING_DECISIONS)[number];

export const TASK_TYPES = ['rewrite', 'analyze', 'compare', 'generate'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const DIFFICULTY_LEVELS = ['easy', 'medium', 'hard'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const TEACHER_DIMENSIONS = [
  'character_agency', 'character_depth', 'pacing_control',
  'conflict_dynamics', 'narrative_turn', 'theme_expression',
  'plot_mechanics', 'world_consistency', 'dialogue_dynamics',
] as const;  // 复用 editor-validator 的维度列表

// TrainingTaskSchema（可选字段）
const TrainingTaskSchema = z.object({
  target_syndrome_id: z.string().nullable().optional(),
  target_dimension: z.enum(TEACHER_DIMENSIONS).nullable().optional(),
  task_type: z.enum(TASK_TYPES),
  task_description: z.string().min(1),
  difficulty: z.enum(DIFFICULTY_LEVELS),
  evaluation_criteria: z.array(z.string().min(1)),
}).optional();

// TeacherSchema
const TeacherSchema = z.object({
  teaching_decision: z.enum(TEACHING_DECISIONS),
  teaching_reason: z.string().min(1),
  natural_language: z.string().min(1),
  training_task: TrainingTaskSchema,
});

// 业务一致性校验：
// - encourage/defer 时 training_task 应为 undefined（或 null）
// - guide/train 时 training_task 必填且 task_type/task_description/difficulty/evaluation_criteria 非空
// - natural_language 不含症候 ID（P0xx）和判决词（应该/必须/重写等）

// 导出接口
export interface TeacherResult {
  teaching_decision: TeachingDecision;
  teaching_reason: string;
  natural_language: string;
  training_task?: {
    target_syndrome_id?: string | null;
    target_dimension?: typeof TEACHER_DIMENSIONS[number] | null;
    task_type: TaskType;
    task_description: string;
    difficulty: DifficultyLevel;
    evaluation_criteria: string[];
  };
}

// 导出函数
export function validateTeacherSchema(data: unknown): { valid: boolean; errors: ...; data?: TeacherResult };
export function validateTeacherOutput(data: unknown): { valid: boolean; errors: ...; data?: TeacherResult };
export function formatTeacherErrors(result: ...): string;
```

**业务校验规则**（参考 reviewer-validator 的业务一致性检查）：
1. schema 基础校验（zod）
2. teaching_decision 与 training_task 一致性：
   - encourage/defer + training_task 存在 → 校验失败（warning，不阻塞）
   - guide/train + training_task 缺失 → 校验失败（error，阻塞）
3. natural_language 判决词检测（参考 editor-validator 的 DANGEROUS_WORDS，但 Teacher 的判决词列表可能不同——用"应该/必须/务必/重写"等）
4. natural_language 症候 ID 泄漏检测（P0xx 正则）

### 步骤 4：新建 src/services/teacher-parser.ts

参考 reviewer-parser.ts / editor-parser.ts 模式。导出：

```typescript
import { validateTeacherOutput } from './teacher-validator';
import type { TeacherResult } from './teacher-validator';

export const TEACHER_START = '[YS_TEACHER]';
export const TEACHER_END = '[YS_TEACHER]';

export interface TeacherParseResult {
  displayContent: string;
  teacher: TeacherResult | null;
}

// 纯函数，不 throw
export function parseTeacherDecision(rawText: string): TeacherParseResult {
  // 无标记 → displayContent = 原文, teacher = null
  // 标记不完整/JSON 不合法/校验失败 → 降级 + DEV warn
  // 含 markdown 代码块容错（参考 editor-parser）
}

// 流式拦截
export function getTeacherPendingMarkerPrefix(fullContent: string): number {
  // 返回匹配的分隔符前缀长度（参考 editor-parser 的 getEditorPendingMarkerPrefix）
}
```

### 步骤 5：新建 src/services/teacher-validator.test.ts（≥ 15 用例）

覆盖：
- validateTeacherSchema（8 用例）：
  - 有效对象
  - teaching_decision 无效
  - teaching_reason 空
  - natural_language 空
  - training_task 在 encourage 时存在（一致性 warning）
  - training_task 在 train 时缺失（一致性 error）
  - task_type 无效
  - difficulty 无效
- validateTeacherOutput（4 用例）：
  - 全有效
  - schema 无效
  - 一致性 error
  - natural_language 含症候 ID
- formatTeacherErrors（3 用例）：
  - 全通过返回空
  - schema 错误格式化
  - 一致性错误格式化

### 步骤 6：新建 src/services/teacher-parser.test.ts（≥ 10 用例）

参考 editor-parser.test.ts 模式。覆盖：
- 无标记返回原文
- 有效解析
- markdown 代码块包裹
- 缺结束标记
- JSON 无效
- 字段不足（schema 校验失败）
- 多标记块
- pending marker（部分前缀）
- 空字符串
- 多字节内容前缀

### 步骤 7：修改 src/assets/skills/index.ts

- 在 import 区（行 71 附近）加：`import { meta as teacherMeta, content as teacherContent } from './teacher';`
- 在 SKILL_REGISTRY（行 109 附近）加：`'teacher': { meta: teacherMeta, content: teacherContent },`

### 步骤 8：修改 src/config/shared-constants.ts

在 REVIEWER_GATE 配置块后（行 393 附近）新增：

```typescript
// ════════════════════════════════════════════════════════════
// ── Teacher 门控配置（chat-service 批 5 MVP） ──
// ════════════════════════════════════════════════════════════

export const TEACHER_GATE = {
  /** 是否启用 Teacher 门控（默认 false，确保零回归） */
  ENABLED: false,
  /** Teacher 阶段温度（低，求稳定） */
  TEACHER_TEMPERATURE: 0.2,
  /** Teacher 输出 token 上限 */
  TEACHER_MAX_TOKENS: 1500,
  /** Editor 分支触发：pronounced visibility 观察数阈值 */
  EDITOR_PRONOUNCED_THRESHOLD: 1,
  /** Editor 分支触发：against alignment 观察数阈值 */
  EDITOR_AGAINST_THRESHOLD: 2,
  /** Diagnosis 分支触发：症候总数阈值 */
  DIAGNOSIS_SYNDROME_COUNT_THRESHOLD: 3,
} as const;
```

### 步骤 9：四闸验证

依次运行（用 npx.cmd 而非 npx，PowerShell 兼容）：
1. `npx.cmd tsc --noEmit` — 0 errors
2. `npx.cmd eslint src/assets/skills/teacher.ts src/services/teacher-validator.ts src/services/teacher-parser.ts src/services/teacher-validator.test.ts src/services/teacher-parser.test.ts src/assets/skills/index.ts src/config/shared-constants.ts` — 0 problems
3. `npx.cmd jest src/services/teacher-validator.test.ts src/services/teacher-parser.test.ts --silent` — 全通过
4. `npx.cmd jest --silent` — 全量全通过（零回归）

### 步骤 10：生成完成报告

逐项对照验收标准验证。

## 四、验收标准（批 4）

- [ ] tsc 0 errors
- [ ] ESLint 0 problems
- [ ] Jest 全通过（含新增 teacher 测试）
- [ ] teacher skill content token 数 ≤ 1500
- [ ] teacher-parser 测试 ≥ 10 用例
- [ ] teacher-validator 测试 ≥ 15 用例
- [ ] 现有 1425+ 测试零回归
- [ ] TEACHER_GATE.ENABLED 默认 false
- [ ] teacher skill 注册到 SKILL_REGISTRY
- [ ] teacher-validator 含业务一致性校验（teaching_decision 与 training_task 一致性）
- [ ] teacher-validator 含 natural_language 判决词检测
- [ ] teacher-validator 含 natural_language 症候 ID 泄漏检测
- [ ] teacher-parser 纯函数不 throw
- [ ] teacher-parser 含 markdown 代码块容错
- [ ] teacher-parser 含 pending marker（getTeacherPendingMarkerPrefix）
- [ ] 不修改 chat-service / reviewer-* / editor-* / diagnosis-* / schema.ts / migrations.ts

## 五、关键约束（铁律）

1. **严格限制在批 4 文件清单范围内**，不修改其他文件
2. **不接入 chat-service**（批 5 做）
3. **不做 DB schema 变更**（持久化方案待用户决策，批 6 做）
4. **不动现有 skills 文件内容**（只新建 teacher.ts，不改其他 skills）
5. **TEACHER_GATE.ENABLED 默认 false**（零回归保证）
6. **teacher skill group = 'reference'**（与 reviewer/editor-observation 一致）
7. **不创建文档文件**（*.md），只改代码
8. **代码注释用中文**
9. **用 npx.cmd 而非 npx**（PowerShell 兼容）
10. **parser 遵循 diagnosis-parser/editor-parser/reviewer-parser 模式**：纯函数、不 throw、无标记返回原文、解析失败降级 + DEV warn

## 六、主对话验收指令

1. **四闸验证**：tsc / ESLint / Jest / 文档同步
2. **真源对照**：对照批 4 文件清单，确认未超范围
3. **零回归验证**：现有 1425+ 测试全通过
4. **TEACHER_GATE.ENABLED = false 验证**：默认关闭
5. **teacher skill 注册验证**：SKILL_REGISTRY 含 'teacher' 条目
6. **业务校验验证**：teacher-validator 含 teaching_decision 与 training_task 一致性校验
7. **测试覆盖验证**：parser ≥ 10 用例，validator ≥ 15 用例
8. **生成验收报告**：逐项确认验收标准

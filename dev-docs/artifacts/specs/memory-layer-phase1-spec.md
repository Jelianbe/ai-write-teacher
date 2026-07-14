# Spec: 记忆层 Phase 1 — 跨会话画像计算与 Prompt 注入

## 元信息
- 日期：2026-07-13
- 架构方案：两阶段演进（Phase 1 轻量直查 → Phase 2 服务类升格）
- 关联架构：五层架构 - 记忆层
- 优先级：P0

## 设计依据

### 现状（记忆层 20%）

| 已有 | 缺口 |
|------|------|
| `diagnosis_results` 表已完整写入（每轮诊断落库） | 跨会话症候聚合从未做 |
| `active_problem` 表维护当前会话活跃症候 | 能力等级（proficiency）从未推断 |
| `attitude_preference` 已写入 student_model | 画像从未注入 system prompt |
| `student_model` 表骨架存在（teaching_history 字段空） | AI 对"这个学员是谁"一无所知 |
| `messages` 表完整（含 role='user' 的学员消息） | 无任何跨会话学员感知机制 |

### 核心问题

AI 每次对话都是"失忆"状态。即使某学员 P001 已被诊断 5 次，AI 仍会像第一次见到一样重新诊断。这不是 AI 的能力问题，而是系统从未把诊断历史聚合后告诉 AI。

### 开源参考

- **Mem0**：三层记忆作用域（User-level / Session-level / Temporary）+ LLM 提取事实链路
- **DeepTutor**：LearningProgress 画像模型（mastery_levels + error_records + review_queue）
- **参考项目 StudentModelService**：getSyndromeProfile() + inferProficiency() + toPromptText()
- **PersonaTree MemListener**：四原子操作（ADD/UPDATE/DELETE/NO_OP）

### 设计决策

采用**轻量直查**（方案 A），无状态、无缓存、无新服务类：

- 不引入向量数据库（症候体系是枚举型，不需要语义检索）
- 不建新表（现有 diagnosis_results 表足够）
- 不维护内存缓存（数据量小，SQLite 查询 < 5ms）
- 不做缓存失效机制（当前不需要，Phase 2 再优化）

## 第一阶段范围（Phase 1）

### 新增产出物

```
src/
├── services/
│   └── student-profile.ts          ← 新建：画像计算纯函数
└── types/
    └── profile.ts                  ← 新建：画像相关类型定义
```

**不修改**的文件：
- `chat-service.ts` — 仅在 buildSystemPrompt 后追加一段"画像上下文"
- `diagnosis-dao.ts` — 新增一个 getAllDiagnoses 查询函数
- `skill-dispatcher.ts` — 无变更

### 核心数据流

```
[用户发送消息]
       ↓
buildSystemPrompt()          → skills 拼接
       ↓
buildStudentContext()        ← 新函数：计算画像
  ├─ getAllDiagnoses(sessionId?)   → 查 diagnosis_results 表
  ├─ computeSyndromeProfile()      → 跨会话症候聚合
  ├─ inferProficiency()            → 能力等级推断
  └─ formatProfileText()           → 格式化 Prompt 文本
       ↓
[画像文本注入 system prompt]
       ↓
listActiveProblems()         → 症候锁定注入（已有逻辑）
       ↓
streamChat()                 → 发给 LLM
```

### 计算方法

#### 1. 跨会话症候聚合（核心算法）

```
输入：所有 diagnosis_results 行（按时间正序）
        │
每组：按 syndrome_id GROUP BY
        │
输出：SyndromeProfile（每个症候的完整生命周期）
  ├─ occurrenceCount: number     出现次数
  ├─ severityHistory: Severity[]  历史严重度列表（按时间）
  ├─ latestSeverity: Severity     最近一次严重度
  ├─ trend: Trend                 改善/恶化/稳定/未知
  ├─ lastSeenAt: number           最后诊断时间戳
  └─ sessionCount: number         涉及几个不同会话
```

**趋势算法**：
```
severityHistory = [L2, L2, L1, L1]  → 'improving'（最后两段较前两段下降）
severityHistory = [L1, L1, L2, L3]  → 'worsening'（最后两段较前两段上升）
其余                                            → 'stable'
只有一个数据点                                 → 'unknown'

具体：取倒数 2 段均值 vs 倒数 3-4 段均值
severityToNumber: L3=3, L2=2, L1=1
```

#### 2. 能力等级推断

```
所有症候的历史严重度扁平化后：

L3 >= 3 次            → 'beginner'    （多个严重问题）
L2 >= 5 次            → 'beginner'    （多次出现中等问题）
最近 5 次全是 L1      → 'advanced'    （问题改善到轻微）
其他                  → 'intermediate'

confidence 随数据量增长：
- 总诊断次数 = 0 → confidence = 0
- 总诊断次数 < 3 → confidence = 0.4
- 3 <= 次数 < 10 → confidence = 0.7
- 次数 >= 10     → confidence = 0.9
```

#### 3. 严重度权重排序（聚焦建议）

```
严重度权重：L3=3, L2=2, L1=1
频次权重：occurrenceCount × 1.5
趋势权重：worsening=+2, improving=-1

综合分 = 严重度权重 × 3 + 频次权重 + 趋势权重

取 top 2 作为"建议聚焦"
```

### Prompt 注入格式

```text
# 学员画像（跨会话上下文，内部使用，不可对用户暴露编号）

- 用户画像：中级写手（confidence: 0.7）
- 反复出现的问题：情节推进力薄弱、角色工具化（跨 3 次对话）
- 正在改善：情绪标签化（L2→L1）
- 需要关注：描写空洞化（最近有恶化趋势）
- 建议聚焦：情节推进力薄弱、描写空洞化
```

注：内部编号格式（如 `- P001（L2×5，趋势恶化）`）通过 system prompt 隐式传递给 AI，不直接暴露给用户画面，遵守 V-03 合规原则。

### 注入时机

在 `chat-service.ts` 的 `sendMessage()` 函数中：
```
现有流程：
1. addMessage（用户消息）
2. listMessages（获取历史）
3. buildSystemPrompt（拼接 skills）
4. listActiveProblems（症候锁定注入）
5. streamChat（调用 LLM）

新流程：
1. addMessage（用户消息）
2. listMessages（获取历史）
3. buildSystemPrompt（拼接 skills）
   ↓
3.1 buildStudentContext（计算画像并注入） ← 新增
   ↓
4. listActiveProblems（症候锁定注入）
5. streamChat（调用 LLM）
```

注入位置在 skills 之后、症候锁定之前，因为画像提供的是"这个学员是谁"的长期信息，症候锁定提供的是"当前会话正在处理什么"的短期信息。

## 明确不做（Phase 1 Out of Scope）

| 事项 | 理由 | 计划 |
|------|------|------|
| 认知风格推断（cognitive_style） | 需要分析 messages 内容，当前 Prompt 信号不够 | Phase 2 |
| 训练成熟度评估（training_maturity） | 训练层尚未实现，无数据源 | Phase 2 |
| 停滞检测（stagnation） | 需要多会话训练数据积累 | Phase 2 |
| 教学历史写入（teaching_history） | 触发时机不明，当前无写入方 | Phase 2 |
| 缓存机制 | 数据量小，SQLite 查询 < 5ms | Phase 2 |
| 服务类升格 | 纯函数够用 | Phase 2 |
| 向量化存储 | 症候体系是枚举型，不需要语义检索 | Phase 2 |
| 画像 UI 展示 | 展示层尚未规划画像可视化 | P1 展示层 |

## 技术约束

- TypeScript 纯函数 + expo-sqlite 查询（同现有技术栈）
- 不引入新依赖（无 lodash、无向量库）
- `getAllDiagnoses(sessionId?)` 使用现有 diagnosis_results 表
- 数据调用关系：student-profile.ts → diagnosis-dao.ts（新增 getAllDiagnoses 查询）
- 同现有 `formatActiveProblems()` 风格一致（纯文本拼接，不创建 UI 组件）

## 类型定义

```typescript
// src/types/profile.ts

export type Severity = 'L1' | 'L2' | 'L3';
export type Trend = 'improving' | 'worsening' | 'stable' | 'unknown';
export type ProficiencyLevel = 'beginner' | 'intermediate' | 'advanced';

export interface SyndromeAggregation {
  syndromeId: string;
  syndromeName: string;
  occurrenceCount: number;
  severityHistory: Severity[];
  latestSeverity: Severity;
  trend: Trend;
  lastSeenAt: number;
  sessionCount: number;
}

export interface StudentProfile {
  proficiency: ProficiencyLevel;
  confidence: number;
  syndromeProfile: Record<string, SyndromeAggregation>;
  totalSessions: number;
}

export interface ProfileTextResult {
  text: string;
  profile: StudentProfile;
}
```

## 验收标准（DoD）

1. **跨会话聚合**：同一症候在不同会话中被诊断后，聚合结果正确反映历史演变
2. **趋势计算**：severityHistory = [L2, L2, L1, L1] → 'improving'；[L1, L1, L2, L3] → 'worsening'
3. **能力等级**：L3×3 → beginner；最近 5 次 L1 → advanced；其余 → intermediate
4. **Prompt 注入**：buildStudentContext() 的输出被成功拼接到 system prompt 中
5. **无运行时错误**：空数据集不崩溃（返回"暂无诊断数据"）
6. **tts 编译通过**：`tsc --noEmit` 零错误

## 关联文件

- 五层架构：[architecture/five-layer-architecture.md](file:///d:/teacher/yuesheng-android/dev-docs/architecture/five-layer-architecture.md)
- 开源研究：[artifacts/research/open-source-research.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/research/open-source-research.md)
- 参考项目 StudentModelService：[student-model-service.ts](file:///D:/ai-teacher/yuesheng-writing-coach/src/main/domains/02-prescription/student/student-model-service.ts)
- 聊天核心：[services/chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)
- 诊断 DAO：[db/dao/diagnosis-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/diagnosis-dao.ts)
- DB Schema：[db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)
- Skill 调度：[services/skill-dispatcher.ts](file:///d:/teacher/yuesheng-android/src/services/skill-dispatcher.ts)
- 类型定义：[types/db.ts](file:///d:/teacher/yuesheng-android/src/types/db.ts)

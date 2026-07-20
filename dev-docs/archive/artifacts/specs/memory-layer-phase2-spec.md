# Spec: 记忆层 Phase 2 — 认知风格、停滞检测、教学历史写入

## 元信息
- 日期：2026-07-13
- 基础：Phase 1（跨会话症候聚合 + 能力等级 + Prompt 注入）
- 关联架构：五层架构 - 记忆层
- 优先级：P1

## 设计依据

### 现状（Phase 1 之后）

| 已有 | 本次扩展 |
|------|---------|
| 跨会话症候聚合 → syndromeProfile | 认知风格推断（从 messages 表） |
| 能力等级（proficiency） | 停滞检测（从 severityHistory） |
| 画像注入 system prompt | 教学历史写入（appendTeachingHistory） |
| 趋势计算（improving/worsening/stable/unknown） | 以上三种信息聚合到更丰富的 Prompt |

### 为何是这三个方向一起做

三者互不依赖，各自独立计算，但在输出层汇聚到同一段 `formatProfileText()` 中：

```
formatProfileText() 输出：
  ├─ 基础画像（Phase 1）     ← 已有
  ├─ 认知风格（Phase 2.1）   ← 新增
  ├─ 反复出现（Phase 1）     ← 已有
  ├─ 停滞预警（Phase 2.2）   ← 新增
  ├─ 改善/恶化（Phase 1）    ← 已有
  └─ 建议聚焦（Phase 1）     ← 已有
```

### 技术约束

- 全部在现有文件范围内扩展（不新建文件）
- 数据源均来自已有表（messages / diagnosis_results / student_model）
- 新增类型放到 `profile.ts` 已有文件中
- 新增函数放到 `student-profile.ts` 已有文件中
- `tsc --noEmit` 零错误

---

## 扩展一：认知风格推断

### 问题

不同学员的写作思维方式不同。有的学员关注"逻辑""结构""规则"，有的关注"感觉""氛围""共鸣"。如果 AI 能知道学员的认知风格，教学方式和话术选择可以更精准。

### 数据源

`messages` 表已有全部 `role='user'` 的消息内容。消息按时间升序排列，跨会话可用。

### 计算方式

分层关键词匹配 + 频次加权：

| 风格 | 判据 | 分析型关键词 | 直觉型关键词 |
|------|------|------------|------------|
| **analytical** | 分析型关键词频次 > 直觉型 2 倍以上 | 逻辑、结构、因果、框架、规则、分析、合理、层次、关系、对比 | — |
| **intuitive** | 直觉型关键词频次 > 分析型 2 倍以上 | — | 感觉、体会、画面、共鸣、氛围、情绪、感染、代入、氛围、味道 |
| **mixed** | 两种关键词频次接近，或数据不足 | — | — |

置信度随消息总量增长：
- 消息 < 3 条 → confidence < 0.4（倾向于 mixed）
- 3-10 条 → 0.5-0.7
- > 10 条 → 0.7-0.9

### 注入格式

```
- 用户画像：中级写手，直觉型思维（confidence: 0.7）
```

---

## 扩展二：停滞检测

### 问题

学员在连续多次诊断后可能陷入"平台期"——同样的问题反复出现，严重度没有改善。AI 需要感知到这一点并调整教学策略。

### 数据源

Phase 1 已有的 `severityHistory`（按症候分组的历史严重度列表）+ `diagnosis_results` 表的诊断次数。

### 停滞条件

全部条件同时满足：
1. 总会话数 >= 3（至少有 3 次以上的诊断对话）
2. 总诊断次数 >= 5（数据量足够）
3. 最近 2 次诊断的严重度均值 >= 前 2 次诊断的严重度均值（无改善）
4. 不存在任何 trend='improving' 的症候（no improvement anywhere）

### 注入格式

```
- 停滞预警：连续 2 次对话无明显改善，建议调整教学方式
```

---

## 扩展三：教学历史写入

### 问题

`appendTeachingHistory()` 已在 DAO 层定义，但从未被任何调用方触发。`student_model.teaching_history` 字段恒为空 JSON 数组。

### 触发时机

在 `chat-service.ts` 的 `sendMessage()` 中，`commitDiagnosis` 成功后追加一条结构化记录。

### 记录格式

```typescript
{
  type: 'diagnosis',
  syndromes: ['P001', 'P003'],      // 本次诊断的症候 ID 列表
  maxSeverity: 'L2',                 // 本次诊断的最高严重度
  timestamp: 1712345678,             // unix 秒
  sessionId: 'session-uuid-xxx',     // 当前会话 ID
}
```

### 容错

- 写入失败不影响主流程（catch + DEV warn）
- `appendTeachingHistory` 内部有 FIFO 200 条截断保护

---

## Prompt 注入输出（Phase 2 完整版）

```text
# 学员画像（跨会话上下文，内部使用，不可对用户暴露编号）

- 用户画像：中级写手，分析型思维（confidence: 0.7）
- 反复出现的问题：情节推进力薄弱、角色工具化（跨 3 次对话）
- 正在改善：情绪标签化（L2→L1）
- 需要关注：描写空洞化（最近有恶化趋势）
- 停滞预警：连续 2 次对话无明显改善，建议调整教学方式
- 建议聚焦：情节推进力薄弱、描写空洞化
```

---

## 类型变更

```typescript
// 在 profile.ts 中新增

export type CognitiveStyle = 'analytical' | 'intuitive' | 'mixed';

// StudentProfile 中新增字段
export interface StudentProfile {
  proficiency: ProficiencyLevel;
  confidence: number;
  cognitiveStyle?: { style: CognitiveStyle; confidence: number };  // ← 新增
  syndromeProfile: Record<string, SyndromeAggregation>;
  totalSessions: number;
}
```

## 验收标准

1. **认知风格**：用户消息含"逻辑""结构"等词 3 次以上 → analytical；含"感觉""共鸣"等词 3 次以上 → intuitive；混合 → mixed
2. **停滞检测**：3 会话 + 5 诊断 + 无改善症候 → 触发停滞预警
3. **教学历史写入**：诊断完成后 student_model.teaching_history 有内容
4. **tsc**：零错误
5. **空数据不崩溃**：新用户无消息 → 不触发认知风格推断，不崩溃

## 关联文件

- Phase 1 规范：[specs/memory-layer-phase1-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/memory-layer-phase1-spec.md)
- 类型定义：[types/profile.ts](file:///d:/teacher/yuesheng-android/src/types/profile.ts)
- 画像服务：[services/student-profile.ts](file:///d:/teacher/yuesheng-android/src/services/student-profile.ts)
- 聊天核心：[services/chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)
- 学生模型 DAO：[db/dao/student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts)
- DB Schema：[db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)（messages 表）

# 记忆层 Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现跨会话症候画像计算与 Prompt 注入，让 AI 第一次知道"这个学员是谁"

**Architecture:** 轻量直查方案。新增类型定义（profile.ts）+ 纯函数服务（student-profile.ts）+ DAO 查询扩展（getAllDiagnoses）。chat-service.ts 最小侵入——在症候锁定注入前追加一行 buildStudentContext() 调用。无缓存、无状态、无新依赖。

**Tech Stack:** TypeScript + expo-sqlite（纯函数 + DAO 查询，零新依赖）

**关联 Spec:** [memory-layer-phase1-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/memory-layer-phase1-spec.md)

---

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | `src/types/profile.ts` | SyndromeAggregation、StudentProfile、ProfileTextResult 等类型 |
| 修改 | `src/db/dao/diagnosis-dao.ts` | 新增 `getAllDiagnoses()` 跨会话全量查询函数 |
| 新建 | `src/services/student-profile.ts` | `buildStudentContext()` 纯函数，含聚合/趋势/等级/权重四大计算 |
| 修改 | `src/services/chat-service.ts` | 在症候锁定前追加一行 `buildStudentContext()` 调用 |

---

### 任务 1: 定义画像类型（profile.ts）

**文件:** 新建 `src/types/profile.ts`

```
src/
└── types/
    └── profile.ts    ← 新建
```

- [ ] **步骤 1: 创建 profile.ts**

```typescript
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

验证：`tsc --noEmit` 通过且无红色波浪线

- [ ] **步骤 2: 提交**

```
git add src/types/profile.ts
git commit -m "feat(memory): add profile type definitions for cross-session aggregation"
```

---

### 任务 2: 扩展 DAO — getAllDiagnoses()

**文件:** 修改 `src/db/dao/diagnosis-dao.ts`

在文件末尾（`listActiveProblems` 之后、`export` 之前）添加新函数。

- [ ] **步骤 1: 新增 getAllDiagnoses 函数**

在 `diagnosis-dao.ts` 末尾添加（`export async function listActiveProblems` 之后）：

```typescript
/** 扁平化症候条目（供跨会话画像聚合使用） */
export interface SyndromeFlatEntry {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  timestamp: number;
  sessionId: string;
}

/** 获取所有诊断记录的扁平化症候列表（跨所有会话）。不传 sessionId 则全量 */
export async function getAllDiagnoses(sessionId?: string): Promise<SyndromeFlatEntry[]> {
  const db = await getDb();
  const rows = sessionId
    ? await db.getAllAsync<Pick<DiagnosisRow, 'syndromes' | 'session_id' | 'timestamp'>>(
        `SELECT syndromes, session_id, timestamp FROM diagnosis_results WHERE session_id = ? ORDER BY timestamp ASC`,
        [sessionId],
      )
    : await db.getAllAsync<Pick<DiagnosisRow, 'syndromes' | 'session_id' | 'timestamp'>>(
        `SELECT syndromes, session_id, timestamp FROM diagnosis_results ORDER BY timestamp ASC`,
      );

  const result: SyndromeFlatEntry[] = [];
  for (const row of rows) {
    let syndromes: Syndrome[] = [];
    try {
      syndromes = JSON.parse(row.syndromes);
      if (!Array.isArray(syndromes)) syndromes = [];
    } catch {
      continue;
    }
    for (const s of syndromes) {
      result.push({
        syndromeId: s.syndrome_id,
        syndromeName: s.name,
        severity: s.severity,
        timestamp: row.timestamp,
        sessionId: row.session_id,
      });
    }
  }
  return result;
}
```

需在文件顶部导入 `DiagnosisRow` type（已有 `import type { TeachingPhase, Severity, DiagnosisRow } from '../../types/db';`）——验证 `Severity` 和 `DiagnosisRow` 已在导入中。

需确认 `getDb`、`uuid`、`nowSec`、`stringifyJson` 已在文件顶部导入（`import { getDb, uuid, nowSec, stringifyJson } from '../index';`）。

需在文件顶部添加 Syndrome 导入：
```typescript
import type { Syndrome } from '../../types/db';
```

- [ ] **步骤 2: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 3: 提交**

```
git add src/db/dao/diagnosis-dao.ts
git commit -m "feat(memory): add getAllDiagnoses for cross-session profile aggregation"
```

---

### 任务 3: 实现画像计算服务（student-profile.ts）

**文件:** 新建 `src/services/student-profile.ts`

```
src/
└── services/
    └── student-profile.ts    ← 新建
```

依赖：任务 1 的类型定义 + 任务 2 的 `getAllDiagnoses` + `SyndromeFlatEntry`

- [ ] **步骤 1: 创建 student-profile.ts**（核心逻辑约 120 行）

```typescript
import { getAllDiagnoses, type SyndromeFlatEntry } from '../db/dao/diagnosis-dao';
import type { Severity, Trend, ProficiencyLevel, SyndromeAggregation, StudentProfile, ProfileTextResult } from '../types/profile';

/** Severity → number 映射（L3=3, L2=2, L1=1） */
function severityToNumber(s: Severity): number {
  switch (s) {
    case 'L3': return 3;
    case 'L2': return 2;
    case 'L1': return 1;
  }
}

/**
 * 从扁平化症候条目聚合为 SyndromeProfile。
 * 每组按 syndromeId GROUP BY，计算：
 * - occurrenceCount: 总出现次数
 * - severityHistory: 按时间正序的严重度列表
 * - latestSeverity: 最后一次严重度
 * - trend: 改善/恶化/稳定/未知
 * - lastSeenAt: 最后时间戳
 * - sessionCount: 涉及的不同会话数
 */
function computeSyndromeProfile(entries: SyndromeFlatEntry[]): Record<string, SyndromeAggregation> {
  const grouped: Record<string, {
    name: string;
    severities: Severity[];
    lastSeen: number;
    sessionIds: Set<string>;
  }> = {};

  for (const e of entries) {
    if (!grouped[e.syndromeId]) {
      grouped[e.syndromeId] = {
        name: e.syndromeName,
        severities: [],
        lastSeen: 0,
        sessionIds: new Set(),
      };
    }
    grouped[e.syndromeId].severities.push(e.severity);
    grouped[e.syndromeId].lastSeen = Math.max(grouped[e.syndromeId].lastSeen, e.timestamp);
    grouped[e.syndromeId].sessionIds.add(e.sessionId);
  }

  const result: Record<string, SyndromeAggregation> = {};
  for (const [id, g] of Object.entries(grouped)) {
    result[id] = {
      syndromeId: id,
      syndromeName: g.name,
      occurrenceCount: g.severities.length,
      severityHistory: g.severities,
      latestSeverity: g.severities[g.severities.length - 1],
      trend: computeTrend(g.severities),
      lastSeenAt: g.lastSeen,
      sessionCount: g.sessionIds.size,
    };
  }
  return result;
}

/**
 * 趋势算法：
 * - 取倒数 2 段均值 vs 倒数 3-4 段均值
 * - 如果只有 1 个数据点 → unknown
 * - 如果只有 2-3 个数据点 → stable
 * - 如果后两段 < 前两段 → improving
 * - 如果后两段 > 前两段 → worsening
 * - 否则 → stable
 */
function computeTrend(history: Severity[]): Trend {
  if (history.length < 2) return 'unknown';
  if (history.length < 4) return 'stable';

  const recent = history.slice(-2);
  const earlier = history.slice(-4, -2);
  const recentAvg = (severityToNumber(recent[0]) + severityToNumber(recent[1])) / 2;
  const earlierAvg = (severityToNumber(earlier[0]) + severityToNumber(earlier[1])) / 2;

  if (recentAvg < earlierAvg) return 'improving';
  if (recentAvg > earlierAvg) return 'worsening';
  return 'stable';
}

/**
 * 能力等级推断：
 * - L3 >= 3 次 → beginner（多个严重问题）
 * - L2 >= 5 次 → beginner（多次中等问题）
 * - 最近 5 次全是 L1 → advanced
 * - 否则 → intermediate
 *
 * confidence 随数据量增长：
 * - 0 次 → 0
 * - < 3 次 → 0.4
 * - < 10 次 → 0.7
 * - >= 10 次 → 0.9
 */
function inferProficiency(history: Severity[]): { level: ProficiencyLevel; confidence: number } {
  const total = history.length;

  if (total === 0) return { level: 'beginner', confidence: 0 };

  const l3Count = history.filter(s => s === 'L3').length;
  const l2Count = history.filter(s => s === 'L2').length;

  if (l3Count >= 3) return { level: 'beginner', confidence: Math.min(0.9, 0.4 + l3Count / total) };
  if (l2Count >= 5) return { level: 'beginner', confidence: Math.min(0.8, 0.3 + l2Count / total) };

  const recent5 = history.slice(-5);
  if (recent5.length >= 3 && recent5.every(s => s === 'L1')) {
    return { level: 'advanced', confidence: 0.8 };
  }

  let confidence = 0;
  if (total < 3) confidence = 0.4;
  else if (total < 10) confidence = 0.7;
  else confidence = 0.9;

  return { level: 'intermediate', confidence };
}

/**
 * 严重度权重排序（聚焦建议）：
 * 严重度权重：L3=3, L2=2, L1=1
 * 频次权重：occurrenceCount × 1.5
 * 趋势权重：worsening=+2, improving=-1
 * 综合分 = 严重度权重 × 3 + 频次权重 + 趋势权重
 */
function prioritizeSyndromes(profile: Record<string, SyndromeAggregation>): Array<{ id: string; name: string; score: number }> {
  const entries = Object.values(profile).map(agg => {
    const severityWeight = severityToNumber(agg.latestSeverity);
    const frequencyWeight = agg.occurrenceCount * 1.5;
    let trendWeight = 0;
    if (agg.trend === 'worsening') trendWeight = 2;
    else if (agg.trend === 'improving') trendWeight = -1;

    const score = severityWeight * 3 + frequencyWeight + trendWeight;
    return { id: agg.syndromeId, name: agg.syndromeName, score };
  });

  return entries.sort((a, b) => b.score - a.score);
}

/** Severity → 中文标签 */
const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '轻微',
  L2: '中等',
  L3: '严重',
};

/** ProficiencyLevel → 中文标签 */
const PROFICIENCY_LABELS: Record<ProficiencyLevel, string> = {
  beginner: '初级写手',
  intermediate: '中级写手',
  advanced: '高级写手',
};

/**
 * 格式化画像为 Prompt 注入文本。
 * 输出示例：
 * # 学员画像（跨会话上下文，内部使用，不可对用户暴露编号）
 *
 * - 用户画像：中级写手（confidence: 0.7）
 * - 反复出现的问题：情节推进力薄弱、角色工具化（跨 3 次对话）
 * - 正在改善：情绪标签化（L2→L1）
 * - 需要关注：描写空洞化（最近有恶化趋势）
 * - 建议聚焦：情节推进力薄弱、描写空洞化
 */
function formatProfileText(profile: StudentProfile): string {
  const lines: string[] = [];
  lines.push('# 学员画像（跨会话上下文，内部使用，不可对用户暴露编号）');
  lines.push('');

  // 1. 基础画像
  const profLabel = PROFICIENCY_LABELS[profile.proficiency];
  lines.push(`- 用户画像：${profLabel}（confidence: ${profile.confidence.toFixed(1)}）`);

  // 2. 反复出现的问题
  const frequentIssues = Object.values(profile.syndromeProfile)
    .filter(agg => agg.occurrenceCount >= 2)
    .map(agg => agg.syndromeName);
  if (frequentIssues.length > 0) {
    lines.push(`- 反复出现的问题：${frequentIssues.join('、')}（跨 ${profile.totalSessions} 次对话）`);
  }

  // 3. 正在改善
  const improvingIssues = Object.values(profile.syndromeProfile)
    .filter(agg => agg.trend === 'improving');
  for (const issue of improvingIssues) {
    const history = issue.severityHistory;
    const recentLabels = history.slice(-2).map(s => SEVERITY_LABELS[s]);
    lines.push(`- 正在改善：${issue.syndromeName}（${recentLabels.join('→')}）`);
  }

  // 4. 需要关注
  const worseningIssues = Object.values(profile.syndromeProfile)
    .filter(agg => agg.trend === 'worsening');
  for (const issue of worseningIssues) {
    lines.push(`- 需要关注：${issue.syndromeName}（最近有恶化趋势）`);
  }

  // 5. 建议聚焦
  const prioritized = prioritizeSyndromes(profile.syndromeProfile);
  if (prioritized.length > 0) {
    const topNames = prioritized.slice(0, 2).map(s => s.name).join('、');
    lines.push(`- 建议聚焦：${topNames}`);
  }

  return lines.join('\n');
}

/**
 * 构建学员画像上下文文本（供 chat-service 注入 system prompt）。
 *
 * @param sessionId - 当前会话 ID。传参会同时计算当前会话 + 全量历史；
 *                    不传则只计算全量历史。
 * @returns ProfileTextResult - { text, profile }
 */
export async function buildStudentContext(sessionId?: string): Promise<ProfileTextResult> {
  const entries = await getAllDiagnoses(sessionId);

  if (entries.length === 0) {
    return {
      text: '',
      profile: {
        proficiency: 'beginner',
        confidence: 0,
        syndromeProfile: {},
        totalSessions: 0,
      },
    };
  }

  const syndromeProfile = computeSyndromeProfile(entries);

  // 扁平化所有严重度历史（跨症候）用于能力等级推断
  const allSeverities = Object.values(syndromeProfile)
    .flatMap(agg => agg.severityHistory);

  const proficiency = inferProficiency(allSeverities);

  // 统计总会话数
  const allSessionIds = new Set(entries.map(e => e.sessionId));

  const profile: StudentProfile = {
    proficiency: proficiency.level,
    confidence: proficiency.confidence,
    syndromeProfile,
    totalSessions: allSessionIds.size,
  };

  const text = formatProfileText(profile);

  return { text, profile };
}
```

- [ ] **步骤 2: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误。如果报 `Severity` / `Trend` / `ProficiencyLevel` 等类型冲突（因为 `db.ts` 也有 Severity），可能需要在 `profile.ts` 中 import 自 `db.ts` 并 re-export 而非重新定义。如果冲突发生，修复策略：

**修复方案（若 tsc 报类型冲突）**：`profile.ts` 不从零定义 Severity，而是引用 `db.ts` 的已有类型：

```typescript
import type { Severity } from './db';
// 其他 profile 独有类型照常定义
```

在 `profile.ts` 顶部：

```typescript
import type { Severity } from './db';
export type { Severity };
```

- [ ] **步骤 3: 提交**

```
git add src/services/student-profile.ts
git commit -m "feat(memory): implement buildStudentContext for cross-session profile computation"
```

---

### 任务 4: 注入 chat-service 链路

**文件:** 修改 `src/services/chat-service.ts`

在 `sendMessage()` 函数中，`buildSystemPrompt` 之后、`listActiveProblems` 之前插入 profile 注入。

- [ ] **步骤 1: 在文件顶部添加导入**

在 `import { listActiveProblems } from '../db/dao/diagnosis-dao';` 行之后添加：

```typescript
import { buildStudentContext } from './student-profile';
```

- [ ] **步骤 2: 在 sendMessage() 中注入画像**

找到 `sendMessage` 函数中构建 messages 数组的代码段（约第 104 行），在 `buildSystemPrompt` 之后、`listActiveProblems` 之前插入 profile 注入。当前代码：

```typescript
    // 4. 构建 LLM messages
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    // 4.1 跨轮次诊断锁定注入（若有活跃症候）
    const activeProblems = await listActiveProblems(sessionId);
```

改为：

```typescript
    // 4. 构建 LLM messages
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    // 4.1 学员画像注入（跨会话上下文）
    const { text: profileText } = await buildStudentContext(sessionId);
    if (profileText) {
      messages.push({
        role: 'system',
        content: profileText,
      });
      if (__DEV__) {
        console.log('[StudentProfile] 画像已注入', profileText.split('\n').length, '行');
      }
    }

    // 4.2 跨轮次诊断锁定注入（若有活跃症候）
    const activeProblems = await listActiveProblems(sessionId);
```

- [ ] **步骤 3: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 4: 提交**

```
git add src/services/chat-service.ts
git commit -m "feat(memory): inject student profile context into system prompt before active problems"
```

---

### 任务 5: 端到端验证

- [ ] **步骤 1: 类型编译验证**

```
npx tsc --noEmit
```

预期：零错误。确认所有 4 个文件变更一致。

- [ ] **步骤 2: 逻辑验算（手动 code review 以下关键路径）**

| 路径 | 输入 | 预期输出 |
|------|------|---------|
| computeTrend([L2, L2, L1, L1]) | 4 个值，最后 2 段下降 | 'improving' |
| computeTrend([L1, L1, L2, L3]) | 4 个值，最后 2 段上升 | 'worsening' |
| computeTrend([L2]) | 1 个值 | 'unknown' |
| computeTrend([L2, L2]) | 2 个值 | 'stable' |
| inferProficiency([L3, L3, L3]) | 3 个 L3 | { level: 'beginner', confidence: >0 } |
| inferProficiency([L1, L1, L1, L1, L1]) | 5 个 L1 | { level: 'advanced', confidence: 0.8 } |
| inferProficiency([L2, L2]) | 2 个 L2 | { level: 'intermediate', confidence: 0.4 } |
| inferProficiency([]) | 空 | { level: 'beginner', confidence: 0 } |
| prioritizeSyndromes (L3×5 worsening vs L1×2 improving) | 两类症候 | L3×5 worsening 排前 |
| formatProfileText(empty) | 空 profile | '#' header + 基础画像行 |

- [ ] **步骤 3: 提交最终确认**

```
git add -A
git commit -m "feat(memory): complete Phase 1 - cross-session profile aggregation and prompt injection"
```

---

## 执行顺序依赖图

```
任务 1 (类型定义) ← 无依赖
任务 2 (DAO 扩展) ← 无依赖
任务 3 (画像服务) ← 依赖 任务 1 + 2
任务 4 (注入链路) ← 依赖 任务 3
任务 5 (端到端验证) ← 依赖 任务 4
```

任务 1 和 2 可并行执行。

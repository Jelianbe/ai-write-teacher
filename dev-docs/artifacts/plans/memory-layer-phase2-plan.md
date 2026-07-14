# 记忆层 Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Phase 1 基础上扩展认知风格推断、停滞检测、教学历史写入，让 AI 更了解学员的思维模式和进步状态

**Architecture:** 全部在现有文件中扩展，不新建文件。profile.ts 新增 `CognitiveStyle` 类型 + StudentProfile 字段扩展；student-profile.ts 新增 `inferCognitiveStyle()` + `detectStagnation()` + 修改 `formatProfileText()` 和 `buildStudentContext()`；chat-service.ts 在诊断成功后追加 `appendTeachingHistory()` 调用。

**Tech Stack:** TypeScript + expo-sqlite（零新依赖）

**关联 Spec:** [memory-layer-phase2-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/memory-layer-phase2-spec.md)

---

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/types/profile.ts` | 新增 `CognitiveStyle` 类型 + StudentProfile 扩展 |
| 修改 | `src/services/student-profile.ts` | 新增 `inferCognitiveStyle()` + `detectStagnation()` + 修改 `buildStudentContext()` 和 `formatProfileText()` |
| 修改 | `src/services/chat-service.ts` | 诊断成功后追加 `appendTeachingHistory()` |

---

### 任务 1: 扩展类型定义（profile.ts）

**文件:** 修改 `src/types/profile.ts`

在 `export type ProficiencyLevel = ...` 之后、`export interface SyndromeAggregation` 之前添加：

```typescript
export type CognitiveStyle = 'analytical' | 'intuitive' | 'mixed';
```

修改 `StudentProfile` 接口，在 `confidence: number;` 行之后添加：

```typescript
  cognitiveStyle?: { style: CognitiveStyle; confidence: number };
```

- [ ] **步骤 1: 修改 profile.ts**

当前文件内容：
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

修改后：
```typescript
export type Severity = 'L1' | 'L2' | 'L3';
export type Trend = 'improving' | 'worsening' | 'stable' | 'unknown';
export type ProficiencyLevel = 'beginner' | 'intermediate' | 'advanced';
export type CognitiveStyle = 'analytical' | 'intuitive' | 'mixed';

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
  cognitiveStyle?: { style: CognitiveStyle; confidence: number };
  syndromeProfile: Record<string, SyndromeAggregation>;
  totalSessions: number;
}

export interface ProfileTextResult {
  text: string;
  profile: StudentProfile;
}
```

- [ ] **步骤 2: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 3: 提交**

```
git add src/types/profile.ts
git commit -m "feat(memory): add CognitiveStyle type and extend StudentProfile for Phase 2"
```

---

### 任务 2: 扩展 student-profile.ts（认知风格 + 停滞检测 + 输出扩展）

**文件:** 修改 `src/services/student-profile.ts`

修改内容：
1. 新增导入：`import { getDb } from '../db/index';` + `import { listMessages } from '../db/dao/basic-dao';`
2. 新增类型导入：`CognitiveStyle`
3. 新增 `COGNITIVE_STYLE_KEYWORDS` 常量
4. 新增 `inferCognitiveStyle()` 函数
5. 新增 `detectStagnation()` 函数
6. 修改 `PROFICIENCY_LABELS` → 改为 `PROFILE_LABELS` 包含风格标签
7. 修改 `formatProfileText()` 加入认知风格行和停滞预警行
8. 修改 `buildStudentContext()` 调用认知风格和停滞检测

- [ ] **步骤 1: 在文件顶部新增导入**

修改导入块：

```typescript
import { getAllDiagnoses, type SyndromeFlatEntry } from '../db/dao/diagnosis-dao';
import { listMessages } from '../db/dao/basic-dao';
import { getDb } from '../db/index';
import type { Severity, Trend, ProficiencyLevel, CognitiveStyle, SyndromeAggregation, StudentProfile, ProfileTextResult } from '../types/profile';
```

- [ ] **步骤 2: 新增认知风格关键词常量和推断函数**

在 `PROFICIENCY_LABELS` 常量之后、`formatProfileText` 函数之前添加：

```typescript
const ANALYTICAL_KEYWORDS = ['逻辑', '结构', '因果', '框架', '规则', '分析', '合理', '层次', '关系', '对比'];
const INTUITIVE_KEYWORDS = ['感觉', '体会', '画面', '共鸣', '氛围', '情绪', '感染', '代入', '味道'];

const COGNITIVE_STYLE_LABELS: Record<CognitiveStyle, string> = {
  analytical: '分析型思维',
  intuitive: '直觉型思维',
  mixed: '混合型思维',
};

async function inferCognitiveStyle(): Promise<{ style: CognitiveStyle; confidence: number } | undefined> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ content: string }>(
    "SELECT content FROM messages WHERE role = 'user' ORDER BY timestamp, id",
  );

  if (rows.length < 2) return undefined;

  const allText = rows.map(r => r.content).join(' ');
  let analyticalCount = 0;
  let intuitiveCount = 0;

  for (const kw of ANALYTICAL_KEYWORDS) {
    const regex = new RegExp(kw, 'g');
    const matches = allText.match(regex);
    if (matches) analyticalCount += matches.length;
  }
  for (const kw of INTUITIVE_KEYWORDS) {
    const regex = new RegExp(kw, 'g');
    const matches = allText.match(regex);
    if (matches) intuitiveCount += matches.length;
  }

  const total = analyticalCount + intuitiveCount;
  if (total === 0) return undefined;

  const ratio = analyticalCount / Math.max(intuitiveCount, 1);
  let style: CognitiveStyle;
  let confidence: number;

  if (ratio >= 2) {
    style = 'analytical';
    confidence = Math.min(0.9, 0.4 + total * 0.05);
  } else if (ratio <= 0.5) {
    style = 'intuitive';
    confidence = Math.min(0.9, 0.4 + total * 0.05);
  } else {
    style = 'mixed';
    confidence = Math.min(0.6, 0.3 + total * 0.03);
  }

  return { style, confidence };
}
```

- [ ] **步骤 3: 新增停滞检测函数**

在 `inferCognitiveStyle` 之后添加：

```typescript
function detectStagnation(
  profile: Record<string, SyndromeAggregation>,
  totalSessions: number,
): { stagnated: boolean; reason?: string } {
  // 条件 1: 总会话数 >= 3
  if (totalSessions < 3) return { stagnated: false };

  // 条件 2: 总诊断次数 >= 5
  const totalDiagnoses = Object.values(profile).reduce(
    (sum, agg) => sum + agg.occurrenceCount, 0,
  );
  if (totalDiagnoses < 5) return { stagnated: false };

  // 条件 3: 不存在正在改善的症候
  const hasImproving = Object.values(profile).some(agg => agg.trend === 'improving');
  if (hasImproving) return { stagnated: false };

  // 条件 4: 最近 2 次诊断均值 >= 前 2 次
  // 取所有症候的最后 4 次出现，检查总体趋势
  const allSeverities = Object.values(profile)
    .flatMap(agg => agg.severityHistory)
    .map(s => severityToNumber(s));
  if (allSeverities.length < 4) return { stagnated: false };

  const recent2 = allSeverities.slice(-2);
  const earlier2 = allSeverities.slice(-4, -2);
  const recentAvg = (recent2[0] + recent2[1]) / 2;
  const earlierAvg = (earlier2[0] + earlier2[1]) / 2;

  if (recentAvg >= earlierAvg) {
    return { stagnated: true, reason: '连续 2 次对话无明显改善，建议调整教学方式' };
  }

  return { stagnated: false };
}
```

- [ ] **步骤 4: 修改 formatProfileText**

找到 `formatProfileText` 函数，在 "用户画像" 行之后新增认知风格行，在 "建议聚焦" 行之前新增停滞预警行：

```typescript
function formatProfileText(profile: StudentProfile): string {
  const lines: string[] = [];
  lines.push('# 学员画像（跨会话上下文，内部使用，不可对用户暴露编号）');
  lines.push('');

  // 1. 基础画像 + 认知风格
  const profLabel = PROFICIENCY_LABELS[profile.proficiency];
  if (profile.cognitiveStyle) {
    const styleLabel = COGNITIVE_STYLE_LABELS[profile.cognitiveStyle.style];
    lines.push(`- 用户画像：${profLabel}，${styleLabel}（confidence: ${profile.confidence.toFixed(1)}）`);
  } else {
    lines.push(`- 用户画像：${profLabel}（confidence: ${profile.confidence.toFixed(1)}）`);
  }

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

  // 5. 停滞预警
  if (profile.stagnation?.stagnated) {
    lines.push(`- 停滞预警：${profile.stagnation.reason}`);
  }

  // 6. 建议聚焦
  const prioritized = prioritizeSyndromes(profile.syndromeProfile);
  if (prioritized.length > 0) {
    const topNames = prioritized.slice(0, 2).map(s => s.name).join('、');
    lines.push(`- 建议聚焦：${topNames}`);
  }

  return lines.join('\n');
}
```

注意：需要在 `StudentProfile` 中新增 `stagnation` 字段。但在 profile.ts 中我们已经定义了 `StudentProfile`，与其修改接口（可能影响 Phase 1 稳定性），不如在 `buildStudentContext` 返回结果中额外传递。也就是说 `formatProfileText` 加一个可选参数。

更优雅的方式：修改 `buildStudentContext` 内部直接调用 `detectStagnation`，然后通过参数传递给 `formatProfileText`。

修改 `formatProfileText` 函数签名：

```typescript
function formatProfileText(
  profile: StudentProfile,
  stagnation?: { stagnated: boolean; reason?: string },
): string {
```

在函数体内部：

```typescript
  // 5. 停滞预警
  if (stagnation?.stagnated) {
    lines.push(`- 停滞预警：${stagnation.reason}`);
  }
```

- [ ] **步骤 5: 修改 buildStudentContext**

找到 `buildStudentContext` 函数，在 `formatProfileText` 调用前计算认知风格和停滞状态：

```typescript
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

  const allSeverities = Object.values(syndromeProfile)
    .flatMap(agg => agg.severityHistory);

  const proficiency = inferProficiency(allSeverities);

  // Phase 2: 认知风格推断（仅全量时）
  const cognitiveStyle = sessionId ? undefined : await inferCognitiveStyle();

  const allSessionIds = new Set(entries.map(e => e.sessionId));

  const profile: StudentProfile = {
    proficiency: proficiency.level,
    confidence: proficiency.confidence,
    cognitiveStyle: cognitiveStyle ?? undefined,
    syndromeProfile,
    totalSessions: allSessionIds.size,
  };

  // Phase 2: 停滞检测
  const stagnation = detectStagnation(syndromeProfile, allSessionIds.size);

  const text = formatProfileText(profile, stagnation);

  return { text, profile };
}
```

注意：`inferCognitiveStyle` 是全量数据（跨所有会话）才有意义，所以当传入了 `sessionId` 时跳过。

- [ ] **步骤 6: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误。如果报未使用的 import（listMessages），可以移除或保留以备后用。

- [ ] **步骤 7: 提交**

```
git add src/services/student-profile.ts
git commit -m "feat(memory): add cognitive style inference and stagnation detection for Phase 2"
```

---

### 任务 3: chat-service 追加教学历史写入

**文件:** 修改 `src/services/chat-service.ts`

在 `commitDiagnosis` 成功后追加 `appendTeachingHistory` 调用。

- [ ] **步骤 1: 添加导入**

在 `import { buildStudentContext } from './student-profile';` 行之前或之后，添加：

```typescript
import { appendTeachingHistory } from '../db/dao/student-model-dao';
```

- [ ] **步骤 2: 在诊断成功后追加历史记录**

找到 `sendMessage` 函数中 `commitDiagnosis` 成功后的代码块（约第 171-188 行）：

```typescript
      // 诊断写入（不阻断消息存储）
      if (diagnosis) {
            try {
              await commitDiagnosis({
                ...diagnosis,
                session_id: sessionId,
                message_id: messageId,
              });
              if (__DEV__) {
                console.log(
                  '[commitDiagnosis] 诊断已写入',
                  diagnosis.syndromes.length,
                  '条症候',
                );
              }
            } catch (e) {
              if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
            }
          }
```

改为：

```typescript
      // 诊断写入（不阻断消息存储）
      if (diagnosis) {
            try {
              await commitDiagnosis({
                ...diagnosis,
                session_id: sessionId,
                message_id: messageId,
              });
              if (__DEV__) {
                console.log(
                  '[commitDiagnosis] 诊断已写入',
                  diagnosis.syndromes.length,
                  '条症候',
                );
              }

              // Phase 2: 追加教学历史
              const maxSeverity = diagnosis.syndromes.reduce<Severity>((max, s) => {
                const order: Record<Severity, number> = { L1: 1, L2: 2, L3: 3 };
                return order[s.severity] > order[max] ? s.severity : max;
              }, 'L1' as Severity);
              try {
                await appendTeachingHistory(sessionId, {
                  type: 'diagnosis',
                  syndromes: diagnosis.syndromes.map(s => s.syndrome_id),
                  maxSeverity,
                  timestamp: Math.floor(Date.now() / 1000),
                  sessionId,
                });
                if (__DEV__) {
                  console.log('[TeachingHistory] 教学历史已写入');
                }
              } catch (e) {
                if (__DEV__) console.warn('[TeachingHistory] 写入失败', e);
              }
            } catch (e) {
              if (__DEV__) console.warn('[commitDiagnosis] 诊断写入失败', e);
            }
          }
```

- [ ] **步骤 3: 确认 Severity 类型导入**

查看文件顶部 `import type { AttitudeLevel, Message, Severity, TeachingPhase, TeachingSubphase } from '../types/db';` — `Severity` 已在导入中。

- [ ] **步骤 4: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 5: 提交**

```
git add src/services/chat-service.ts
git commit -m "feat(memory): append teaching history after successful diagnosis for Phase 2"
```

---

### 任务 4: 端到端验证

- [ ] **步骤 1: 类型编译验证**

```
npx tsc --noEmit
```

预期：零错误。确认 3 个文件变更一致。

- [ ] **步骤 2: 逻辑验算**

| 路径 | 输入 | 预期输出 |
|------|------|---------|
| inferCognitiveStyle (3 条消息含"逻辑""结构""规则") | 分析型 3+ 次，直觉型 0 次 | analytical, confidence > 0.5 |
| inferCognitiveStyle (消息含"感觉""共鸣""氛围") | 分析型 0 次，直觉型 3+ 次 | intuitive, confidence > 0.5 |
| detectStagnation (3 sessions, 5 diagnoses, 无 improving) | 停滞条件全满足 | { stagnated: true } |
| detectStagnation (1 session) | 会话数不足 | { stagnated: false } |
| detectStagnation (有 improving 症候) | 有改善项 | { stagnated: false } |

- [ ] **步骤 3: 提交最终确认**

```
git add -A
git commit -m "feat(memory): complete Phase 2 - cognitive style, stagnation, teaching history"
```

---

## 执行顺序依赖图

```
任务 1 (类型扩展) ← 无依赖
任务 2 (认知风格 + 停滞检测) ← 依赖 任务 1（CognitiveStyle 类型）
任务 3 (教学历史写入) ← 无依赖（独立变更 chat-service.ts）
任务 4 (端到端验证) ← 依赖 任务 2 + 3
```

任务 1 和 3 可并行执行。

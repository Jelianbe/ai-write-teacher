# 展示层实施方案（Display Layer Implementation Plan）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复展示层5个数据契约缺口，补齐3个P0交互组件，提升产品健康度从57%至80%+

**Architecture:** 基于现有Zustand store扩展字段，通过chat-service桥接training-loop输出到UI组件，采用内嵌式交互设计（非弹窗）补齐诊断确认、训练结果反馈、症候教学状态三大核心闭环。

**Tech Stack:** React Native + TypeScript + Zustand + SQLite (expo-sqlite)

**Spec来源:** `dev-docs/artifacts/specs/display-layer-audit-spec.md`

---

## 一、数据流设计（ASCII）

### 1.1 诊断确认状态流

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         诊断确认状态流（P0-1）                                │
└─────────────────────────────────────────────────────────────────────────────┘

[用户操作]                      [展示层]                        [记忆层]
    │                              │                               │
    │  点击"认同/部分认同/不认同"   │                               │
    ├─────────────────────────────>│                               │
    │                              │  chat-store.confirmDiagnosis() │
    │                              ├──────────────────────────────>│
    │                              │                               │
    │                              │  confirmDiagnosis()/           │
    │                              │  disputeDiagnosis()            │
    │                              │                               │
    │                              │  UPDATE active_problem.status  │
    │                              │  INSERT teaching_history       │
    │                              │                               │
    │                              │<──────────────────────────────┤
    │                              │  返回：success                 │
    │                              │                               │
    │<─────────────────────────────┤                               │
    │  UI更新：显示"已确认"标记     │                               │
    │  解锁"开始练习"按钮           │                               │

```

### 1.2 训练结果状态流

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         训练结果状态流（P0-2）                                │
└─────────────────────────────────────────────────────────────────────────────┘

[教学层]                        [展示层]                        [用户]
    │                              │                               │
    │  submitPractice()            │                               │
    │  → sendMessage()             │                               │
    │  → AI评估                    │                               │
    │                              │                               │
    │  解析AI回复：                 │                               │
    │  - "达标" → passed           │                               │
    │  - "部分达标" → partial       │                               │
    │  - "未达标" → failed          │                               │
    │                              │                               │
    │  setTrainingResult(result)   │                               │
    ├─────────────────────────────>│                               │
    │                              │  chat-store.trainingResult    │
    │                              │                               │
    │                              │  PracticeResultIndicator渲染   │
    │                              ├──────────────────────────────>│
    │                              │  显示结果：✓达标 / △部分达标   │
    │                              │             / ✗未达标         │

```

### 1.3 症候教学状态流

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         症候教学状态流（P0-3）                                │
└─────────────────────────────────────────────────────────────────────────────┘

[记忆层]                        [展示层]                        [用户]
    │                              │                               │
    │  buildStudentContext()       │                               │
    │  → computeSyndromeProfile()  │                               │
    │  → inferTeachingState()      │                               │
    │                              │                               │
    │  输出：                       │                               │
    │  syndromeProfile[].teachingState                             │
    │  - identified (刚识别)       │                               │
    │  - in_progress (训练中)      │                               │
    │  - consolidating (趋稳中)    │                               │
    │  - mastered (已掌握)         │                               │
    │                              │                               │
    │  loadSyndromeTrends()        │                               │
    ├─────────────────────────────>│                               │
    │  附带teachingState字段        │                               │
    │                              │                               │
    │                              │  chat-store.syndromeTrends    │
    │                              │                               │
    │                              │  TeachingStateBadge渲染        │
    │                              ├──────────────────────────────>│
    │                              │  显示色点：                    │
    │                              │  🟡 identified                │
    │                              │  🔵 in_progress               │
    │                              │  🟢 consolidating             │
    │                              │  ⚪ mastered                   │

```

### 1.4 多轮评估结论流（P1）

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         多轮评估结论流（P1-1）                                │
└─────────────────────────────────────────────────────────────────────────────┘

[教学层]                        [展示层]                        [用户]
    │                              │                               │
    │  training-evaluation.ts      │                               │
    │  → 多轮数据对比              │                               │
    │  → 趋势判断                  │                               │
    │                              │                               │
    │  输出：                       │                               │
    │  overallTrend:               │                               │
    │  - improving (改善)          │                               │
    │  - stable (稳定)             │                               │
    │  - deteriorating (恶化)      │                               │
    │                              │                               │
    │  setEvaluationData(data)     │                               │
    ├─────────────────────────────>│                               │
    │                              │  chat-store.evaluationData    │
    │                              │                               │
    │                              │  EvaluationReportPanel渲染     │
    │                              ├──────────────────────────────>│
    │                              │  显示评估报告：                │
    │                              │  📈 改善趋势 / ➡️ 稳定        │
    │                              │             / 📉 恶化         │

```

### 1.5 学员画像数据流（P1）

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         学员画像数据流（P1-2）                                │
└─────────────────────────────────────────────────────────────────────────────┘

[记忆层]                        [展示层]                        [用户]
    │                              │                               │
    │  buildStudentContext()       │                               │
    │                              │                               │
    │  输出：                       │                               │
    │  StudentProfile {            │                               │
    │    proficiency,              │                               │
    │    cognitiveStyle,           │                               │
    │    syndromeProfile,          │                               │
    │    totalSessions             │                               │
    │  }                           │                               │
    │                              │                               │
    │  loadStudentProfile()        │                               │
    ├─────────────────────────────>│                               │
    │                              │  chat-store.studentProfile    │
    │                              │                               │
    │                              │  StudentProfilePanel渲染       │
    │                              ├──────────────────────────────>│
    │                              │  点击查看画像（底部Modal）     │
    │                              │  显示：写手等级、认知风格      │
    │                              │        症候总览、训练进度      │

```

---

## 二、Store字段扩展方案

### 2.1 chat-store新增字段

**文件位置：** `src/store/chat-store.ts`

```typescript
// ========== 新增状态字段 ==========

interface ChatState {
  // ... 现有字段 ...

  /** P0-1: 诊断确认状态 */
  diagnosisConfirmationStatus: {
    [syndromeId: string]: 'pending' | 'confirmed' | 'disputed' | 'partial';
  };

  /** P0-2: 训练结果状态 */
  trainingResult: 'passed' | 'partial' | 'failed' | null;

  /** P0-3: 症候教学状态映射 */
  syndromeTeachingStates: {
    [syndromeId: string]: TeachingState;
  };

  /** P1-1: 多轮评估数据 */
  evaluationData: {
    syndromeId: string;
    trend: 'improving' | 'stable' | 'deteriorating';
    details: string;
    timestamp: number;
  } | null;

  /** P1-2: 学员画像数据 */
  studentProfile: StudentProfile | null;
}

// ========== 新增Action字段 ==========

interface ChatActions {
  // ... 现有方法 ...

  /** P0-1: 确认诊断 */
  confirmDiagnosis: (syndromeId: string, level: 'confirmed' | 'partial') => Promise<void>;

  /** P0-1: 质疑诊断 */
  disputeDiagnosis: (syndromeId: string) => Promise<void>;

  /** P0-2: 设置训练结果 */
  setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => void;

  /** P0-3: 加载症候教学状态 */
  loadSyndromeTeachingStates: () => Promise<void>;

  /** P1-1: 设置评估数据 */
  setEvaluationData: (data: ChatState['evaluationData']) => void;

  /** P1-2: 加载学员画像 */
  loadStudentProfile: () => Promise<void>;
}
```

### 2.2 字段初始化值

```typescript
{
  diagnosisConfirmationStatus: {},
  trainingResult: null,
  syndromeTeachingStates: {},
  evaluationData: null,
  studentProfile: null,
}
```

---

## 三、组件接口设计

### 3.1 DiagnosisConfirmationBar（诊断确认交互条）

**文件位置：** `src/components/DiagnosisConfirmationBar.tsx`

**用途：** 在DiagnosisCard展开区域内嵌显示，让用户确认/质疑诊断结果。

**Props接口：**

```typescript
interface DiagnosisConfirmationBarProps {
  /** 症候ID */
  syndromeId: string;

  /** 症候名称 */
  syndromeName: string;

  /** 严重度 */
  severity: Severity;

  /** 当前确认状态 */
  confirmationStatus: 'pending' | 'confirmed' | 'disputed' | 'partial';

  /** 确认回调 */
  onConfirm: (level: 'confirmed' | 'partial') => void;

  /** 质疑回调 */
  onDispute: () => void;

  /** 是否禁用（正在提交时） */
  disabled?: boolean;
}
```

**UI状态：**

| 状态 | UI显示 |
|------|--------|
| pending | 显示三按钮：[认同] [部分认同] [不认同] |
| confirmed | 显示"✓ 已认同"，右侧显示"开始练习"入口 |
| partial | 显示"△ 部分认同"，提示"建议再确认" |
| disputed | 显示"✗ 已质疑"，不显示练习入口 |

---

### 3.2 PracticeResultIndicator（训练结果指示器）

**文件位置：** `src/components/PracticeResultIndicator.tsx`

**用途：** 在PracticeTaskCard提交后显示训练结果（达标/部分达标/未达标）。

**Props接口：**

```typescript
interface PracticeResultIndicatorProps {
  /** 训练结果 */
  result: 'passed' | 'partial' | 'failed' | null;

  /** 结果详情（可选，来自AI反馈） */
  details?: string;

  /** 关闭回调 */
  onDismiss?: () => void;

  /** 继续训练回调（未达标时） */
  onRetry?: () => void;
}
```

**UI状态：**

| 结果 | 颜色 | 图标 | 文案 |
|------|------|------|------|
| passed | 绿色 | ✓ | "达标！你掌握了这个要点" |
| partial | 黄色 | △ | "部分达标，方向正确，细节需打磨" |
| failed | 红色 | ✗ | "未达标，建议重新理解要求" |

---

### 3.3 TeachingStateBadge（教学状态色点）

**文件位置：** `src/components/TeachingStateBadge.tsx`

**用途：** 在SyndromeTag、DiagnosisCard、SyndromeDetailModal中显示症候的教学状态。

**Props接口：**

```typescript
interface TeachingStateBadgeProps {
  /** 教学状态 */
  state: TeachingState;

  /** 尺寸 */
  size?: 'sm' | 'md' | 'lg';

  /** 是否显示文字标签 */
  showLabel?: boolean;
}
```

**UI状态：**

| 状态 | 颜色 | 文字标签 |
|------|------|---------|
| identified | 🟡 黄色 | "刚识别" |
| in_progress | 🔵 蓝色 | "训练中" |
| consolidating | 🟢 绿色 | "趋稳中" |
| mastered | ⚪ 灰色 | "已掌握" |

---

### 3.4 EvaluationReportPanel（评估报告面板）

**文件位置：** `src/components/EvaluationReportPanel.tsx`

**用途：** 在P4阶段或用户主动询问进步时，展示多轮评估结论。

**Props接口：**

```typescript
interface EvaluationReportPanelProps {
  /** 评估数据 */
  evaluation: {
    syndromeId: string;
    syndromeName: string;
    trend: 'improving' | 'stable' | 'deteriorating';
    currentSeverity: Severity;
    previousSeverity: Severity;
    trainingCount: number;
    passRate: string;
    details: string;
  };

  /** 是否内嵌在消息气泡中 */
  inline?: boolean;
}
```

**UI布局：**

```
┌────────────────────────────────────┐
│ 📊 评估报告：情绪标签化              │
├────────────────────────────────────┤
│ 趋势：📈 改善（L3 → L2）            │
│ 训练：4次，达标率 75%               │
│ 状态：🔵 训练中                     │
├────────────────────────────────────┤
│ 详情：最近3次训练达标，但新写的段落  │
│ 中仍出现"心中"+情绪词的表达模式。   │
│ 训练能力已建立，但尚未形成写作习惯。 │
└────────────────────────────────────┘
```

---

### 3.5 StudentProfilePanel（学员画像面板）

**文件位置：** `src/components/StudentProfilePanel.tsx`

**用途：** 底部Modal，展示学员写手等级、认知风格、症候总览。

**Props接口：**

```typescript
interface StudentProfilePanelProps {
  /** 画像数据 */
  profile: StudentProfile;

  /** 关闭回调 */
  onClose: () => void;

  /** 是否可见 */
  visible: boolean;
}
```

**UI布局：**

```
┌────────────────────────────────────┐
│ 👤 我的画像                    [×] │
├────────────────────────────────────┤
│ 📝 写手等级：中级写手              │
│ 🧠 认知风格：混合型思维             │
│ 📊 训练进度：8个症候，3个改善中     │
├────────────────────────────────────┤
│ 症候概览：                          │
│ • 情绪标签化 🔵 训练中              │
│ • 信息倾泻症 🟢 趋稳中              │
│ • 视角漂移 🟡 刚识别               │
└────────────────────────────────────┘
```

---

## 四、服务层修改清单

### 4.1 chat-service.ts 新增方法

**文件位置：** `src/services/chat-service.ts`

#### 4.1.1 确认诊断（confirmDiagnosis）

```typescript
/**
 * 确认诊断
 * 调用 diagnosis-dao.confirmDiagnosis，更新 active_problem 状态
 */
export async function confirmDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
  level: 'confirmed' | 'partial' = 'confirmed',
): Promise<void> {
  await diagnosisDao.confirmDiagnosis(sessionId, syndromeId, syndromeName, severity);
  // 如果是部分认同，额外记录到 teaching_history
  if (level === 'partial') {
    await appendTeachingHistory(sessionId, {
      type: 'confirmation',
      syndromes: [syndromeId],
      syndromeName,
      severity,
      action: 'partial_confirmed',
      timestamp: nowSec(),
      sessionId,
    });
  }
}
```

#### 4.1.2 质疑诊断（disputeDiagnosis）

```typescript
/**
 * 质疑诊断
 * 调用 diagnosis-dao.disputeDiagnosis，标记症候为 resolved
 */
export async function disputeDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
): Promise<void> {
  await diagnosisDao.disputeDiagnosis(sessionId, syndromeId, syndromeName);
}
```

#### 4.1.3 加载症候教学状态（loadSyndromeTeachingStates）

```typescript
/**
 * 加载症候教学状态
 * 调用 student-profile.buildStudentContext，提取 teachingState
 */
export async function loadSyndromeTeachingStates(
  sessionId: string,
): Promise<Record<string, TeachingState>> {
  const { profile } = await buildStudentContext(sessionId);
  const result: Record<string, TeachingState> = {};
  for (const [id, agg] of Object.entries(profile.syndromeProfile)) {
    result[id] = agg.teachingState;
  }
  return result;
}
```

#### 4.1.4 加载学员画像（loadStudentProfile）

```typescript
/**
 * 加载学员画像
 * 直接返回 buildStudentContext 的 profile 部分
 */
export async function loadStudentProfile(
  sessionId: string,
): Promise<StudentProfile> {
  const { profile } = await buildStudentContext(sessionId);
  return profile;
}
```

---

### 4.2 chat-store.ts 新增Action实现

**文件位置：** `src/store/chat-store.ts`

#### 4.2.1 confirmDiagnosis（确认诊断）

```typescript
confirmDiagnosis: async (syndromeId: string, level: 'confirmed' | 'partial') => {
  const sessionId = get().currentSessionId;
  if (!sessionId) return;

  // 从 activeProblem 中获取 severity
  const activeProblems = await listActiveProblems(sessionId);
  const problem = activeProblems.find(p => p.syndrome_id === syndromeId);
  if (!problem) return;

  try {
    await serviceConfirmDiagnosis(sessionId, syndromeId, problem.syndrome_name, problem.severity, level);
    set((state) => ({
      diagnosisConfirmationStatus: {
        ...state.diagnosisConfirmationStatus,
        [syndromeId]: level,
      },
    }));
  } catch (e) {
    set({ error: e instanceof Error ? e.message : '确认失败' });
  }
},
```

#### 4.2.2 disputeDiagnosis（质疑诊断）

```typescript
disputeDiagnosis: async (syndromeId: string) => {
  const sessionId = get().currentSessionId;
  if (!sessionId) return;

  const activeProblems = await listActiveProblems(sessionId);
  const problem = activeProblems.find(p => p.syndrome_id === syndromeId);
  if (!problem) return;

  try {
    await serviceDisputeDiagnosis(sessionId, syndromeId, problem.syndrome_name);
    set((state) => ({
      diagnosisConfirmationStatus: {
        ...state.diagnosisConfirmationStatus,
        [syndromeId]: 'disputed',
      },
    }));
  } catch (e) {
    set({ error: e instanceof Error ? e.message : '质疑失败' });
  }
},
```

#### 4.2.3 setTrainingResult（设置训练结果）

```typescript
setTrainingResult: (result: 'passed' | 'partial' | 'failed' | null) => {
  set({ trainingResult: result });
},
```

#### 4.2.4 loadSyndromeTeachingStates（加载症候教学状态）

```typescript
loadSyndromeTeachingStates: async () => {
  const sessionId = get().currentSessionId;
  if (!sessionId) return;

  try {
    const states = await serviceLoadSyndromeTeachingStates(sessionId);
    set({ syndromeTeachingStates: states });
  } catch (e) {
    console.warn('[loadSyndromeTeachingStates] 加载失败', e);
  }
},
```

#### 4.2.5 setEvaluationData（设置评估数据）

```typescript
setEvaluationData: (data: ChatState['evaluationData']) => {
  set({ evaluationData: data });
},
```

#### 4.2.6 loadStudentProfile（加载学员画像）

```typescript
loadStudentProfile: async () => {
  const sessionId = get().currentSessionId;
  if (!sessionId) return;

  try {
    const profile = await serviceLoadStudentProfile(sessionId);
    set({ studentProfile: profile });
  } catch (e) {
    console.warn('[loadStudentProfile] 加载失败', e);
  }
},
```

---

### 4.3 sendMessage修改点

**文件位置：** `src/services/chat-service.ts`

#### 4.3.1 训练结果解析（阶段3评估输出）

**修改时机：** 在AI返回内容中检测训练结果标记。

**实现方式：** 在 `parseDiagnosis` 同级新增 `parseTrainingResult`：

```typescript
const TRAINING_RESULT_PATTERNS = {
  passed: ['达标', '通过', '很好', '完成', '成功'],
  partial: ['部分达标', '部分正确', '方向对了', '还需要'],
  failed: ['未达标', '未通过', '需要重新', '不太对'],
};

export function parseTrainingResult(content: string): 'passed' | 'partial' | 'failed' | null {
  // 优先匹配精确短语
  if (content.includes('部分达标')) return 'partial';
  if (content.includes('未达标')) return 'failed';
  if (content.includes('达标')) return 'passed';

  // 其次匹配关键词
  for (const [result, keywords] of Object.entries(TRAINING_RESULT_PATTERNS)) {
    for (const kw of keywords) {
      if (content.includes(kw)) {
        return result as 'passed' | 'partial' | 'failed';
      }
    }
  }

  return null;
}
```

#### 4.3.2 sendMessage流程修改

```typescript
// 在 onComplete 回调中，解析训练结果
onComplete: async (fullContent, messageId) => {
  // ... 现有逻辑 ...

  // 【新增】解析训练结果
  const trainingResult = parseTrainingResult(fullContent);
  if (trainingResult && get().currentSubphase === 'FEEDBACK') {
    // 如果是训练反馈阶段，设置结果
    get().setTrainingResult(trainingResult);
  }

  // ... 现有逻辑 ...
},
```

---

## 五、依赖关系图

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          组件依赖关系                                    │
└─────────────────────────────────────────────────────────────────────────┘

                          chat-store (Zustand)
                                 │
                 ┌───────────────┼───────────────┐
                 │               │               │
        diagnosisConfirmationStatus   trainingResult   syndromeTeachingStates
                 │               │               │
                 ▼               ▼               ▼
    DiagnosisConfirmationBar  PracticeResultIndicator  TeachingStateBadge
                 │               │               │
                 └───────┬───────┴───────┬───────┘
                         │               │
                    DiagnosisCard   PracticeTaskCard
                         │               │
                         └───────┬───────┘
                                 │
                            ChatScreen

---

┌─────────────────────────────────────────────────────────────────────────┐
│                          服务层依赖关系                                  │
└─────────────────────────────────────────────────────────────────────────┘

chat-service.ts
    │
    ├── confirmDiagnosis()
    │       └── diagnosis-dao.confirmDiagnosis()
    │
    ├── disputeDiagnosis()
    │       └── diagnosis-dao.disputeDiagnosis()
    │
    ├── loadSyndromeTeachingStates()
    │       └── student-profile.buildStudentContext()
    │               └── diagnosis-dao.getAllDiagnoses()
    │
    ├── loadStudentProfile()
    │       └── student-profile.buildStudentContext()
    │
    └── sendMessage()  【修改】
            ├── parseTrainingResult()  【新增】
            └── chat-store.setTrainingResult()

---

┌─────────────────────────────────────────────────────────────────────────┐
│                          数据层依赖关系                                  │
└─────────────────────────────────────────────────────────────────────────┘

diagnosis-dao.ts
    ├── confirmDiagnosis()
    │       └── UPDATE active_problem
    │       └── INSERT teaching_history
    │
    ├── disputeDiagnosis()
    │       └── UPDATE active_problem SET status='resolved'
    │       └── INSERT teaching_history
    │
    └── getAllDiagnoses()
            └── SELECT diagnosis_results

student-profile.ts
    └── buildStudentContext()
            ├── getAllDiagnoses()
            ├── computeSyndromeProfile()
            └── inferTeachingState()
```

---

## 六、风险点评估

### 6.1 技术风险

| 风险项 | 风险等级 | 影响范围 | 缓解措施 |
|--------|---------|---------|---------|
| AI回复解析不准确 | 🟡 中 | 训练结果反馈 | 1. 多关键词匹配；2. 人工审核日志；3. 后期接入结构化输出 |
| 确认状态同步延迟 | 🟢 低 | 诊断确认交互 | 确认操作采用乐观更新，失败时回滚 |
| teachingState计算复杂 | 🟢 低 | 症候状态展示 | 已有实现（student-profile.ts），只需传递到UI |
| 训练结果与诊断改善混淆 | 🔴 高 | 用户认知 | UI文案明确区分"训练达标"vs"症候改善" |

### 6.2 产品风险

| 风险项 | 风险等级 | 影响范围 | 缓解措施 |
|--------|---------|---------|---------|
| 用户不理解"部分认同" | 🟡 中 | 诊断确认交互 | 提供提示文案："部分认同 = 方向对但程度有差异" |
| 用户不点击确认直接练习 | 🟡 中 | 流程严谨性 | "开始练习"按钮增加确认前置条件（可选，P2） |
| 训练结果反馈干扰对话流 | 🟢 低 | 对话体验 | 使用内嵌指示器，非弹窗，可快速关闭 |
| 评估报告过于频繁 | 🟡 中 | 用户打扰 | 仅在P4或用户主动询问时显示 |

### 6.3 数据风险

| 风险项 | 风险等级 | 影响范围 | 缓解措施 |
|--------|---------|---------|---------|
| teaching_history表数据增长 | 🟢 低 | 存储空间 | 定期清理超过90天的历史记录 |
| 确认状态与active_problem不一致 | 🔴 高 | 数据一致性 | 使用事务包装确认操作，确保原子性 |
| 训练结果丢失 | 🟡 中 | 数据完整性 | 结果持久化到 teaching_history（可选，P2） |

---

## 七、实施步骤（Task Breakdown）

### Task 1: 数据契约修复 - 诊断确认状态（P0-1）

**Files:**
- Modify: `src/store/chat-store.ts` - 新增 diagnosisConfirmationStatus 字段
- Modify: `src/services/chat-service.ts` - 新增 confirmDiagnosis/disputeDiagnosis 方法
- Create: `src/components/DiagnosisConfirmationBar.tsx`
- Modify: `src/components/DiagnosisCard.tsx` - 集成 ConfirmationBar

**关键点：**
- 确认状态需持久化到 teaching_history
- 支持"认同"和"部分认同"两种级别
- 质疑后自动标记症候为 resolved

---

### Task 2: 数据契约修复 - 训练结果状态（P0-2）

**Files:**
- Modify: `src/store/chat-store.ts` - 新增 trainingResult 字段
- Modify: `src/services/chat-service.ts` - 新增 parseTrainingResult 函数
- Create: `src/components/PracticeResultIndicator.tsx`
- Modify: `src/components/PracticeTaskCard.tsx` - 提交后显示结果

**关键点：**
- 训练结果从AI回复中解析，关键词匹配
- 结果分为 passed/partial/failed 三级
- 显示时机：提交后 + AI回复包含结果标记时

---

### Task 3: 数据契约修复 - 症候教学状态（P0-3）

**Files:**
- Modify: `src/store/chat-store.ts` - 新增 syndromeTeachingStates 字段
- Modify: `src/services/chat-service.ts` - 新增 loadSyndromeTeachingStates 方法
- Create: `src/components/TeachingStateBadge.tsx`
- Modify: `src/components/SyndromeTag.tsx` - 集成色点
- Modify: `src/components/DiagnosisCard.tsx` - 展开区显示状态

**关键点：**
- teachingState 已在 student-profile.ts 计算，只需传递
- 色点颜色需符合设计规范（黄/蓝/绿/灰）
- 支持三种尺寸：sm/md/lg

---

### Task 4: 数据契约修复 - 多轮评估结论（P1-1）

**Files:**
- Modify: `src/store/chat-store.ts` - 新增 evaluationData 字段
- Modify: `src/assets/skills/training-evaluation.ts` - 输出结构化评估数据
- Create: `src/components/EvaluationReportPanel.tsx`

**关键点：**
- 评估数据来自 training-evaluation.ts 的多轮对比结果
- 输出时机：P4阶段 或 用户主动询问进步
- 采用内嵌面板，非弹窗

---

### Task 5: 数据契约修复 - 学员画像数据（P1-2）

**Files:**
- Modify: `src/store/chat-store.ts` - 新增 studentProfile 字段
- Modify: `src/services/chat-service.ts` - 新增 loadStudentProfile 方法
- Create: `src/components/StudentProfilePanel.tsx`

**关键点：**
- 画像数据来自 buildStudentContext()
- 采用底部 Modal 展示
- 包含写手等级、认知风格、症候总览

---

### Task 6: 集成测试

**Files:**
- Create: `src/components/__tests__/DiagnosisConfirmationBar.test.tsx`
- Create: `src/components/__tests__/PracticeResultIndicator.test.tsx`
- Create: `src/components/__tests__/TeachingStateBadge.test.tsx`

**关键点：**
- 测试数据流：store → service → dao → DB
- 测试UI状态转换
- 测试用户交互：点击确认/质疑、关闭结果、查看画像

---

## 八、验收标准

### 8.1 功能验收

| 验收项 | 验收标准 |
|--------|---------|
| 诊断确认 | 点击"认同"后，UI显示"已确认"，"开始练习"按钮解锁 |
| 训练结果反馈 | 提交练习后，UI显示"达标/部分达标/未达标"状态 |
| 症候教学状态 | SyndromeTag 旁显示色点，颜色与状态匹配 |
| 多轮评估 | P4阶段显示评估报告，用户主动询问时也能展示 |
| 学员画像 | 点击"我的画像"入口，底部弹出画像面板 |

### 8.2 数据验收

| 验收项 | 验收标准 |
|--------|---------|
| 确认状态持久化 | teaching_history 表有对应的 confirmation 记录 |
| 训练结果记录 | trainingResult 状态在会话切换时清空，避免污染 |
| teachingState 准确 | 色点颜色与 student-profile 计算结果一致 |

### 8.3 性能验收

| 验收项 | 验收标准 |
|--------|---------|
| 确认操作响应 | 点击确认后 500ms 内 UI 更新 |
| 画像加载时间 | 点击查看画像后 1s 内展示 |
| 结果解析延迟 | AI回复完成后 100ms 内显示结果 |

---

## 九、后续优化方向（P2-P3）

1. **训练结果持久化**：将 trainingResult 写入 teaching_history，支持历史查看
2. **确认前置条件**："开始练习"按钮仅在确认后才可点击（当前无限制）
3. **进步对比视图**：在 SyndromeDetailModal 中增加历史对比功能
4. **FSRS状态展示**：在进度页展示复习调度概览
5. **训练循环阶段指示器**：显示当前处于训练循环的第几步

---

## 十、参考资料

- **Spec文档**: `dev-docs/artifacts/specs/display-layer-audit-spec.md`
- **现有组件**: `src/components/DiagnosisCard.tsx`, `src/components/PracticeTaskCard.tsx`
- **Store实现**: `src/store/chat-store.ts`
- **Service实现**: `src/services/chat-service.ts`, `src/services/student-profile.ts`
- **DAO实现**: `src/db/dao/diagnosis-dao.ts`
- **类型定义**: `src/types/db.ts`, `src/types/profile.ts`

---

*方案设计完成 - 等待工程师实施*
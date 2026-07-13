# Plan: Phase 7 核心体验深化

## 元信息
- 日期：2026-07-13
- Agent：架构师
- 关联 spec：[phase7-core-experience-spec.md](../specs/phase7-core-experience-spec.md)

## 方案概述

Phase 7 围绕「学习闭环」交付 5 个模块：M1 会话列表与切换（侧滑抽屉+记忆）、M2 诊断结果可视化（对话流诊断卡片）、M3 练习任务交互（任务卡+子阶段流转）、M4 态度档位自动切换（规则引擎+确认式建议）、M5 症候历史追踪（趋势图+诊断历史）。

整体技术路线：
- **数据层**：复用现有表结构，仅新增 DAO 查询方法，不做表结构变更
- **状态层**：在 chat-store 基础上扩展会话管理、练习任务、态度建议状态
- **组件层**：新增 8 个组件，遵循「单一职责+组合式」设计
- **服务层**：新增 2 个领域服务（症候追踪、态度建议），封装业务规则

5 个模块按依赖关系分两批交付：
- **第一批（M1+M2）**：基础设施 + 诊断可视化，为 M3/M5 打基础
- **第二批（M3+M4+M5）**：交互闭环 + 智能建议 + 历史追踪

## 文件清单

| 操作 | 文件路径 | 模块 | 说明 |
|------|---------|------|------|
| 修改 | `src/db/dao/basic-dao.ts` | M1 | 新增 `listSessionsWithPhase()` |
| 修改 | `src/db/dao/diagnosis-dao.ts` | M2/M5 | 新增 `getLatestDiagnosis()` / `listDiagnosisHistory()` |
| 修改 | `src/store/chat-store.ts` | M1/M3/M4 | 新增 sessions / activePracticeTask / attitudeSuggestion 状态及对应 actions |
| 修改 | `src/services/chat-service.ts` | M1/M3 | 新增会话切换、练习任务相关服务方法 |
| 修改 | `src/app/(tabs)/index.tsx` | M1/M2/M3/M4 | 集成会话按钮、诊断卡片、练习任务卡、态度建议 |
| 修改 | `src/app/progress-detail.tsx` | M5 | 新增症候追踪板块 |
| 新建 | `src/components/SessionDrawer.tsx` | M1 | 侧滑会话列表面板 |
| 新建 | `src/components/DiagnosisCard.tsx` | M2 | 诊断结果卡片（折叠/展开） |
| 新建 | `src/components/SyndromeTag.tsx` | M2 | 症候标签（名称+严重度色标） |
| 新建 | `src/components/PracticeTaskCard.tsx` | M3 | 练习任务卡（输入+提交+跳过） |
| 新建 | `src/components/AttitudeSuggestion.tsx` | M4 | 态度档位建议卡片 |
| 新建 | `src/components/SyndromeTrendList.tsx` | M5 | 症候趋势列表 |
| 新建 | `src/components/MiniTrendChart.tsx` | M5 | 迷你趋势点图 |
| 新建 | `src/components/SyndromeDetailModal.tsx` | M5 | 症候详情弹窗 |
| 新建 | `src/services/syndrome-tracker.service.ts` | M5 | 症候追踪服务（聚合+趋势计算） |
| 新建 | `src/services/attitude-advisor.service.ts` | M4 | 态度建议规则引擎 |

## 模块依赖图

```
M1 会话列表与切换 ──┐
                     ├───> M3 练习任务交互 ───> M4 态度自动切换
M2 诊断结果可视化 ──┘
                     └───> M5 症候历史追踪
```

- M1 是基础（所有模块都需要会话上下文）
- M2 为 M3 和 M5 提供数据来源
- M3 依赖 M2 的诊断结果来生成任务
- M4 独立但需在 M3 运行时采集表现数据
- M5 依赖 diagnosis_results 表的历史数据

## 数据层影响

### 表结构变更
- **无** — 所有功能复用现有表：`sessions` / `teaching_state` / `diagnosis_results` / `active_problem` / `messages`

### 新增 DAO 方法

| 方法 | 所在文件 | 用途 |
|------|---------|------|
| `listSessionsWithPhase()` | `basic-dao.ts` | JOIN teaching_state 取 current_phase，会话列表用 |
| `getLatestDiagnosis(sessionId)` | `diagnosis-dao.ts` | 取当前会话最新一条诊断结果，M2 卡片用 |
| `listDiagnosisHistory(sessionId, syndromeName?)` | `diagnosis-dao.ts` | 取诊断历史列表，M5 趋势计算用 |

### 数据结构说明

**listSessionsWithPhase 返回结构：**
```typescript
type SessionWithPhase = SessionRow & { current_phase: TeachingPhase | null };
```

**getLatestDiagnosis 返回结构：**
- 返回 `DiagnosisRow`（已有类型），调用方自行 JSON.parse syndromes/suggested_actions

## 状态层影响

### chat-store 扩展

| 新增 state | 类型 | 模块 | 说明 |
|-----------|------|------|------|
| `sessions` | `SessionWithPhase[]` | M1 | 会话列表缓存 |
| `activePracticeTask` | `PracticeTask \| null` | M3 | 当前激活的练习任务 |
| `attitudeSuggestion` | `AttitudeSuggestion \| null` | M4 | 当前态度建议（null 表示无建议） |
| `lastAttitudeSwitchRound` | `number` | M4 | 上次建议/切换时的对话轮次，冷却用 |

| 新增 action | 签名 | 模块 | 说明 |
|------------|------|------|------|
| `loadSessions()` | `() => Promise<void>` | M1 | 加载会话列表 |
| `switchSession(id)` | `(id: string) => Promise<void>` | M1 | 切换会话（刷新消息/阶段/态度/子阶段） |
| `createAndSwitchSession()` | `() => Promise<void>` | M1 | 新建空白会话并切换 |
| `startPractice(task)` | `(task: PracticeTask) => Promise<void>` | M3 | 开始练习，切子阶段到 PRACTICE |
| `submitPractice(content)` | `(content: string) => Promise<void>` | M3 | 提交练习，切子阶段到 FEEDBACK 并触发 AI 反馈 |
| `skipPractice()` | `() => Promise<void>` | M3 | 跳过练习，切子阶段回 DIAGNOSIS |
| `suggestAttitude(suggestion)` | `(s: AttitudeSuggestion) => void` | M4 | 显示态度建议 |
| `dismissAttitudeSuggestion()` | `() => void` | M4 | 关闭建议（冷却期内不再出现） |

### 新增类型定义

```typescript
// M3 练习任务
interface PracticeTask {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  taskDescription: string;
  taskGoal: string;
}

// M4 态度建议
interface AttitudeSuggestion {
  direction: 'upgrade' | 'downgrade';
  targetLevel: AttitudeLevel;
  reason: string;
}
```

## 实现步骤（原子化拆分）

### 第一批：M1 + M2（基础设施 + 诊断可视化）

---

#### 步骤 1：M1 - 数据层扩展（DoD-M1-01）

**文件**：`src/db/dao/basic-dao.ts`（修改）

新增 `listSessionsWithPhase()` 方法，LEFT JOIN teaching_state 拿 current_phase：
```typescript
export async function listSessionsWithPhase(): Promise<
  Array<SessionRow & { current_phase: TeachingPhase | null }>
>
```

**验证方式**：TypeScript 编译通过，调用返回按 updated_at DESC 排序的数组

---

#### 步骤 2：M1 - 状态层扩展（DoD-M1-02）

**文件**：`src/store/chat-store.ts`（修改）

新增：
- state: `sessions: (SessionRow & { current_phase: TeachingPhase | null })[]`
- actions: `loadSessions()` / `switchSession(id)` / `createAndSwitchSession()`

修改：
- `initSession` 完成后调用 `loadSessions()` 刷新列表
- `switchSession` 内部调用 `initSession(sessionId)` 复用初始化逻辑
- 新增 `lastSessionId` 持久化（SecureStore），App 启动时读取

**验证方式**：store 有 sessions 状态，switchSession 后 currentSessionId 变更

---

#### 步骤 3：M1 - SessionDrawer 组件（DoD-M1-03）

**文件**：`src/components/SessionDrawer.tsx`（新建）

组件结构：
- 左侧滑出 Drawer（用 react-native 的 Modal + 动画实现）
- 顶部：标题 + 新建会话 ＋ 按钮
- 主体：FlatList 渲染会话卡片
- 会话卡片：左侧色条（当前会话高亮）、标题、阶段标签、预览、相对时间
- 底部遮罩点击关闭

相对时间格式化工具函数放到 `src/utils/time.ts`（如无则新建）。

**验证方式**：组件能正确渲染列表，点击卡片触发 onSelect 回调

---

#### 步骤 4：M1 - 对话页集成会话抽屉（DoD-M1-04）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. header 左侧新增「会话」按钮（图标或文字）
2. 引入 SessionDrawer，控制 visible 状态
3. 切换会话后关闭抽屉，消息列表自动刷新
4. 冷启动时从 SecureStore 读取 lastSessionId 恢复

**验证方式**：点击左上角按钮滑出抽屉，切换会话后 UI 正确刷新

---

#### 步骤 5：M2 - 数据层扩展（DoD-M2-01）

**文件**：`src/db/dao/diagnosis-dao.ts`（修改）

新增 `getLatestDiagnosis(sessionId)` 方法，取最新一条诊断结果。

**验证方式**：有诊断数据时返回 DiagnosisRow，无数据时返回 null

---

#### 步骤 6：M2 - SyndromeTag 组件（DoD-M2-02）

**文件**：`src/components/SyndromeTag.tsx`（新建）

症候标签组件，Props:
```typescript
{
  name: string;
  severity: Severity;
  size?: 'sm' | 'md';
}
```

显示：色点 + 名称 + L1/L2/L3，颜色遵循 spec：
- L1: #22c55e（绿）
- L2: #eab308（黄）
- L3: #ef4444（红）

**验证方式**：三种严重度渲染正确

---

#### 步骤 7：M2 - DiagnosisCard 组件（DoD-M2-03）

**文件**：`src/components/DiagnosisCard.tsx`（新建）

诊断卡片组件，Props:
```typescript
{
  diagnosis: DiagnosisResult; // 解析后的结构化结果
  defaultExpanded?: boolean;
}
```

功能：
- 折叠态：标题（📊 本次诊断 · N个问题 · XX%信心）+ 症候标签行
- 展开态：每个症候的证据列表 + 说明 + 建议动作列表
- 点击卡片头部切换展开/折叠
- 内部维护 expanded 状态

**验证方式**：折叠/展开交互正常，数据展示完整

---

#### 步骤 8：M2 - 对话页集成诊断卡片（DoD-M2-04）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. AI 消息下方追加 DiagnosisCard（仅当该消息有对应诊断结果时）
2. 消息发送完成后，调用 `getLatestDiagnosis` 检查是否有新诊断
3. 使用 message.id 关联 diagnosis_results.message_id

**验证方式**：AI 回复含诊断时，消息下方自动出现诊断卡片

---

### 第二批：M3 + M4 + M5（交互闭环 + 智能建议 + 历史追踪）

---

#### 步骤 9：M3 - 状态层扩展（DoD-M3-01）

**文件**：`src/store/chat-store.ts`（修改）

新增：
- state: `activePracticeTask: PracticeTask | null`
- actions: `startPractice(task)` / `submitPractice(content)` / `skipPractice()`

实现逻辑：
- `startPractice` → 调用 `setSubphase('PRACTICE')` + 设置 task
- `submitPractice` → 调用 `setSubphase('FEEDBACK')` + 调用 `sendMessage(练习内容)`
- `skipPractice` → 调用 `setSubphase('DIAGNOSIS')` + 清空 task

**验证方式**：调用对应 action 后 state 和 subphase 正确变化

---

#### 步骤 10：M3 - PracticeTaskCard 组件（DoD-M3-02）

**文件**：`src/components/PracticeTaskCard.tsx`（新建）

练习任务卡组件，Props:
```typescript
{
  task: PracticeTask;
  onSubmit: (content: string) => void;
  onSkip: () => void;
}
```

结构：
- 标题栏：🎯 练习任务 · P2 · PRACTICE
- 任务描述 + 目标说明
- 针对症候：名称 + 严重度标签
- 练习输入区（TextInput，多行）
- 底部按钮：[提交反馈] [跳过]

**验证方式**：组件正常渲染，输入和按钮交互正常

---

#### 步骤 11：M3 - 对话页集成练习任务（DoD-M3-03）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. 诊断卡片下方新增「开始练习」按钮（仅展开态且子阶段为 DIAGNOSIS 时显示）
2. 点击后调用 `startPractice`，在对话流插入 PracticeTaskCard
3. 练习任务卡作为消息列表的特殊 item 渲染（非 message 类型）
4. 提交后子阶段切到 FEEDBACK，AI 反馈完成后子阶段回到 DIAGNOSIS，任务卡消失

**验证方式**：诊断 → 开始练习 → 提交 → 反馈，子阶段流转正确

---

#### 步骤 12：M4 - 态度建议服务（DoD-M4-01）

**文件**：`src/services/attitude-advisor.service.ts`（新建）

规则引擎，输入输出：
```typescript
interface AdvisorInput {
  currentLevel: AttitudeLevel;
  currentPhase: TeachingPhase;
  recentDiagnoses: Array<{ syndromes: Syndrome[] }>; // 最近3次
  recentUserMessages: string[]; // 最近5条用户消息
  lastSwitchRound: number; // 上次切换时的轮次
  currentRound: number; // 当前轮次
  manualOverride: boolean; // 用户是否手动切换过
}

interface AdvisorOutput {
  suggestion: 'upgrade' | 'downgrade' | 'stay';
  targetLevel?: AttitudeLevel;
  reason?: string;
}
```

规则实现（关键词匹配 + 简单计数）：
- 升档规则 3 条 + 降档规则 3 条
- 护栏：边界档位不建议、冷却 3 轮、手动切换后冷却 5 轮

**验证方式**：单元测试覆盖主要规则场景（见步骤 16）

---

#### 步骤 13：M4 - AttitudeSuggestion 组件（DoD-M4-02）

**文件**：`src/components/AttitudeSuggestion.tsx`（新建）

建议卡片组件，Props:
```typescript
{
  suggestion: AttitudeSuggestion;
  onConfirm: () => void;
  onDismiss: () => void;
}
```

结构：
- 💡 语气建议 标题
- 理由描述
- 底部按钮：[切换] [保持]

**验证方式**：组件渲染正常，按钮点击回调正确触发

---

#### 步骤 14：M4 - 对话页集成态度建议（DoD-M4-03）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. 每次诊断完成后，调用 `attitude-advisor` 计算建议
2. 有建议时在诊断卡片下方显示 AttitudeSuggestion
3. 点击「切换」→ 调用 `setAttitude` + 关闭建议 + 记录切换轮次
4. 点击「保持」→ 关闭建议 + 记录轮次（冷却）
5. 用户手动切换态度时，设置 manualOverride 标记

**验证方式**：满足条件时出现建议卡片，切换/保持行为正确

---

#### 步骤 15：M5 - 症候追踪服务（DoD-M5-01）

**文件**：`src/services/syndrome-tracker.service.ts`（新建）

核心方法：
```typescript
// 按症候名称聚合所有诊断历史
function aggregateSyndromeHistory(diagnoses: DiagnosisRow[]): SyndromeHistory[];

// 计算趋势（线性回归斜率）
function calcTrend(severities: Severity[]): 'improving' | 'stable' | 'worsening';

// 严重度数值化
function severityToNumber(s: Severity): number; // L1=1, L2=2, L3=3
```

类型定义：
```typescript
interface SyndromeHistory {
  syndromeName: string;
  currentSeverity: Severity;
  firstAppearedAt: number;
  diagnosisCount: number;
  severityHistory: Array<{ severity: Severity; timestamp: number }>;
  trend: 'improving' | 'stable' | 'worsening';
}
```

趋势判定规则（与 spec 一致）：
- 取最近 3 次做线性回归
- 斜率 < -0.3 → 改善
- 斜率 > 0.3 → 恶化
- 绝对值 ≤ 0.3 → 稳定

**验证方式**：单元测试覆盖趋势计算（见步骤 16）

---

#### 步骤 16：M5 - 迷你趋势图组件（DoD-M5-02）

**文件**：`src/components/MiniTrendChart.tsx`（新建）

纯 SVG/CSS 绘制的迷你趋势点图，Props:
```typescript
{
  data: Severity[]; // 最近 N 次严重度
  width?: number;
  height?: number;
}
```

实现：用 View 绝对定位绘制圆点和连线，或用 react-native-svg（如已安装则用，否则用 View 模拟）。

**验证方式**：传入不同数据，渲染结果与预期一致

---

#### 步骤 17：M5 - 症候趋势列表组件（DoD-M5-03）

**文件**：`src/components/SyndromeTrendList.tsx`（新建）

症候列表组件，Props:
```typescript
{
  data: SyndromeHistory[];
  onSelect: (syndromeName: string) => void;
}
```

每个列表项：
- 症候名称
- 当前严重度 + 趋势箭头（🔽/→/🔼）
- 迷你趋势图（最近 5 次）
- 诊断次数 + 趋势文字（改善/稳定/恶化）

**验证方式**：列表渲染正确，点击触发 onSelect

---

#### 步骤 18：M5 - 症候详情弹窗（DoD-M5-04）

**文件**：`src/components/SyndromeDetailModal.tsx`（新建）

详情弹窗，Props:
```typescript
{
  visible: boolean;
  syndromeName: string;
  history: SyndromeHistory | null;
  onClose: () => void;
}
```

内容：
- 症候名称 + 当前严重度 + 趋势
- 统计数据：首次出现时间、诊断次数
- 📈 严重度变化大图（与迷你图同理，尺寸更大）
- 📝 诊断历史列表（每次的严重度、证据摘要、时间）

**验证方式**：弹窗打开/关闭正常，详情展示完整

---

#### 步骤 19：M5 - 进度详情页集成（DoD-M5-05）

**文件**：`src/app/progress-detail.tsx`（修改）

修改内容：
1. 页面底部新增「症候追踪」板块
2. 调用 syndrome-tracker.service 聚合数据
3. 渲染 SyndromeTrendList
4. 点击症候打开 SyndromeDetailModal
5. 诊断卡片的症候标签也可点击跳转到详情（后续优化，本期仅做列表入口）

**验证方式**：进度页显示症候列表，点击可查看详情

---

#### 步骤 20：单元测试补充（DoD-质量）

**文件**：
- `src/services/attitude-advisor.service.test.ts`（新建）
- `src/services/syndrome-tracker.service.test.ts`（新建）

测试覆盖：
- attitude-advisor：升档规则、降档规则、边界档位、冷却机制，共 8+ 个用例
- syndrome-tracker：聚合逻辑、趋势计算（改善/稳定/恶化），共 5+ 个用例

**验证方式**：`npx jest` 或对应测试命令通过

---

## 复杂度评估

| 维度 | 评估 | 说明 |
|------|------|------|
| 预估改动行数 | ~850 行 | 组件 ~500，服务 ~200，状态层 ~100，DAO ~50 |
| 新增文件数 | 11 个 | 8 组件 + 2 服务 + 1 测试 |
| 修改文件数 | 6 个 | DAO/Store/Service/UI |
| 复杂度判定 | ● 中高 | 模块多但依赖清晰，单个模块复杂度不高 |
| 预估工时 | 2-3 天 | 第一批 1 天，第二批 1.5 天，测试与联调 0.5 天 |

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 8/10 - 分层清晰，复用现有 DAO/Store/Service 模式，新增模块遵循单一职责 | 9/10 - 5 模块完整覆盖体验缺口，形成学习闭环 | CONFIRMED |
| 需求覆盖度 | 9/10 - 26 条功能需求全部有对应实现步骤 | 9/10 - 所有用户故事均有交互落地 | CONFIRMED |
| 复杂度可控 | 7/10 - 文件数多但每个文件职责单一，依赖关系明确 | 8/10 - Out of Scope 边界清晰，不引入范围蔓延 | CONFIRMED |
| 可维护性 | 8/10 - 领域服务封装业务规则，组件可复用，类型定义完整 | 7/10 - 规则引擎可扩展，为后续 ML 模型预留空间 | CONFIRMED |
| 风险可控 | 8/10 - 不涉及表结构变更，回退成本低；确认式设计降低 AI 误判风险 | 8/10 - 分两批交付，第一批可独立验收 | CONFIRMED |

## 决策记录

**决策 1：不改表结构，纯查询扩展**
- 选择：所有 5 个模块均不新增表/字段，靠现有表的 JOIN 和聚合实现
- 理由：Phase 7 是体验深化而非数据模型变更，降低风险和迁移成本
- 影响：M5 的症候聚合需要在 service 层做，性能依赖 diagnosis_results 数据量（预期 < 1000 条可接受）

**决策 2：会话抽屉用 Modal + 动画实现，不引第三方库**
- 选择：用 React Native 内置 Modal + Animated 实现侧滑抽屉
- 理由：项目目前没有引入 react-native-gesture-handler / reanimated，避免新增依赖
- 影响：手势交互体验稍弱，但满足 MVP 需求

**决策 3：诊断卡片与消息关联靠 message_id**
- 选择：diagnosis_results.message_id 关联 messages.id，渲染 AI 消息时查找对应诊断
- 理由：commitDiagnosis 已写入 message_id，数据链路完整
- 影响：需在消息渲染时做一次 O(1) 查找（用 Map 缓存）

**决策 4：练习任务卡走「虚拟消息」方案，不存独立表**
- 选择：任务卡作为消息列表的特殊 item 渲染（非 message 类型），状态存在 chat-store
- 理由：练习内容走正常消息流（存入 messages 表），任务卡本身是 UI 状态，无需持久化
- 影响：刷新页面后任务卡消失（符合预期，子阶段状态从 teaching_state 恢复即可重建）

**决策 5：态度建议用关键词匹配，不上 NLP**
- 选择：纯关键词 + 计数规则，不做语义分析
- 理由：MVP 阶段够用，确认式设计让用户有最终决策权，误判成本低
- 影响：建议准确率有限，但冷却机制可降低打扰频率

**决策 6：迷你趋势图用 View 模拟，不引 SVG 库**
- 选择：用 View 绝对定位画圆点和连线，不引入 react-native-svg
- 理由：趋势图只有 3-5 个点，View 实现足够，避免新增依赖
- 影响：视觉效果稍简单，后续可平滑替换为 SVG

## 回退方案

### 整体回退
如果 Phase 7 整体失败，回退步骤：
1. 移除 11 个新增文件
2. 回滚 6 个修改文件的变更
3. 数据库无迁移，无需回滚
4. SecureStore 中的 lastSessionId 可保留或清理（不影响功能）

### 单模块回退
- **M1 回退**：移除 SessionDrawer + 回滚 chat-store 会话相关代码 + 回滚 basic-dao，对话页恢复无会话按钮状态
- **M2 回退**：移除 DiagnosisCard/SyndromeTag + 回滚 diagnosis-dao 新增方法 + 回滚对话页集成代码
- **M3 回退**：移除 PracticeTaskCard + 回滚 chat-store 练习相关 state/action + 回滚对话页集成代码
- **M4 回退**：移除 AttitudeSuggestion + attitude-advisor.service + 回滚 chat-store + 回滚对话页集成
- **M5 回退**：移除 3 个 M5 组件 + syndrome-tracker.service + 回滚 progress-detail.tsx

## 风险与缓解

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|---------|
| 消息渲染时诊断查找性能问题 | 低 | 中 | 用 Map 缓存 message_id → diagnosis，O(1) 查找 |
| 会话切换时状态不同步 | 中 | 中 | switchSession 内部串行执行，出错时回滚到原会话 |
| 态度建议频繁打扰 | 中 | 低 | 冷却时间 + 确认式设计 + 用户可手动关闭 |
| 症候名称不一致导致追踪断裂 | 中 | 中 | 按 syndrome_id 聚合（比名称可靠），id 不存在时回退到名称模糊匹配 |
| 迷你趋势图视觉效果不达预期 | 低 | 低 | 预留 SVG 替换方案，后续迭代优化 |

## 验收映射表

| 模块 | spec 需求 ID | 实现步骤 | 验证要点 |
|------|------------|---------|---------|
| M1 | M1-01 侧滑面板 | 步骤 3, 4 | 按钮点击→滑出，遮罩→关闭 |
| M1 | M1-02 会话列表 | 步骤 1, 3 | 按时间倒序，显示标题/阶段/预览/时间 |
| M1 | M1-03 切换会话 | 步骤 2, 4 | 点击切换，消息/阶段/态度全部刷新 |
| M1 | M1-04 新建会话 | 步骤 2, 3, 4 | ＋ 按钮新建并自动切换 |
| M1 | M1-05 上次记忆 | 步骤 2, 4 | 冷启动恢复上次会话 |
| M1 | M1-06 当前高亮 | 步骤 3 | 左侧色条 + 不同背景色 |
| M2 | M2-01 自动渲染 | 步骤 5, 8 | AI 回复含诊断时自动出现卡片 |
| M2 | M2-02 折叠展开 | 步骤 7 | 点击头部切换，默认折叠 |
| M2 | M2-03 症候标签 | 步骤 6, 7 | 名称+色标+L1/L2/L3 |
| M2 | M2-04 证据列表 | 步骤 7 | 展开后显示每条证据 |
| M2 | M2-05 说明文字 | 步骤 7 | 症候解释正确展示 |
| M2 | M2-06 建议动作 | 步骤 7 | 2-3 条建议动作 |
| M2 | M2-07 信心度 | 步骤 7 | 百分比显示 |
| M3 | M3-01 开始练习按钮 | 步骤 11 | 诊断卡片下方有按钮 |
| M3 | M3-02 任务卡插入 | 步骤 10, 11 | 点击后插入任务卡，滚动到底 |
| M3 | M3-03 子阶段切换 | 步骤 9, 11 | DIAGNOSIS→PRACTICE→FEEDBACK→DIAGNOSIS |
| M3 | M3-04 练习输入 | 步骤 10 | 任务卡内可输入 |
| M3 | M3-05 提交反馈 | 步骤 9, 11 | 提交后触发 AI 反馈 |
| M3 | M3-06 跳过 | 步骤 9, 11 | 跳过后子阶段回 DIAGNOSIS |
| M3 | M3-07 子阶段指示器 | 已有 + 步骤 11 | 顶部实时显示 |
| M4 | M4-01 规则引擎 | 步骤 12 | 输出 switch/stay + 理由 |
| M4 | M4-02 建议提示 | 步骤 13, 14 | 诊断卡片旁出现建议卡片 |
| M4 | M4-03 确认切换 | 步骤 14 | 点击切换后档位真实变化 |
| M4 | M4-04 保持忽略 | 步骤 14 | 点击保持后关闭，冷却期内不出现 |
| M4 | M4-05 冷却机制 | 步骤 12, 14 | 3 轮/5 轮冷却 |
| M4 | M4-06 边界限制 | 步骤 12 | 最低档不建议降，最高档不建议升 |
| M5 | M5-01 症候列表 | 步骤 15, 17, 19 | 显示所有出现过的症候 |
| M5 | M5-02 迷你趋势图 | 步骤 16, 17 | 最近 5 次点图 |
| M5 | M5-03 趋势方向 | 步骤 15, 17 | 改善/稳定/恶化 + 箭头 |
| M5 | M5-04 症候详情 | 步骤 18, 19 | 点击查看完整历史 |
| M5 | M5-05 诊断历史 | 步骤 15, 18 | 详情页列出每次诊断 |
| M5 | M5-06 统计数据 | 步骤 15, 18 | 首次出现时间、诊断次数 |

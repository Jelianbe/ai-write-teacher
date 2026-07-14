# 展示层现状报告

> 生成日期：2026-07-14
> 范围：`src/components/` 下 12 个展示层组件 + 相关服务/Store/页面
> 版本：基于当前代码库完整摸底

---

## 目录

1. [组件清单](#1-组件清单)
2. [组件详细分析](#2-组件详细分析)
3. [后端数据 → UI 映射矩阵](#3-后端数据--ui-映射矩阵)
4. [缺失的交互点清单](#4-缺失的交互点清单)
5. [数据流汇总：链路完整性分析](#5-数据流汇总链路完整性分析)
6. [结论与优先级建议](#6-结论与优先级建议)

---

## 1. 组件清单

| # | 组件名 | 展示内容 | 数据来源 | 有弹窗/Modal | 交互方式 |
|---|--------|----------|----------|-------------|---------|
| C1 | [SyndromeTag](file:///d:/teacher/yuesheng-android/src/components/SyndromeTag.tsx) | 症候名称 + 严重度(L1/L2/L3) + 色点 | props: `name: string`, `severity: Severity` | 无 | 纯展示 |
| C2 | [AttitudeSuggestionBanner](file:///d:/teacher/yuesheng-android/src/components/AttitudeSuggestionBanner.tsx) | 态度建议横幅：方向(⬆/⬇)、理由、切换按钮/暂不 | props: `suggestion: AttitudeSuggestion` (来自 chat-store) | 无 | onAccept / onDismiss 回调 |
| C3 | [AttitudeIndicator](file:///d:/teacher/yuesheng-android/src/components/AttitudeIndicator.tsx) | 当前态度档位(豆包/月笙/老师) + 色点 | props: `currentAttitude`, 配置来自 `attitude-rhythm.json` | 底部 Modal 选择器 | 点击展开选择器 → 选择切换 |
| C4 | [PracticeTaskCard](file:///d:/teacher/yuesheng-android/src/components/PracticeTaskCard.tsx) | 练习任务：症候标签 + 任务描述 + 目标 + 文本框 + 提交/跳过 | props: `task: PracticeTask` (来自 chat-store) | 无 | 输入文本 → onSubmit；跳过 → onSkip |
| C5 | [SyndromeTrendList](file:///d:/teacher/yuesheng-android/src/components/SyndromeTrendList.tsx) | 症候趋势列表：每个项含 SyndromeTag + 出现次数 + MiniTrendChart + 趋势标签 | `loadSyndromeTrends()` 从 `diagnosis_results` 聚合 | 无，但 onSelect 弹出详情 | 点击项触发 onSelect |
| C6 | [MiniTrendChart](file:///d:/teacher/yuesheng-android/src/components/MiniTrendChart.tsx) | 小型柱状图：历史severity变化(绿色L1/黄色L2/红色L3) | props: `points: SyndromeTrendPoint[]` | 无 | 纯展示 |
| C7 | [ProgressCard](file:///d:/teacher/yuesheng-android/src/components/ProgressCard.tsx) | 学习进度卡片：阶段标签 + 完成度% + 进度条 + 问题统计(总/已解决/待改进) + 诊断次数 | `getProgressSummary()` from `progress-service` | 无 | onPress 跳转到 progress-detail |
| C8 | [DiagnosisCard](file:///d:/teacher/yuesheng-android/src/components/DiagnosisCard.tsx) | 诊断结果卡片：症候标签行 + 展开后细节(证据/解释) + 建议动作 + "开始练习"/"跳转到章节"按钮 | props: `syndromes`, `suggestedActions`, `confidence` (来自 chat-store 的 latestDiagnosis) | 无（展开/折叠动画） | 点击 header 展开/折叠；按钮触发回调 |
| C9 | [TaskPanel](file:///d:/teacher/yuesheng-android/src/components/TaskPanel.tsx) | 活跃问题列表：每个项含严重度色点 + 名称 + "完成"按钮 | `listActiveProblems()` from `diagnosis-dao` | 无 | 点击"完成" → onMarkComplete |
| C10 | [SyndromeDetailModal](file:///d:/teacher/yuesheng-android/src/components/SyndromeDetailModal.tsx) | 症候详情底部弹窗：统计数据(出现次数/趋势/首次发现) + 趋势图 + 诊断记录列表 | props: `syndrome: SyndromeTracked`, 数据来自 `loadSyndromeTrends()` | 底部 Modal | 点击遮罩/关闭按钮关闭 |
| C11 | [SubphaseIndicator](file:///d:/teacher/yuesheng-android/src/components/SubphaseIndicator.tsx) | 当前教学子阶段标签(诊断中/练习中/反馈中) + 色点 | props: `subphase: TeachingSubphase` (来自 chat-store) | 无 | 纯展示 |
| C12 | [SessionDrawer](file:///d:/teacher/yuesheng-android/src/components/SessionDrawer.tsx) | 会话列表侧滑抽屉：每个项显示标题 + 阶段标签 + 预览 + 时间 + 新建按钮 | `listSessionsWithPhase()` from `basic-dao`，通过 chat-store 传递 | 右侧滑出 Drawer | 点击项 → onSelect 切换会话；点击 + → onCreate |

---

## 2. 组件详细分析

### C1. SyndromeTag

- **职责**：最基础的症候标签原子组件，被 6 个其他组件复用（DiagnosisCard、PracticeTaskCard、SyndromeTrendList、SyndromeDetailModal、ChatPage、SyndromeDetailModal）
- **变体**：`size: 'sm' | 'md'`，支持小号/中号
- **色系**：L1=绿色、L2=黄色、L3=红色
- **无副作用**：纯展示，无任何事件回调

### C2. AttitudeSuggestionBanner

- **职责**：当 `attitude-advisor.service` 判断需要切换态度时，展示横幅建议
- **触发条件**：`messageCount >= 5` + 冷却期 10 分钟 + 根据严重度、反馈次数、阶段判断
- **数据流**：chat-store.suggestAttitude() → store 写入 attitudeSuggestion → ChatPage 渲染 Banner

### C3. AttitudeIndicator

- **职责**：Header 右上角显示当前态度档位，并提供切换交互
- **数据源**：`attitude-rhythm.json` 配置 - 定义了每种态度的 label、color、toneDescription
- **副作用**：选择后调用 `chat-store.setAttitude()` → 持久化到 teaching_state 表
- **注意**：这是一个"既有展示又有操作"的组件，直接修改后端数据

### C4. PracticeTaskCard

- **职责**：在 P2 训练阶段展示练习任务卡片，收集学员作答
- **数据流**：`chat-store.startPractice(task)` → store.activePracticeTask 设值 → 页面渲染 → 提交 → `chat-store.submitPractice(content)` → sendMessage 并设 subphase='FEEDBACK'
- **注意**：只在聊天流中作为 AI 回复气泡的一部分渲染，不是独立页面

### C5. SyndromeTrendList + C6. MiniTrendChart

耦合使用：
- SyndromeTrendList 使用 `loadSyndromeTrends()` 加载数据，渲染列表
- 每项内嵌 MiniTrendChart 展示最近 5 次诊断的严重度变化
- 趋势计算在 `syndrome-tracker.service` 中（前半段平均 vs 后半段平均，阈值 0.3）
- **未启用优化**：`scrollEnabled={false}`（放在外部 ScrollView 中）

### C7. ProgressCard

- **职责**：书架页顶部展示学习进度概览
- **数据量**：通过 `getProgressSummary(sessionId)` 从 3 个 DAO 调用聚合（teaching_state + active_problem + diagnosis_results）
- **导航**：onPress → router.push 到 `/progress-detail`
- **注意**：目前只在 [bookshelf.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/bookshelf.tsx) 中使用

### C8. DiagnosisCard

- **职责**：在聊天流中展示最新诊断结果，是最复杂的展示组件
- **展示结构**：
  - Header：问题数 + 信心百分比 + 展开箭头（带旋转动画）
  - 标签行：水平滚动 SyndromeTag
  - 展开区：每个症候有证据引用 + 解释 + 建议动作 + 操作按钮
- **操作按钮**：阶段性可见——`showStartPractice`（P2 + DIAGNOSIS 子阶段时）、`showJumpButton`（有章节引用时）
- **动画**：展开/折叠使用 `Animated.Value` 控制透明度 + 旋转

### C9. TaskPanel

- **职责**：P2 阶段的可切换任务面板，列出所有 active_problem 并提供标记完成
- **数据流**：标记完成 → `resolveProblem(sessionId, syndromeId)` → 更新 active_problem 状态为 resolved
- **使用场景**：ChatPage 中 P2 阶段点击"任务(N)"按钮切换显示/隐藏

### C10. SyndromeDetailModal

- **职责**：点击 SyndromeTrendList 项后弹出的底部面板，展示症候的完整追踪信息
- **展示内容**：出现次数、趋势标签、首次发现时间、趋势图（宽版 200x60）、诊断记录列表
- **数据来源**：SyndromeTracked 接口，由 `loadSyndromeTrends()` 聚合

### C11. SubphaseIndicator

- **职责**：Header 上显示当前子阶段
- **简单实现**：3 种状态（DIAGNOSIS=蓝、PRACTICE=橙、FEEDBACK=绿），纯展示

### C12. SessionDrawer

- **职责**：会话列表管理（切换/新建），类似于聊天应用的侧边栏
- **动画**：slideIn/slideOut 使用 Animated 驱动
- **数据**：`SessionWithPhase` = session 行 + 关联的 current_phase（通过 JOIN teaching_state 获取）
- **空状态**：使用 EmptyState 组件展示

---

## 3. 后端数据 → UI 映射矩阵

### 3.1 有 UI 映射的数据

| 后端数据 | 来源表/服务 | 对应 UI 组件 | 完整度 |
|----------|------------|-------------|--------|
| 症候列表 (syndrome_id, name, severity, evidence, explanation) | `diagnosis_results.syndromes` | SyndromeTag (标签) + DiagnosisCard (完整) | ✅ 完整 |
| 诊断信心 (confidence) | `diagnosis_results.confidence` | DiagnosisCard header | ✅ 完整 |
| 建议动作 (suggested_actions) | `diagnosis_results.suggested_actions` | DiagnosisCard 展开区 | ✅ 完整 |
| 活跃问题列表 (active_problem) | `active_problem` 表 | TaskPanel | ✅ 完整 |
| 学习进度汇总 | `progress-service.getProgressSummary()` | ProgressCard | ✅ 完整 |
| 教学阶段 (current_phase) | `teaching_state` 表 | ProgressCard + SessionDrawer + ChatPage Header | ✅ 完整 |
| 教学子阶段 (current_subphase) | `teaching_state` → chat-store | SubphaseIndicator | ✅ 完整 |
| 态度档位 (attitude_level) | `teaching_state` 表 | AttitudeIndicator | ✅ 完整 |
| 态度建议 | `attitude-advisor.service` | AttitudeSuggestionBanner | ✅ 完整 |
| 症候趋势 (syndrome trends) | `syndrome-tracker.service` (从 diagnosis_results 聚合) | SyndromeTrendList + MiniTrendChart + SyndromeDetailModal | ✅ 完整 |
| 会话列表 | `basic-dao.listSessionsWithPhase()` | SessionDrawer | ✅ 完整 |
| 诊断历史列表 | `progress-service.getDiagnosisHistory()` | progress-detail 页面（内联渲染，无独立组件） | ✅ 完整但未封装 |
| 问题统计 | `progress-service.getProblemStats()` | progress-detail 页面（内联渲染） | ✅ 完整但未封装 |
| 学习报告 (生成式) | `progress-service.generateReport()` | progress-detail 页面（纯文本展示） | ✅ 完整 |
| 练习任务 | chat-store PracticeTask | PracticeTaskCard | ✅ 完整 |
| 引用/章节信息 | `reference-dao` | ChatPage 面包屑/引用栏 | ✅ 完整 |

### 3.2 无 UI 映射的数据（缺失）

| 后端数据 | 来源 | 说明 | 优先级判断 |
|----------|------|------|-----------|
| **学员画像** (StudentProfile) | `student-profile.ts` → `buildStudentContext()` | 输出 proficiency, cognitiveStyle, syndromeProfile, teachingState, stagnation 等，但**仅作为 LLM context 使用**，无任何可视化 UI | 🔴 高 |
| **症候教学状态** (TeachingState: identified/in_progress/consolidating/mastered) | `student-profile.ts` 计算 | 每个症候有教学状态，但 SyndromeTag/DiagnosisCard 均未展示此状态 | 🔴 高 |
| **多轮评估结果** | `training-evaluation.ts` skill | 改善/恶化/稳定的综合判断结果，无 UI 展示 | 🔴 高 |
| **训练达标率** (pass_rate) | `training-evaluation.ts` + `training-loop.ts` | 最近 5 次训练的达标次数比，无 UI | 🔴 高 |
| **训练子维度聚焦点** (sub_dimension) | `training-evaluation.ts` 层4 | 每个症候有多个子维度，训练时选择精确切入点，无 UI 跟踪 | 🟡 中 |
| **FSRS 调度数据** (stability, rating, interval) | `fsrs-scheduler.ts` | 间隔重复调度数据，无 UI | 🟡 中 |
| **教学策略效果历史** | `student-profile.ts` → `buildStrategyEffectiveness()` | 过去各教学方式的效果记录，仅用于 LLM context | 🟡 中 |
| **停滞检测** (stagnation) | `student-profile.ts` → `detectStagnation()` | 检测到停滞时会输出原因，无 UI 告警 | 🟡 中 |
| **诊断确认/质疑** (confirm/dispute) | `diagnosis-dao.ts` → `confirmDiagnosis()` / `disputeDiagnosis()` | 数据库层有完整方法，但 UI 上无"学员确认诊断"的交互入口 | 🔴 高 |
| **训练 FSRS rating** (1-4) | `training-loop.ts` 阶段4 + `fsrs-scheduler.ts` | 训练达标后记录的 FSRS rating，无 UI | 🟡 中 |

---

## 4. 缺失的交互点清单

参考 Phase 3 展示层摸底需求 + `training-evaluation.ts` 新概念，以下交互点当前完全缺失：

### 4.1 诊断确认流程（🔴 高优先级）

```
后端已有: confirmDiagnosis() / disputeDiagnosis() 方法
UI 缺失: 
  - 诊断结果展示后，无"确认诊断" / "质疑诊断" 按钮
  - 无法让学员对 AI 诊断结果给出反馈
  - 诊断置信度只是展示，没有闭环确认机制
```

### 4.2 症候教学状态可视化（🔴 高优先级）

```
后端数据: teachingState ∈ {identified, in_progress, consolidating, mastered}
UI 缺失:
  - SyndromeTag 不显示教学状态
  - SyndromeDetailModal 不显示教学状态
  - SyndromeTrendList 不显示教学状态
  - 无"已掌握"的视觉标记
  - 无 consolidating 状态的进度提示
```

### 4.3 多轮评估结果面板（🔴 高优先级）

```
概念来源: training-evaluation.ts 第二部分
UI 缺失:
  - 无综合趋势判断的专用展示组件（改善↑/稳定→/恶化↓）
  - 无"严重度趋势 + 训练达标率 + FSRS稳定性"三维对比视图
  - 无恶化检测的告警展示
  - training-evaluation.ts 的 [EVALUATION] JSON 输出只在 LLM 内部使用，无 UI 消费
```

### 4.4 学员画像可视化（🔴 高优先级）

```
后端服务: student-profile.ts -> buildStudentContext()
产出数据:
  - proficiency (beginner/intermediate/advanced)  + confidence
  - cognitiveStyle (analytical/intuitive/mixed) + confidence
  - syndromeProfile 完整聚合
  - stagnation 检测结果
UI 缺失:
  - 无"写手等级"展示
  - 无认知风格展示
  - 无症候聚合视图（全部症候概览，含 teachingState）
  - 无停滞预警横幅
```

### 4.5 训练子维度追踪（🟡 中优先级）

```
概念来源: training-evaluation.ts 层4
数据: 每个症候有多个子维度（如 P003 有3个子维度）
UI 缺失:
  - 训练时不知道当前聚焦哪个子维度
  - 无法查看各子维度的训练历史
  - 无法追踪子维度切换
```

### 4.6 FSRS 状态展示（🟡 中优先级）

```
服务: fsrs-scheduler.ts
概念: stability, difficulty, due date, interval
UI 缺失:
  - 无复习计划视图
  - 无间隔展示
  - 无可视化 next review 时间
```

### 4.7 训练循环阶段指示器（🟡 中优先级）

```
概念: training-loop.ts 四阶段模型
当前 UI:
  - 仅展示 subphase（DIAGNOSIS/PRACTICE/FEEDBACK）
  - 但训练循环内部有阶段1-4，无对应 UI
  - 学员无法感知"当前处于训练的第几步"
```

### 4.8 进步对比视图（🟡 中优先级）

```
需求: "进步可视化" (core-product-identity.ts H-✓④)
UI 缺失:
  - 无法并排对比两次诊断结果
  - 无法查看"一个月前的症候 vs 现在的症候"
  - 无法量化进步（"L3→L1 改善"缺少庆祝性反馈）
```

---

## 5. 数据流汇总：链路完整性分析

### 完整链路：诊断 → 确认 → 训练 → 评估 → 展示

```
[诊断] ──→ [确认] ──→ [训练] ──→ [评估] ──→ [展示]
```

#### 环节 1：诊断（Diagnosis）

```
用户文本 → LLM诊断 → 结构化输出(DiagnosisResult)
           ↓
     commitDiagnosis() 落库
           ↓
     diagnosis_results + active_problem 写入
           ↓
     ✅ DiagnosisCard 展示症候列表 + 证据 + 建议
```

**状态：✅ 完整**

#### 环节 2：确认（Confirmation）

```
DiagnosisCard 展示后
           ↓
     应有"确认/质疑"交互
           ↓
     confirmDiagnosis() / disputeDiagnosis()
           ↓
     teaching_history 记录
```

**状态：❌ 缺失（有后端方法，无 UI 交互）**

#### 环节 3：训练（Training）

```
确认后 → startPractice() 创建 PracticeTask
           ↓
     ✅ PracticeTaskCard 展示任务
           ↓
     学员作答 → submitPractice()
           ↓
     ✅ 提交后进入 FEEDBACK 子阶段
           ↓
     训练循环阶段3：达标/部分达标/未达标
           ↓
     ❌ 无 UI 展示评估结果
           ↓
     训练循环阶段4：FSRS rating 记录
           ↓
     ❌ 无 UI 展示记录状态
```

**状态：⚠️ 部分（练习任务的输入/提交有UI，但训练评估结果和FSRS记录无UI）**

#### 环节 4：评估（Evaluation）

```
多轮数据累积
           ↓
     training-evaluation.ts 综合判断
           ↓
     改善/恶化/稳定 + teachingState 变化
           ↓
     ❌ 无 UI 展示评估结论
           ↓
     ❌ 无"恶化检测"告警展示
```

**状态：❌ 缺失（评估逻辑在 LLM skill 中，但结果无 UI 消费）**

#### 环节 5：展示（Display / Progress Visualization）

```
ProgressSummary → ProgressCard ✅
DiagnosisHistory → progress-detail ✅（内联渲染）
ProblemStats → progress-detail ✅（内联渲染）
SyndromeTrends → SyndromeTrendList + SyndromeDetailModal ✅
StudentProfile → ❌ 无 UI
TrainingEvaluation → ❌ 无 UI
```

**状态：⚠️ 部分（基础进度数据有UI，画像和评估数据无UI）**

#### 完整链路总结

| 链路环节 | 有 UI？ | 说明 |
|----------|---------|------|
| 诊断 → 展示结果 | ✅ | DiagnosisCard |
| 诊断 → 落库 | ✅ | commitDiagnosis |
| 诊断 → 确认交互 | ❌ | 无确认/质疑按钮 |
| 确认 → 训练触发 | ✅ | startPractice |
| 训练 → 任务展示 | ✅ | PracticeTaskCard |
| 训练 → 评估反馈 | ⚠️ | 只有提交动作，无达标状态展示 |
| 训练 → FSRS 记录 | ❌ | 无 UI |
| 多轮评估 → 展示 | ❌ | 完全缺失 |
| 画像 → 展示 | ❌ | 完全缺失 |
| 画像 → LLM context | ✅ | 仅服务端使用 |
| 进度 → 概览展示 | ✅ | ProgressCard |
| 进度 → 详情展示 | ✅ | progress-detail 页面 |
| 趋势 → 追踪展示 | ✅ | SyndromeTrendList |
| 会话管理 | ✅ | SessionDrawer |

---

## 6. 结论与优先级建议

### 关键发现

1. **展示层组件复用率高**：SyndromeTag 被 6 个组件复用，MiniTrendChart 被 2 个组件复用，架构良好
2. **聊天主流程 UI 相对完整**：诊断→练习的闭环在聊天界面中有完整交互
3. **画像和评估是最大缺口**：`student-profile.ts` 产出了完整画像数据（proficiency、cognitiveStyle、syndromeProfile、stagnation、teachingState），但无任何可视化 UI
4. **训练结果无反馈 UI**：学员提交练习后，无法看到"达标/部分达标/未达标"的明确反馈
5. **进步可视化不足**：core-product-identity 的 H-✓④ "进步可视化"落地较弱
6. **确认闭环缺失**：诊断结果没有学员确认/质疑机制

### 建议优先级

| 优先级 | 缺失点 | 建议行动 |
|--------|--------|---------|
| P0 | 诊断确认交互 | 在 DiagnosisCard 中增加"确认/质疑"按钮，调用 confirmDiagnosis/disputeDiagnosis |
| P0 | 画像可视化 | 基于 student-profile.ts 的数据，创建 ProfileSummaryCard 组件（写手等级、认知风格、症候聚合） |
| P0 | 教学状态展示 | 在 SyndromeTag 或 SyndromeDetailModal 中增加 teachingState 的 visual hint |
| P1 | 训练结果反馈 | PracticeTaskCard 提交后增加达标/部分达标/未达标的视觉反馈 |
| P1 | 多轮评估面板 | 在 progress-detail 页面集成 training-evaluation.ts 的综合判断展示 |
| P1 | 恶化检测告警 | 停滞/恶化时在聊天界面展示告警横幅（类似 AttitudeSuggestionBanner 模式） |
| P2 | 子维度追踪 | 在 SyndromeDetailModal 中增加子维度训练历史 |
| P2 | FSRS 状态 | 在进度页增加复习调度概览 |
| P2 | 进步对比 | 提供"前后对比"视图，展示症候变化历程 |

---

*报告结束*

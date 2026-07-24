# T-038 触控目标合规（批次 2b：chat + shared 约 21 处）— 执行交接文档

## 任务来源
- 整改清单 §P3：`T-038 触控目标合规`
- 批次 1 已完成（commit 53c6480，22 处 hitSlop + Toast 调整）
- 批次 2a 已完成（commit c8aeb2a，18 处 hitSlop，P0 严重不足）
- 批次 2 调研发现实际 82 处不合规，拆为 3 子批次：
  - **批次 2b（本任务）**：chat + shared 约 21 处
  - 批次 2c：diagnosis + manuscript + modals + reference + profile + app 约 41 处

## 决策来源
- 主对话 2026-07-21 决策：82 处分 3 批，本批次做 chat + shared 约 21 处
- **优先 hitSlop 修复策略**：不动 style、不影响视觉、不破坏布局
- 排除批 2a 已做文件：MessageBubble.tsx（3 处）、PageHeader.tsx（1 处 rightBtn）、Breadcrumb.tsx（1 处）

## 批次 2b 范围（21 处 hitSlop，分布在 14 个文件）

### chat/ 目录（16 处，13 个文件）

#### 2b-1: QuickChips.tsx（1 处，高复杂度）
- 文件：`src/components/chat/QuickChips.tsx`
- 第 33-40 行 `styles.chip`（paddingHorizontal: spacing.lg=16, paddingVertical: spacing.md=8, height: 40 → 高 40）：加 `hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}`
- **复杂度说明**：Chip 群组横向排列，高度 40 不足 44

#### 2b-2: AttitudeIndicator.tsx（1 处，高复杂度）
- 文件：`src/components/chat/AttitudeIndicator.tsx`
- 第 56-60 行 `styles.indicator`（paddingHorizontal: spacing.base=12, paddingVertical: spacing.sm2=6 → 高 ~30）：加 `hitSlop={{ top: 7, bottom: 7, left: 2, right: 2 }}`
- **复杂度说明**：indicator 高度严重不足
- **注意**：第 86-90 行 `styles.option`（高 ~46）已达标，不需要 hitSlop

#### 2b-3: ChatHeader.tsx（1 处）
- 文件：`src/components/chat/ChatHeader.tsx`
- 第 166 行 `styles.subphaseSwitchBtn`（paddingHorizontal: spacing.md2=10, paddingVertical: 6 → 高 ~30）：加 `hitSlop={{ top: 7, bottom: 7, left: 2, right: 2 }}`
- **注意**：backButton（width: 44, height: 44）和 moreButton（width: 44, height: 44）已达标；menuAction（paddingVertical: 14）已达标
- **项目级约束**：T-031/T-032 留下"ChatHeader 组件 props 必须不删除"约束。本任务只动 hitSlop，不动 props

#### 2b-4: MessageList.tsx（2 处）
- 文件：`src/components/chat/MessageList.tsx`
- 第 188 行 `styles.deleteCancelButton`（paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`
- 第 194 行 `styles.deleteConfirmButton`：同上 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`

#### 2b-5: AttitudeSuggestionBanner.tsx（2 处）
- 文件：`src/components/chat/AttitudeSuggestionBanner.tsx`
- 第 53 行 `styles.acceptButton`（paddingHorizontal: 14, paddingVertical: spacing.sm2=6 → 高 ~30）：加 `hitSlop={{ top: 7, bottom: 7, left: 0, right: 0 }}`
- 第 60 行 `styles.dismissButton`：同上 `hitSlop={{ top: 7, bottom: 7, left: 0, right: 0 }}`

#### 2b-6: TaskPanel.tsx（1 处）
- 文件：`src/components/chat/TaskPanel.tsx`
- 第 73 行 `styles.completeButton`（paddingHorizontal: spacing.base=12, paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2b-7: message-cards/PhaseUpgradeCard.tsx（2 处）
- 文件：`src/components/chat/message-cards/PhaseUpgradeCard.tsx`
- 第 50 行 `styles.continueButton`（paddingVertical: CARD.buttonPaddingVertical=14 → 高 ~38）：加 `hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}`
- 第 59 行 `styles.viewProfileButton`：同上 `hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}`

#### 2b-8: message-cards/PhaseSummaryCard.tsx（3 处）
- 文件：`src/components/chat/message-cards/PhaseSummaryCard.tsx`
- 第 116 行 `styles.primaryButton`（paddingVertical: 14 → 高 ~38）：加 `hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}`
- 第 125 行 `styles.secondaryButton`（paddingVertical: 12 → 高 ~36）：加 `hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}`
- 第 133 行 `styles.secondaryButton`：同上 `hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}`

#### 2b-9: message-cards/PartialAgreementCard.tsx（1 处）
- 文件：`src/components/chat/message-cards/PartialAgreementCard.tsx`
- 第 91 行 `styles.quickOptionButton`（paddingHorizontal: spacing.base=12, paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- **注意**：skipButton 和 submitButton（paddingVertical: spacing.lg=16 → 高 ~46）已达标

#### 2b-10: message-cards/DiagnosisFailedCard.tsx（2 处）
- 文件：`src/components/chat/message-cards/DiagnosisFailedCard.tsx`
- 第 57 行 `styles.addContentButton`（paddingVertical: 14 → 高 ~38）：加 `hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}`
- 第 65 行 `styles.continueButton`：同上 `hitSlop={{ top: 3, bottom: 3, left: 0, right: 0 }}`

### shared/ 目录（5 处，4 个文件）

#### 2b-11: EmptyState.tsx（2 处）
- 文件：`src/components/shared/EmptyState.tsx`
- 第 42 行 `styles.ctaButton`（paddingHorizontal: spacing.xxl-spacing.md=24, paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`
- 第 47 行 `styles.secondaryButton`：同上 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`

#### 2b-12: ErrorState.tsx（1 处）
- 文件：`src/components/shared/ErrorState.tsx`
- 第 27 行 `styles.retryButton`（paddingHorizontal: spacing.xxl=32, paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`

#### 2b-13: MilestoneCelebration.tsx（1 处）
- 文件：`src/components/shared/MilestoneCelebration.tsx`
- 第 166 行 `styles.continueBtn`（paddingHorizontal: spacing.xxl=32, paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`

#### 2b-14: ErrorBoundary.tsx（1 处，特殊）
- 文件：`src/components/shared/ErrorBoundary.tsx`
- 第 62 行 `styles.retryButton`（paddingHorizontal: spacing.xxxl-spacing.md=32, paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`
- **特殊说明**：ErrorBoundary 是 Class 组件包装为函数组件（T-034 批 4b 模式 D）。hitSlop 加在 ErrorBoundaryInner 的 render 方法 JSX 内 TouchableOpacity 上，不影响包装策略

## 实际批次 2b 范围

**21 处 hitSlop 新增**，分布在 **14 个文件**（chat/ 10 个 + shared/ 4 个）。

## 改动方案

### 步骤 1：chat/ 高复杂度组件（2 处）
按 2b-1 + 2b-2 改造 QuickChips 和 AttitudeIndicator。

### 步骤 2：chat/ 普通组件（5 处）
按 2b-3 + 2b-4 + 2b-5 + 2b-6 改造 ChatHeader、MessageList、AttitudeSuggestionBanner、TaskPanel。

### 步骤 3：chat/message-cards/（8 处）
按 2b-7 + 2b-8 + 2b-9 + 2b-10 改造 4 个 message-cards 组件。

### 步骤 4：shared/（5 处）
按 2b-11 + 2b-12 + 2b-13 + 2b-14 改造 EmptyState、ErrorState、MilestoneCelebration、ErrorBoundary。

### 步骤 5：四闸验证 + commit
- 跑 tsc / ESLint / Jest / 文档同步
- 关键验证：
  - 所有现有测试仍通过（60 suites / 1318 tests）
  - 14 个组件对外 API 全部不变
  - 视觉无变化（hitSlop 不影响视觉）
  - ChatHeader props 不变（T-031/T-032 约束）
  - ErrorBoundary Class 组件包装策略不受影响
- commit message：
  ```
  T-038: 触控合规批次 2b（chat + shared 21 处 hitSlop）

  任务ID: T-038
  决策来源: dev-docs/handoff/tasks/T-038-触控-批次2b-chat-shared.md

  变更摘要:
  - 21 处 hitSlop 新增，分布在 14 个文件
  - chat/ 目录 16 处（含 2 处高复杂度：QuickChips/AttitudeIndicator）
  - shared/ 目录 5 处（含 ErrorBoundary Class 组件 retryButton）
  - 仅用 hitSlop，不改 style，不影响视觉

  四闸验证结果:
  - tsc: 0 errors
  - ESLint: 0 problems
  - Jest: 60 suites / 1318 tests
  - 文档同步: 系统锐评与整改清单.md T-038 标注批 2b 完成
  ```

## 文件清单

### 修改（14 个）
- chat/：QuickChips / AttitudeIndicator / ChatHeader / MessageList / AttitudeSuggestionBanner / TaskPanel / message-cards/PhaseUpgradeCard / message-cards/PhaseSummaryCard / message-cards/PartialAgreementCard / message-cards/DiagnosisFailedCard
- shared/：EmptyState / ErrorState / MilestoneCelebration / ErrorBoundary

### 整改清单标注
- `系统锐评与整改清单.md` T-038 状态保持 `[ ]`（批 2b 完成，整体未完成），添加注释"批 2b chat + shared 完成 commit <hash>（21 处 hitSlop，14 文件），批 2c 待做"

## 验收标准（功能验收）

1. ✅ QuickChips.tsx chip 加 hitSlop（4/4/0/0）
2. ✅ AttitudeIndicator.tsx indicator 加 hitSlop（7/7/2/2）
3. ✅ ChatHeader.tsx subphaseSwitchBtn 加 hitSlop（7/7/2/2）
4. ✅ ChatHeader props 不变（T-031/T-032 约束）
5. ✅ MessageList.tsx deleteCancelButton 加 hitSlop（2/2/0/0）
6. ✅ MessageList.tsx deleteConfirmButton 加 hitSlop（2/2/0/0）
7. ✅ AttitudeSuggestionBanner.tsx acceptButton 加 hitSlop（7/7/0/0）
8. ✅ AttitudeSuggestionBanner.tsx dismissButton 加 hitSlop（7/7/0/0）
9. ✅ TaskPanel.tsx completeButton 加 hitSlop（6/6/2/2）
10. ✅ PhaseUpgradeCard.tsx continueButton 加 hitSlop（3/3/0/0）
11. ✅ PhaseUpgradeCard.tsx viewProfileButton 加 hitSlop（3/3/0/0）
12. ✅ PhaseSummaryCard.tsx primaryButton 加 hitSlop（3/3/0/0）
13. ✅ PhaseSummaryCard.tsx secondaryButton ×2 加 hitSlop（4/4/0/0）
14. ✅ PartialAgreementCard.tsx quickOptionButton 加 hitSlop（6/6/2/2）
15. ✅ DiagnosisFailedCard.tsx addContentButton 加 hitSlop（3/3/0/0）
16. ✅ DiagnosisFailedCard.tsx continueButton 加 hitSlop（3/3/0/0）
17. ✅ EmptyState.tsx ctaButton 加 hitSlop（2/2/0/0）
18. ✅ EmptyState.tsx secondaryButton 加 hitSlop（2/2/0/0）
19. ✅ ErrorState.tsx retryButton 加 hitSlop（2/2/0/0）
20. ✅ MilestoneCelebration.tsx continueBtn 加 hitSlop（2/2/0/0）
21. ✅ ErrorBoundary.tsx retryButton 加 hitSlop（2/2/0/0）
22. ✅ ErrorBoundary Class 组件包装策略不受影响（T-034 批 4b 模式 D）
23. ✅ 14 个组件对外 API 全部不变
24. ✅ 现有所有测试仍通过（60 suites / 1318 tests）
25. ✅ 四闸全绿
26. ✅ 整改清单 T-038 标注批 2b 完成 + commit hash
27. ✅ commit message 含任务 ID `T-038`
28. ✅ 未引入新依赖

## 约束条件（禁止行为）

- ❌ 禁止修改批次 2b 范围以外文件（除整改清单外）
- ❌ 禁止修改 14 个组件的对外 API（props/导出名不变）
- ❌ 禁止修改任何调用方文件
- ❌ 禁止"顺手优化"非本任务范围的代码
- ❌ 禁止引入新依赖
- ❌ 禁止改变任何组件的现有功能/交互/视觉（仅加 hitSlop）
- ❌ 禁止修改 __tests__/ 下测试文件
- ❌ 禁止修改 ChatHeader 的 props（T-031/T-032 项目级约束）
- ❌ 禁止修改 ErrorBoundary 的 Class 组件结构和包装策略（T-034 批 4b 约束）
- ❌ 禁止修改批次 1/2a 已完成的文件
- ❌ 禁止改 style（仅加 hitSlop）

## 风险提示

1. **ChatHeader 项目级约束**：T-031/T-032 留下"ChatHeader 组件 props 必须不删除"约束。本任务只动 hitSlop，不动 props。backButton（44×44）和 moreButton（44×44）已达标，menuAction 已达标，仅 subphaseSwitchBtn 需加 hitSlop
2. **ErrorBoundary Class 组件特殊处理**：ErrorBoundary 是 Class 组件包装为函数组件（T-034 批 4b 模式 D）。hitSlop 加在 ErrorBoundaryInner 的 render 方法 JSX 内 TouchableOpacity 上，不影响包装策略
3. **QuickChips Chip 群组**：Chip 群组横向排列，高度 40 不足 44。hitSlop 只需 top/bottom 各 4，left/right 不需要（Chip 之间有间距）
4. **AttitudeIndicator indicator vs option**：indicator（高 ~30）需 hitSlop；option（高 ~46）已达标，不需要
5. **hitSlop 不影响视觉**：hitSlop 只扩展触控区域，不改变元素尺寸或位置。所有改动视觉无变化
6. **测试断言**：如遇测试失败（理论上不会，hitSlop 不影响渲染），优先检查是否是其他原因，按保守策略处理并在完成报告中记录偏离
7. **整改清单标注**：`系统锐评与整改清单.md` 中 T-038 状态保持 `[ ]`（批 2b 完成，整体未完成），添加注释"批 2b chat + shared 完成 commit <hash>（21 处 hitSlop，14 文件），批 2c 待做"
8. **目录边界**：本批次严格限制在 chat/ 和 shared/ 目录（排除批 2a 已做的 MessageBubble/PageHeader/Breadcrumb）

## 工作流约定

1. 读取本交接文档后用 TodoWrite 拆分 5 步任务（对应步骤 1-5）
2. 按步骤 1-5 顺序执行，每步完成后立即标记 completed
3. 严格遵守"约束条件"中的禁止行为列表
4. 发现方案问题立即停止并报告
5. 跑四闸验证
6. commit 使用精确文件添加（不要 `git add -A`）
7. commit message 必须包含任务 ID `T-038`
8. 生成完成报告回复主对话，包含：
   - commit hash
   - 变更文件清单（含 +/- 行数）
   - 四闸结果（具体数字）
   - 28 项功能验收逐项 ✅/❌
   - 偏离方案记录（无 / 描述 + 理由）
   - 自验证补充说明（特别说明 21 处 hitSlop 数值、对外 API 不变、ChatHeader props 严格不变、ErrorBoundary 包装策略不受影响、视觉无变化）

## 完成标准

- 5 步全部完成
- 28 项功能验收全部 ✅
- 四闸全绿
- commit message 含 T-038
- 完成报告回复主对话

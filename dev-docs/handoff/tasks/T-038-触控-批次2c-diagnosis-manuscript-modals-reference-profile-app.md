# T-038 触控目标合规（批次 2c：diagnosis + manuscript + modals + reference + profile + app 约 41 处）— 执行交接文档

## 任务来源
- 整改清单 §P3：`T-038 触控目标合规`
- 批次 1 已完成（commit 53c6480，22 处 hitSlop + Toast 调整）
- 批次 2a 已完成（commit c8aeb2a，18 处 hitSlop，P0 严重不足）
- 批次 2b 已完成（chat + shared 约 21 处）
- 批次 2 调研发现实际 82 处不合规，拆为 3 子批次：
  - 批次 2b：chat + shared 约 21 处（已完成）
  - **批次 2c（本任务）**：diagnosis + manuscript + modals + reference + profile + app 约 41 处

## 决策来源
- 主对话 2026-07-21 决策：82 处分 3 批
- **优先 hitSlop 修复策略**：不动 style、不影响视觉、不破坏布局
- 保守策略：已达标元素保留现状，仅补充缺失的 hitSlop

## 批次 2c 范围（约 41 处 hitSlop，分布在 21 个文件）

### diagnosis/ 目录（约 12 处，5 个文件）

#### 2c-1: PracticeTaskCard.tsx（2 处）
- 文件：`src/components/diagnosis/PracticeTaskCard.tsx`
- 第 89-94 行 `styles.skipButton`（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- 第 103-108 行 `styles.submitButton`（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-2: PracticeResultIndicator.tsx（2 处）
- 文件：`src/components/diagnosis/PracticeResultIndicator.tsx`
- 第 71-76 行 `styles.retryButton`（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- 第 80-85 行 `styles.dismissButton`（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-3: DiagnosisPickerModal.tsx（约 2 处）
- 文件：`src/components/diagnosis/DiagnosisPickerModal.tsx`
- 章节列表项 `styles.chapterItem`（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`
- cancel button（paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`

#### 2c-4: DiagnosisConfirmationBar.tsx（3 处）
- 文件：`src/components/diagnosis/DiagnosisConfirmationBar.tsx`
- confirm button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- partial button（同上）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- dispute button（同上）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-5: DiagnosisCard.tsx（约 3 处）
- 文件：`src/components/diagnosis/DiagnosisCard.tsx`
- analyze button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- chapter items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`

#### 已达标文件（无需修改）
- SyndromeDetailModal.tsx：close button 已有 hitSlop `{ top: 6, bottom: 6, left: 6, right: 6 }`
- DiagnosisFloatingPanel.tsx：导航按钮已有 hitSlop `{ top: 8, bottom: 8, left: 8, right: 8 }`
- SyndromeTag.tsx：无 TouchableOpacity
- MiniTrendChart.tsx：无 TouchableOpacity

### manuscript/ 目录（约 8 处，4 个文件）

#### 2c-6: FileViewerModal.tsx（2 处）
- 文件：`src/components/manuscript/FileViewerModal.tsx`
- change role button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- delete button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-7: FileSection.tsx（约 2 处）
- 文件：`src/components/manuscript/FileSection.tsx`
- upload button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- file items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`

#### 2c-8: ConversationSection.tsx（约 2 处）
- 文件：`src/components/manuscript/ConversationSection.tsx`
- conversation items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`

#### 2c-9: ChapterSection.tsx（约 2 处）
- 文件：`src/components/manuscript/ChapterSection.tsx`
- add chapter button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- chapter items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`

#### 已达标文件（无需修改）
- ManuscriptHeader.tsx：back 和 more buttons 已有 hitSlop `{ top: 6, bottom: 6, left: 6, right: 6 }`

### modals/ 目录（约 10 处，5 个文件）

#### 2c-10: SaveToFileSheet.tsx（2 处）
- 文件：`src/components/modals/SaveToFileSheet.tsx`
- save button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- cancel button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-11: MoreMenuSheet.tsx（4 处）
- 文件：`src/components/modals/MoreMenuSheet.tsx`
- export menu item（paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`
- share menu item：同上
- settings menu item：同上
- delete menu item：同上

#### 2c-12: MaterialUploadSheet.tsx（约 2 处）
- 文件：`src/components/modals/MaterialUploadSheet.tsx`
- upload options（paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`
- save button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-13: AdoptToChapterSheet.tsx（约 2 处）
- 文件：`src/components/modals/AdoptToChapterSheet.tsx`
- chapter selection items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`
- confirm button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-14: AbandonPracticeModal.tsx（2 处）
- 文件：`src/components/modals/AbandonPracticeModal.tsx`
- continue button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- skip button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

### reference/ 目录（约 6 处，4 个文件）

#### 2c-15: ReferencePicker.tsx（约 2 处）
- 文件：`src/components/reference/ReferencePicker.tsx`
- chapter items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`
- file items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`

#### 2c-16: WorkImportModal.tsx（约 2 处）
- 文件：`src/components/reference/WorkImportModal.tsx`
- import options（paddingVertical: spacing.base=12 → 高 ~40）：加 `hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}`
- confirm button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-17: ReferenceBar.tsx（约 2 处）
- 文件：`src/components/reference/ReferenceBar.tsx`
- reference items（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}`
- add button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

#### 2c-18: ImportSuccessSheet.tsx（2 处）
- 文件：`src/components/reference/ImportSuccessSheet.tsx`
- diagnosis button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- later button（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`

### profile/ 目录（约 3 处，1 个文件）

#### 2c-19: OnboardingQuestionnaire.tsx（约 3 处）
- 文件：`src/components/profile/OnboardingQuestionnaire.tsx`
- radio buttons（paddingVertical: spacing.sm=4 → 高 ~24）：加 `hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}`
- check buttons（paddingVertical: spacing.sm=4 → 高 ~24）：加 `hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}`

#### 已达标文件（无需修改）
- ProgressReport.tsx：back、copy、share buttons 已有 hitSlop `{ top: 10, bottom: 10, left: 0, right: 0 }`
- GrowthOverviewCard.tsx：detailLink 已有 hitSlop `{ top: 12, bottom: 12, left: 10, right: 10 }`
- StudentProfilePanel.tsx：closeButton 已有 hitSlop `{ top: 6, bottom: 6, left: 6, right: 6 }`
- EvaluationReportPanel.tsx：header 和 dismissButton 高度达标
- ProgressCard.tsx：整体卡片点击区域达标
- ProgressSummaryCard.tsx：无 TouchableOpacity

### app/ 目录（约 2 处，1 个文件）

#### 2c-20: project-settings.tsx（约 2 处）
- 文件：`src/app/project-settings.tsx`
- genre chips（paddingVertical: spacing.md=8 → 高 ~32）：加 `hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}`
- delete button（paddingVertical: spacing.lg2=16 → 高 ~44）：已达标，无需修改

#### 已达标文件（无需修改）
- materials.tsx：fileCard 高度达标

## 执行顺序建议
1. diagnosis/（5 文件，12 处）
2. manuscript/（4 文件，8 处）
3. modals/（5 文件，10 处）
4. reference/（4 文件，6 处）
5. profile/（1 文件，3 处）
6. app/（1 文件，2 处）

## 验证要求
- tsc：类型检查通过
- ESLint：无新错误
- Jest：相关测试通过
- 文档同步：更新整改清单状态

## 风险点
- 部分文件可能存在嵌套的 TouchableOpacity，需仔细检查
- 注意保持现有 hitSlop 值不变，仅补充缺失的
- 不修改对外 API，不动 props 定义
# T-037 Skeleton 骨架屏接入 — 执行交接文档

## 任务来源
- 整改清单 §P3：`T-037 Skeleton 骨架屏`
- 任务原文：用 Skeleton 替代 ActivityIndicator 菊花（列表/详情/图表加载场景）
- 调研发现：Skeleton 组件已存在（src/components/shared/Skeleton.tsx）但 0 个业务文件 import，处于完全未接入状态

## 决策来源
- 主对话 2026-07-21 决策：本轮接入 12 个文件 15 处加载场景
- 保留 4 处按钮内 spinner（settings×2/import-confirm/DiagnosisConfirmationBar）
- 新增 4 个组合组件：SkeletonList/SkeletonChart/SkeletonDetail/SkeletonForm
- "裸 ActivityIndicator" 定义：列表/详情/图表加载场景，按钮内 spinner 不属此范畴
- 同步更新 progress-detail.test.tsx 断言

## 改动方案

### 阶段 1：扩展 Skeleton.tsx（1 文件）

文件：`src/components/shared/Skeleton.tsx`

在现有 Skeleton/SkeletonListItem/SkeletonCard 基础上新增 4 个组合组件：

```typescript
// 列表骨架（批量渲染 N 个 SkeletonListItem）
interface SkeletonListProps {
  count?: number;    // 默认 5
  lines?: number;    // 透传给 SkeletonListItem，默认 2
}
export function SkeletonList({ count = 5, lines = 2 }: SkeletonListProps) {
  return (
    <View style={styles.skeletonListContainer}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonListItem key={i} lines={lines} />
      ))}
    </View>
  );
}

// 图表骨架（矩形容器 + 几条横向条）
interface SkeletonChartProps {
  height?: number;   // 默认 200
}
export function SkeletonChart({ height = 200 }: SkeletonChartProps) {
  return (
    <View style={[styles.skeletonChartContainer, { height }]}>
      <Skeleton width="60%" height={20} />
      <View style={styles.skeletonChartBars}>
        <Skeleton width="100%" height={12} />
        <Skeleton width="90%" height={12} />
        <Skeleton width="75%" height={12} />
      </View>
    </View>
  );
}

// 详情页骨架（标题 + 段落 + 卡片组合）
export function SkeletonDetail() {
  return (
    <View style={styles.skeletonDetailContainer}>
      <Skeleton width="50%" height={24} />
      <Skeleton width="100%" height={16} />
      <Skeleton width="100%" height={16} />
      <Skeleton width="80%" height={16} />
      <View style={{ height: spacing.base }} />
      <SkeletonCard />
      <View style={{ height: spacing.base }} />
      <SkeletonCard />
    </View>
  );
}

// 表单页骨架（几个输入框样式的块）
export function SkeletonForm() {
  return (
    <View style={styles.skeletonFormContainer}>
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={48} borderRadius={radius.base} />
      <View style={{ height: spacing.base }} />
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={48} borderRadius={radius.base} />
      <View style={{ height: spacing.base }} />
      <Skeleton width="40%" height={14} />
      <Skeleton width="100%" height={48} borderRadius={radius.base} />
    </View>
  );
}
```

同步新增对应 styles。

### 阶段 2：改造 3 个 Tab 列表页（3 文件）

#### 2.1 (tabs)/index.tsx
- 文件：`src/app/(tabs)/index.tsx`
- 第 130-134 行：`<ActivityIndicator color={colors.brand} />` + `<Text>加载中…</Text>` 替换为 `<SkeletonList count={6} />`
- import：`import { SkeletonList } from '@/components/shared/Skeleton';`
- 删除 `WRITING_TAB_TEXT.loadingText`（如其他位置未使用）

#### 2.2 (tabs)/bookshelf.tsx
- 文件：`src/app/(tabs)/bookshelf.tsx`
- 第 188 行附近：`<ActivityIndicator>` 替换为 `<SkeletonList count={4} />`
- import 同上

#### 2.3 chat-list.tsx
- 文件：`src/app/chat-list.tsx`
- 第 60 行：整页加载 `<ActivityIndicator>` 替换为 `<SkeletonList count={8} />`
- import 同上

### 阶段 3：改造 2 个整页加载（2 文件）

#### 3.1 progress-detail.tsx
- 文件：`src/app/progress-detail.tsx`
- 第 95 行：整页加载 `<ActivityIndicator>` 替换为 `<SkeletonDetail />`
- import：`import { SkeletonDetail } from '@/components/shared/Skeleton';`
- **同步更新测试**：`src/app/__tests__/progress-detail.test.tsx` 第 35 行断言从 `ActivityIndicator` 改为 `SkeletonDetail`（用 testID 或 displayName 查询）

#### 3.2 project-settings.tsx
- 文件：`src/app/project-settings.tsx`
- 第 133 行：整页加载 `<ActivityIndicator>` 替换为 `<SkeletonForm />`
- import：`import { SkeletonForm } from '@/components/shared/Skeleton';`

### 阶段 4：改造 1 个混合页 + 4 个 profile 子组件（5 文件）

#### 4.1 growth.tsx
- 文件：`src/app/growth.tsx`
- 第 93 行：整页加载 `<ActivityIndicator>` 替换为整页 Skeleton 组合（SkeletonCard + SkeletonChart + SkeletonList 混合）
- import：`import { SkeletonCard, SkeletonChart, SkeletonList } from '@/components/shared/Skeleton';`

#### 4.2 AbilityChart.tsx
- 文件：`src/components/profile/AbilityChart.tsx`
- 第 68 行：`<ActivityIndicator>` 替换为 `<SkeletonChart height={220} />`
- import：`import { SkeletonChart } from '@/components/shared/Skeleton';`

#### 4.3 SyndromeHistoryList.tsx
- 文件：`src/components/profile/SyndromeHistoryList.tsx`
- 第 57 行：`<ActivityIndicator>` 替换为 `<SkeletonList count={4} />`

#### 4.4 SyndromeTrendList.tsx
- 文件：`src/components/profile/SyndromeTrendList.tsx`
- 第 47 行：`<ActivityIndicator>` 替换为 `<SkeletonList count={4} />`

#### 4.5 WritingCurveChart.tsx
- 文件：`src/components/profile/WritingCurveChart.tsx`
- 第 53 行：`<ActivityIndicator>` 替换为 `<SkeletonChart height={200} />`

### 阶段 5：改造 ReferencePicker 内 2 处嵌入式列表加载（1 文件）

- 文件：`src/components/reference/ReferencePicker.tsx`
- 第 289 行：章节列表加载 `<ActivityIndicator>` 替换为 `<SkeletonList count={4} lines={1} />`
- 第 351 行：素材文件列表加载 `<ActivityIndicator>` 替换为 `<SkeletonList count={4} lines={1} />`

### 阶段 6：改造 3 处纯文字"加载中..."（3 文件）

#### 6.1 materials.tsx
- 文件：`src/app/materials.tsx`
- 第 128 行：`<Text>加载中...</Text>` 替换为 `<SkeletonList count={6} />`

#### 6.2 ConversationSection.tsx
- 文件：`src/components/manuscript/ConversationSection.tsx`
- 第 46 行：纯文字加载替换为 `<SkeletonList count={4} />`

#### 6.3 FileViewerModal.tsx
- 文件：`src/components/manuscript/FileViewerModal.tsx`
- 第 123 行：纯文字加载替换为 `<Skeleton width="100%" height={200} />`（文件预览形态）

### 阶段 7：四闸验证 + commit

- 跑 tsc / ESLint / Jest / 文档同步
- commit message：
  ```
  T-037: Skeleton 骨架屏接入

  任务ID: T-037
  决策来源: dev-docs/handoff/tasks/T-037-Skeleton-接入.md

  变更摘要:
  - Skeleton.tsx 新增 4 个组合组件: SkeletonList/SkeletonChart/SkeletonDetail/SkeletonForm
  - 改造 12 个文件 15 处加载场景（列表/详情/图表）
  - 保留 4 处按钮内 spinner（settings×2/import-confirm/DiagnosisConfirmationBar）
  - 同步更新 progress-detail.test.tsx 断言

  四闸验证结果:
  - tsc: 0 errors
  - ESLint: 0 problems
  - Jest: N suites / N tests
  - 文档同步: 系统锐评与整改清单.md T-037 已标注 ✅
  ```

## 文件清单

### 修改（13 个）
**基础设施（1）**：
- `src/components/shared/Skeleton.tsx` — 新增 4 个组合组件 + styles

**Tab 列表页（3）**：
- `src/app/(tabs)/index.tsx` — SkeletonList 替换 ActivityIndicator + 文字
- `src/app/(tabs)/bookshelf.tsx` — SkeletonList 替换
- `src/app/chat-list.tsx` — SkeletonList 替换

**整页加载（2）**：
- `src/app/progress-detail.tsx` — SkeletonDetail 替换
- `src/app/project-settings.tsx` — SkeletonForm 替换

**混合页 + profile（5）**：
- `src/app/growth.tsx` — 整页 Skeleton 组合
- `src/components/profile/AbilityChart.tsx` — SkeletonChart
- `src/components/profile/SyndromeHistoryList.tsx` — SkeletonList
- `src/components/profile/SyndromeTrendList.tsx` — SkeletonList
- `src/components/profile/WritingCurveChart.tsx` — SkeletonChart

**嵌入式 + 纯文字（4）**：
- `src/components/reference/ReferencePicker.tsx` — 2 处 SkeletonList
- `src/app/materials.tsx` — SkeletonList
- `src/components/manuscript/ConversationSection.tsx` — SkeletonList
- `src/components/manuscript/FileViewerModal.tsx` — Skeleton

### 测试同步（1 个）
- `src/app/__tests__/progress-detail.test.tsx` — 断言从 ActivityIndicator 改为 SkeletonDetail

### 整改清单标注
- `系统锐评与整改清单.md` 第 608-610 行 T-037 状态从 `[ ]` 改为 `[x]`，补 commit hash

## 验收标准（功能验收）

1. ✅ Skeleton.tsx 新增 SkeletonList/SkeletonChart/SkeletonDetail/SkeletonForm 4 个组合组件
2. ✅ (tabs)/index.tsx 列表加载用 SkeletonList
3. ✅ (tabs)/bookshelf.tsx 列表加载用 SkeletonList
4. ✅ chat-list.tsx 列表加载用 SkeletonList
5. ✅ progress-detail.tsx 整页加载用 SkeletonDetail
6. ✅ project-settings.tsx 整页加载用 SkeletonForm
7. ✅ growth.tsx 整页加载用 Skeleton 组合
8. ✅ AbilityChart.tsx 图表加载用 SkeletonChart
9. ✅ SyndromeHistoryList.tsx 列表加载用 SkeletonList
10. ✅ SyndromeTrendList.tsx 列表加载用 SkeletonList
11. ✅ WritingCurveChart.tsx 图表加载用 SkeletonChart
12. ✅ ReferencePicker.tsx 2 处嵌入式列表加载用 SkeletonList
13. ✅ materials.tsx 纯文字加载用 SkeletonList
14. ✅ ConversationSection.tsx 纯文字加载用 SkeletonList
15. ✅ FileViewerModal.tsx 纯文字加载用 Skeleton
16. ✅ progress-detail.test.tsx 断言同步更新
17. ✅ 4 处按钮内 spinner 保留（settings×2/import-confirm/DiagnosisConfirmationBar）
18. ✅ 四闸全绿（tsc 0 / ESLint 0 / Jest 全绿 / 文档同步）
19. ✅ 整改清单 T-037 标注 ✅ + commit hash
20. ✅ commit message 含任务 ID `T-037`

## 约束条件（禁止行为）

- ❌ 禁止修改 4 处按钮内 spinner（settings.tsx 第 217/229 行、import-confirm.tsx 第 155 行、DiagnosisConfirmationBar.tsx 第 109 行）
- ❌ 禁止修改 `src/components/dev/DbTestPanel.tsx`（dev 工具面板）
- ❌ 禁止修改 `src/config/theme.ts`、`src/config/shared-constants.ts`（T-039 刚做完）
- ❌ 禁止修改 `src/components/shared/Icon.tsx`、`EmptyState.tsx`、`Toast.tsx`、`PageHeader.tsx`、`Breadcrumb.tsx`（前几个任务刚做完）
- ❌ 禁止修改 `src/components/chat/ChatHeader.tsx`（T-032 刚做完）
- ❌ 禁止修改 `src/db/**`、`src/services/**`、`src/store/**`
- ❌ 禁止"顺手优化"非本任务范围的代码（如 apps.tsx 第 63 行 `'加载中…'` 数据占位字符串）
- ❌ 禁止改变组件的非加载态布局（只替换 loading UI，不动其他状态）
- ❌ 禁止引入新依赖

## 风险提示

1. **progress-detail.test.tsx 断言**：当前断言 `loading=true 时显示 ActivityIndicator`，改造后需更新为 `loading=true 时显示 SkeletonDetail`。用 testID 或 displayName 查询，不要用类名查询
2. **growth.tsx 整页 Skeleton**：包含多个子组件（图表 + 列表），Skeleton 排布需按子组件位置预排，避免加载完成后布局跳变
3. **ReferencePicker 嵌入式列表**：Skeleton 尺寸需匹配 Picker 内 chapterList 容器宽度，`lines={1}` 更紧凑
4. **Skeleton.tsx 现有组件不可用**：调研发现 0 个业务文件 import，但组件本身设计良好。本任务只需扩展，不需重写
5. **保守策略**：如不确定某处是否属"裸 ActivityIndicator"，保留并在完成报告中记录疑点
6. **count 参数选择**：列表默认 count=5，章节列表用 6，会话列表用 8（屏幕更长），嵌入式用 4
7. **删除 loadingText 常量**：如 (tabs)/index.tsx 的 `WRITING_TAB_TEXT.loadingText` 改造后未使用，可删除（不算扩大改动范围，属本任务清理）

## 工作流约定

1. 读取本交接文档后用 TodoWrite 拆分 7 阶段
2. 按阶段 1-7 顺序执行
3. 严格遵守"约束条件"中的禁止行为列表
4. 发现方案问题立即停止并报告
5. 跑四闸验证
6. commit 使用精确文件添加（不要 `git add -A`）
7. commit message 必须包含任务 ID `T-037`
8. 生成完成报告回复主对话，包含：
   - commit hash
   - 变更文件清单（含 +/- 行数）
   - 四闸结果（具体数字）
   - 20 项功能验收逐项 ✅/❌
   - 偏离方案记录（无 / 描述 + 理由）
   - 自验证补充说明（特别说明新增组合组件数、改造场景数、保留 spinner 清单、测试断言更新）

## 完成标准

- 7 阶段全部完成
- 20 项功能验收全部 ✅
- 四闸全绿
- commit message 含 T-037
- 完成报告回复主对话

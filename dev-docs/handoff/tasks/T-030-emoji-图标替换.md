# T-030 emoji 图标全面替换 — 执行交接文档

## 任务来源
- 整改清单 §P3：`T-030 emoji 图标全面替换`
- 任务原文：引入 `@expo/vector-icons` 的统一图标集（如 MaterialCommunityIcons），所有 emoji 功能性图标替换为 SVG/字体图标

## 决策来源
- 主对话 2026-07-21 决策：统一到 **Ionicons**（项目已有 Icon.tsx 桥接层 + PageHeader 已用 Ionicons），不引入 MaterialCommunityIcons
- 保守策略：装饰性大图标（onboarding 引导页）和用户内容 emoji（skill assets / 测试输入）保留
- 一次执行对话完成全部 38 文件，分 7 阶段内部推进，最终一个 commit

## 改动方案

### 总览
- **基础设施层**（4 文件）：扩展 Icon.tsx 映射表 + 升级 EmptyState + 改造 shared-constants + evaluation-helpers
- **组件层**（约 30 文件）：把所有功能性 emoji 替换为 `<Icon name="..." />`
- **保留**（约 8 处）：onboarding 装饰大图标、ProblemStats 装饰箭头、DevToolPanel hint 文本前的 💡

### 阶段 1：基础设施层

#### 1.1 扩展 Icon.tsx 映射表
- 文件：`src/components/shared/Icon.tsx`
- 当前 ICON_MAP 有 19 个映射，新增以下映射（约 25 个）：
  ```
  '✗': 'close',
  '✕': 'close',
  '📈': 'trending-up',
  '📉': 'trending-down',
  '➡️': 'arrow-forward',
  '📚': 'library',
  '📋': 'clipboard',
  '📄': 'document',
  '📂': 'folder-open',
  '📎': 'attach',
  '📤': 'share',
  '🔗': 'link',
  '⚙️': 'cog',
  '🗑️': 'trash',
  '🎯': 'ribbon',
  '📭': 'file-tray',
  '🗂': 'file-tray-stacked',
  '🖼️': 'image',
  '🔖': 'bookmark',
  '✅': 'checkmark-circle',
  '❌': 'close-circle',
  '👤': 'person',
  '✍️': 'pencil',
  '🚪': 'log-out',
  '💪': 'barbell',
  '⚠️': 'warning',  // 已有 '⚠'，补充全角带变体的 ⚠️
  '↑': 'arrow-up',
  '↓': 'arrow-down',
  '⬆️': 'arrow-up',
  '⬇️': 'arrow-down',
  '↩': 'undo',
  '↪': 'redo',
  ```
- 注：Ionicons 没有 "rocket" "sparkles" "happy" "chatbubble" "bar-chart" "folder" "book" "create" "save" "warning" "checkmark" "arrow-back" "arrow-forward" "chevron-down" "hand-left" "download" "pin" "add" "remove" 等映射保留不动

#### 1.2 升级 EmptyState 组件
- 文件：`src/components/shared/EmptyState.tsx`
- 当前 `icon?: string` 默认 '📭'，渲染为 `<Text style={styles.icon}>{icon}</Text>`
- 升级 prop 类型：`icon?: string | React.ReactNode`
- 渲染逻辑改为：
  ```tsx
  {icon !== undefined && (
    typeof icon === 'string'
      ? <Text style={styles.icon}>{icon}</Text>
      : <View style={styles.iconWrapper}>{icon}</View>
  )}
  ```
- 添加 styles.iconWrapper（容器，居中，marginBottom: spacing.lg）
- 默认值改为 `icon = '📭'` 保留（向后兼容），但调用方会传 `<Icon name="file-tray" size={48} />`
- 默认值本身改为 `icon = <Icon name="file-tray" size={48} color={colors.textTertiary} />`（避免默认 emoji）
  - 但需 import Icon，注意循环依赖：Icon.tsx 不依赖 EmptyState，EmptyState 依赖 Icon，无循环

#### 1.3 改造 shared-constants.ts 的 MATERIAL_TYPE_CONFIG
- 文件：`src/config/shared-constants.ts` 第 6-11 行
- 当前：`pdf: { icon: '📄', bgColor: '#D2CCFF' }` 等
- 改为：`pdf: { icon: 'document', bgColor: '#D2CCFF' }` 等（icon 字段改为 Ionicons 名称）
  - pdf → 'document'
  - image → 'image'
  - bookmark → 'bookmark'
  - text → 'create'
- 调用方（FileSection 等）需要把 `<Text>{config.icon}</Text>` 改为 `<Icon name={config.icon} size={...} color={...} />`

#### 1.4 改造 evaluation-helpers.ts 的 TREND_ICON
- 文件：`src/utils/evaluation-helpers.ts` 第 8-12 行
- 当前：`improving: '📈'` 等
- 改为：`improving: 'trending-up'` 等（Ionicons 名称）
  - improving → 'trending-up'
  - stable → 'arrow-forward'
  - worsening → 'trending-down'
- getTrendIcon 返回 Ionicons 名称，调用方改为 `<Icon name={getTrendIcon(trend)} size={...} color={...} />`

### 阶段 2：chat 相关组件（8 文件）

| 文件 | 行号 | 当前 | 改为 |
|---|---|---|---|
| ChatInput.tsx | 9 | `sendIcon: '↑'` | `<Icon name="arrow-up" />` |
| AttitudeIndicator.tsx | 29 | `checkmark: '✓'` | `<Icon name="checkmark" />` |
| AttitudeSuggestionBanner.tsx | 17 | `upgradeIcon: '⬆️'` | `<Icon name="arrow-up" />` |
| AttitudeSuggestionBanner.tsx | 18 | `downgradeIcon: '⬇️'` | `<Icon name="arrow-down" />` |
| message-cards/PhaseUpgradeCard.tsx | 26 | `<Text>🎉</Text>` | `<Icon name="happy" />` |
| message-cards/DiagnosisFailedCard.tsx | 30 | `<Text>🔍</Text>` | `<Icon name="search" />` |
| message-cards/PhaseSummaryCard.tsx | 10/17/24/31 | `🎉/✨/💪/📊` | `<Icon name="happy/sparkles/barbell/bar-chart" />` |

注意：EncouragementText.tsx 第 47 行已用 `<Icon name="💬" />` 桥接，无需改。

### 阶段 3：diagnosis 相关组件（6 文件）

| 文件 | 行号 | 当前 | 改为 |
|---|---|---|---|
| DiagnosisCard.tsx | 54 | `'✓ 已应用'` | `<Icon name="checkmark" /> + '已应用'` |
| DiagnosisCard.tsx | 149 | `<Text>✨</Text>` | `<Icon name="sparkles" />` |
| DiagnosisConfirmationBar.tsx | 31 | `icon: '✓'` | `<Icon name="checkmark" />` |
| DiagnosisConfirmationBar.tsx | 33 | `icon: '✗'` | `<Icon name="close" />` |
| PracticeResultIndicator.tsx | 20 | `icon: '✓'` | `<Icon name="checkmark" />` |
| PracticeResultIndicator.tsx | 32 | `icon: '✗'` | `<Icon name="close" />` |
| PracticeTaskCard.tsx | 50 | `<Text>✏️</Text>` | `<Icon name="pencil" />` |
| PracticeTaskCard.tsx | 66 | `🎯 {task.taskGoal}` | `<Icon name="ribbon" /> + taskGoal` |
| DiagnosisPickerModal.tsx | 21 | `'去书架创建 →'` | `'去书架创建 ' + <Icon name="arrow-forward" />`（或直接保留文本 →，建议保留） |
| SyndromeDetailModal.tsx | 28 | `closeIcon: '✕'` | `<Icon name="close" />` |

注意：DiagnosisCard.tsx 第 103 行已用 `<Icon name="📊" />` 桥接，无需改。

### 阶段 4：manuscript / modals / reference 相关组件（10 文件）

| 文件 | 行号 | 当前 | 改为 |
|---|---|---|---|
| ChapterSection.tsx | 183 | `icon="📝"` (EmptyState prop) | `icon={<Icon name="create" size={48} />}` |
| ChapterSection.tsx | 191 | `icon="🔍"` (EmptyState prop) | `icon={<Icon name="search" size={48} />}` |
| ChapterSection.tsx | 232 | `<Text>✓</Text>` | `<Icon name="checkmark" />` |
| ConversationSection.tsx | 53 | `icon="💬"` (EmptyState prop) | `icon={<Icon name="chatbubble" size={48} />}` |
| FileSection.tsx | 30-32 | `'📄'/'📝'/'📋'` | `'document'/'create'/'clipboard'`（材料类型配置已改）|
| FileSection.tsx | 119 | `📎 添加素材` | `<Icon name="attach" /> + '添加素材'` |
| FileSection.tsx | 125 | `icon="📂"` (EmptyState prop) | `icon={<Icon name="folder-open" size={48} />}` |
| AbandonPracticeModal.tsx | 27 | `<Text>⚠️</Text>` | `<Icon name="warning" />` |
| MaterialUploadSheet.tsx | 33 | `icon: '📎'` | `<Icon name="attach" />` |
| MaterialUploadSheet.tsx | 34 | `icon: '✏️'` | `<Icon name="pencil" />` |
| MoreMenuSheet.tsx | 68/80/88/95 | `📤/🔗/⚙️/🗑️` | `<Icon name="share/link/cog/trash" />` |
| ReferenceBar.tsx | 15 | `icon: '📚'` | `<Icon name="library" />` |
| ReferenceBar.tsx | 19 | `removeIcon: '✕'` | `<Icon name="close" />` |
| ReferenceBar.tsx | 156 | `<Text>✓</Text>` | `<Icon name="checkmark" />` |
| ReferencePicker.tsx | 228 | `<Text>🔍</Text>` | `<Icon name="search" />` |
| ReferencePicker.tsx | 242 | `<Text>✕</Text>` | `<Icon name="close" />` |
| ReferencePicker.tsx | 250 | `icon="📚"` (EmptyState) | `icon={<Icon name="library" size={48} />}` |
| ReferencePicker.tsx | 353 | `icon="📎"` (EmptyState) | `icon={<Icon name="attach" size={48} />}` |
| ImportSuccessSheet.tsx | 81 | `<Text>✓</Text>` | `<Icon name="checkmark" />` |
| WorkImportModal.tsx | 31 | `icon: '📖'` | `<Icon name="book" />` |
| WorkImportModal.tsx | 32 | `icon: '📋'` | `<Icon name="clipboard" />` |

注意：FileViewerModal.tsx 第 117 行 `← 关闭` 和 ManuscriptHeader.tsx 第 29 行 `← 书架` 已被 T-033 处理或属 Modal 关闭 out-of-scope，本任务不再动。

### 阶段 5：profile 相关组件（8 文件）

| 文件 | 行号 | 当前 | 改为 |
|---|---|---|---|
| AbilityChart.tsx | 15 | `emptyIcon: '📊'` | `<Icon name="bar-chart" />` |
| AbilityChart.tsx | 18 | `trendUp: '↑'` | `<Icon name="arrow-up" />` |
| AbilityChart.tsx | 19 | `trendDown: '↓'` | `<Icon name="arrow-down" />` |
| AbilityChart.tsx | 20 | `trendStable: '→'` | `<Icon name="arrow-forward" />` |
| WritingCurveChart.tsx | 15 | `emptyIcon: '📈'` | `<Icon name="trending-up" />` |
| SyndromeTrendList.tsx | 26 | `emptyIcon: '📈'` | `<Icon name="trending-up" />` |
| SyndromeHistoryList.tsx | 18 | `emptyIcon: '🗂'` | `<Icon name="file-tray-stacked" />` |
| StudentProfilePanel.tsx | 79 | `<Text>✕</Text>` | `<Icon name="close" />` |
| StudentProfilePanel.tsx | 86 | `<Text>📊</Text>` | `<Icon name="bar-chart" />` |
| StudentProfilePanel.tsx | 94 | `<Text>✍️</Text>` | `<Icon name="pencil" />` |
| OnboardingQuestionnaire.tsx | 187 | `<Text>✓</Text>` | `<Icon name="checkmark" />` |
| ProgressCard.tsx | 71 | `<Text>→</Text>` | `<Icon name="arrow-forward" />` |
| ProgressReport.tsx | 11 | `back: '← 返回'` | `<Icon name="arrow-back" /> + '返回'`（Modal out-of-scope，本任务保留）|
| ProgressReport.tsx | 13 | `copyIcon: '📋'` | `<Icon name="clipboard" />` |
| ProgressReport.tsx | 14 | `shareIcon: '📤'` | `<Icon name="share" />` |

注意：
- ProgressReport.tsx 第 11 行的 `← 返回` 是 Modal 返回按钮，T-033 已明确 out-of-scope，本任务保留
- ProblemStats.tsx 第 87 行 `→ {formatDate}` 是装饰性箭头，保留

### 阶段 6：dev / onboarding / app 路由组件（6 文件）

| 文件 | 行号 | 当前 | 改为 |
|---|---|---|---|
| DevToolPanel.tsx | 189 | `'✅ 注入完成！...'` | 拆分为 `<Icon name="checkmark-circle" /> + '注入完成！...'` |
| DevToolPanel.tsx | 193 | `'❌ 注入失败：' + ...` | 拆分为 `<Icon name="close-circle" /> + '注入失败：' + ...` |
| DevToolPanel.tsx | 215-250 | `🚀/💬/📊/🔍/⚠️/👤/✍️/🚪/📖` | `<Icon name="rocket/chatbubble/bar-chart/search/warning/person/pencil/log-out/book" />` |
| DevToolPanel.tsx | 256 | `💡 触发后会自动跳转...` | **保留**（装饰性 hint 文本）|
| OnboardingFlow.tsx | 20/26/36 | `👋/✨/🚀` | **保留**（装饰性大图标）|
| OnboardingFlow.tsx | 125 | `<Text>→</Text>` | `<Icon name="arrow-forward" />` |
| ErrorBoundary.tsx | 49 | `<Text>⚠️</Text>` | `<Icon name="warning" />` |
| chapter-editor.tsx | 535/548/558/570/582 | `🔍/💾/↩/↪/🔍` | `<Icon name="search/save/undo/redo/search" />` |
| chapter-editor.tsx | 587 | `∑` | **保留**（字数统计 ASCII，不是 emoji）|
| (tabs)/bookshelf.tsx | 174/196/218 | `🔍/📚/📖` | `<Icon name="search/library/book" />` |
| chat-list.tsx | 75/87 | `✨/💬` | `<Icon name="sparkles/chatbubble" />` |
| chat.tsx | 420 | `<Text>✕</Text>` | `<Icon name="close" />` |

### 阶段 7：四闸验证 + commit

- 跑 tsc / ESLint / Jest / 文档同步
- 检查测试是否需要更新：
  - 测试中如有 `getByText('✓')` `getByText('←')` 等文本断言，会失败
  - 调整为 testID 或 accessibilityLabel 查询
  - **测试输入字符串中的 emoji 不动**（如 chat-service.test.ts:81 的 '✅ 训练完成！'）
- commit message：
  ```
  T-030: emoji 图标全面替换为 Ionicons

  任务ID: T-030
  决策来源: dev-docs/handoff/tasks/T-030-emoji-图标替换.md

  变更摘要:
  - 扩展 Icon.tsx 映射表（+25 个 emoji→Ionicons）
  - 升级 EmptyState 支持 ReactNode icon
  - 改造 shared-constants/evaluation-helpers 为 Ionicons 名称
  - 替换约 30 个组件的功能性 emoji 为 <Icon />
  - 保留装饰性大图标（onboarding）和用户内容 emoji

  四闸验证结果:
  - tsc: 0 errors
  - ESLint: 0 problems
  - Jest: N suites / N tests
  - 文档同步: 系统锐评与整改清单.md T-030 已标注 ✅
  ```

## 文件清单

### 修改（约 32 个）
**基础设施（4）**：
- `src/components/shared/Icon.tsx`
- `src/components/shared/EmptyState.tsx`
- `src/config/shared-constants.ts`
- `src/utils/evaluation-helpers.ts`

**chat 组件（7）**：
- `src/components/chat/ChatInput.tsx`
- `src/components/chat/AttitudeIndicator.tsx`
- `src/components/chat/AttitudeSuggestionBanner.tsx`
- `src/components/chat/message-cards/PhaseUpgradeCard.tsx`
- `src/components/chat/message-cards/DiagnosisFailedCard.tsx`
- `src/components/chat/message-cards/PhaseSummaryCard.tsx`
- `src/app/chat.tsx`（错误条 ✕）

**diagnosis 组件（6）**：
- `src/components/diagnosis/DiagnosisCard.tsx`
- `src/components/diagnosis/DiagnosisConfirmationBar.tsx`
- `src/components/diagnosis/PracticeResultIndicator.tsx`
- `src/components/diagnosis/PracticeTaskCard.tsx`
- `src/components/diagnosis/DiagnosisPickerModal.tsx`
- `src/components/diagnosis/SyndromeDetailModal.tsx`

**manuscript 组件（3）**：
- `src/components/manuscript/ChapterSection.tsx`
- `src/components/manuscript/ConversationSection.tsx`
- `src/components/manuscript/FileSection.tsx`

**modals 组件（3）**：
- `src/components/modals/AbandonPracticeModal.tsx`
- `src/components/modals/MaterialUploadSheet.tsx`
- `src/components/modals/MoreMenuSheet.tsx`

**reference 组件（4）**：
- `src/components/reference/ReferenceBar.tsx`
- `src/components/reference/ReferencePicker.tsx`
- `src/components/reference/ImportSuccessSheet.tsx`
- `src/components/reference/WorkImportModal.tsx`

**profile 组件（7）**：
- `src/components/profile/AbilityChart.tsx`
- `src/components/profile/WritingCurveChart.tsx`
- `src/components/profile/SyndromeTrendList.tsx`
- `src/components/profile/SyndromeHistoryList.tsx`
- `src/components/profile/StudentProfilePanel.tsx`
- `src/components/profile/OnboardingQuestionnaire.tsx`
- `src/components/profile/ProgressCard.tsx`
- `src/components/profile/ProgressReport.tsx`（仅 copyIcon/shareIcon）

**dev / onboarding / app（5）**：
- `src/components/dev/DevToolPanel.tsx`
- `src/components/onboarding/OnboardingFlow.tsx`（仅 nextBtn →）
- `src/components/shared/ErrorBoundary.tsx`
- `src/app/chapter-editor.tsx`
- `src/app/(tabs)/bookshelf.tsx`
- `src/app/chat-list.tsx`

**文档（1）**：
- `系统锐评与整改清单.md` T-030 标注 ✅ + commit hash

### 不动（明确保留）
- `src/components/onboarding/OnboardingFlow.tsx:20/26/36`（装饰性 👋/✨/🚀）
- `src/components/dev/DevToolPanel.tsx:256`（hint 文本 💡）
- `src/components/profile/ProblemStats.tsx:87`（装饰性 →）
- `src/app/chapter-editor.tsx:587`（∑ ASCII 字数图标）
- `src/components/manuscript/FileViewerModal.tsx:117`（← 关闭，T-033 out-of-scope）
- `src/components/profile/ProgressReport.tsx:11`（← 返回，Modal out-of-scope）
- `src/assets/skills/*.ts`（LLM prompt 文案）
- 所有 `*.test.tsx` 中的 emoji（测试输入）

## 验收标准（功能验收）

1. ✅ Icon.tsx 映射表新增约 25 个映射（✗/✕/📈/📉/➡️/📚/📋/📄/📂/📎/📤/🔗/⚙️/🗑️/🎯/📭/🗂/🖼️/🔖/✅/❌/👤/✍️/🚪/💪/⚠️/↑/↓/⬆️/⬇️/↩/↪）
2. ✅ EmptyState.icon prop 类型升级为 `string | React.ReactNode`，默认值改为 `<Icon name="file-tray" />`
3. ✅ MATERIAL_TYPE_CONFIG.icon 改为 Ionicons 名称（'document'/'image'/'bookmark'/'create'）
4. ✅ TREND_ICON 改为 Ionicons 名称（'trending-up'/'arrow-forward'/'trending-down'）
5. ✅ 所有功能性 emoji 替换为 `<Icon name="..." />`（保留清单中的除外）
6. ✅ 装饰性 emoji（onboarding 大图标、hint 文本）保留不动
7. ✅ 用户内容 emoji（skill assets、测试输入）保留不动
8. ✅ 四闸全绿（tsc 0 / ESLint 0 / Jest 全绿 / 文档同步）
9. ✅ 整改清单 T-030 标注 ✅ 已完成 + commit hash
10. ✅ commit message 含任务 ID `T-030`

## 约束条件（禁止行为）

- ❌ 禁止引入新的第三方依赖（不装 react-native-vector-icons 等，用已有的 @expo/vector-icons）
- ❌ 禁止修改 `src/components/shared/Breadcrumb.tsx`
- ❌ 禁止修改 `src/components/shared/PageHeader.tsx`
- ❌ 禁止修改 `src/components/chat/ChatHeader.tsx`（T-032 刚做完）
- ❌ 禁止修改 `src/components/manuscript/FileViewerModal.tsx`（Modal 关闭，T-033 out-of-scope）
- ❌ 禁止修改 `src/db/**`、`src/services/**`、`src/store/**`、`src/config/theme.ts`
- ❌ 禁止修改 `src/assets/skills/*.ts`（LLM prompt 文案）
- ❌ 禁止修改测试文件中的 emoji 字符串（测试输入）
- ❌ 禁止"顺手优化"非本任务范围的代码
- ❌ 禁止改变组件的视觉布局（只换图标源，不改样式/位置）
- ❌ 禁止把 Ionicons 改为 MaterialCommunityIcons（决策来源已定为 Ionicons）
- ❌ 禁止直接 import Ionicons 替换 emoji（应通过 `<Icon name="..." />` 桥接组件，保持统一）

## 风险提示

1. **EmptyState 升级向后兼容**：现有调用方传 `icon="📚"` 字符串的，升级后仍要工作（typeof string → 走 Text 渲染）。但本任务要求调用方改为传 `<Icon />`，所以最终所有调用方应传 ReactNode
2. **MATERIAL_TYPE_CONFIG 类型变化**：icon 字段从 emoji 字符串改为 Ionicons 名称字符串，TypeScript 类型还是 string，但语义变了。调用方必须同步改为 `<Icon name={config.icon} />`，否则会渲染 Ionicons 名称文本
3. **getTrendIcon 返回值变化**：从 emoji 字符串改为 Ionicons 名称字符串，所有调用方必须同步改造
4. **测试断言风险**：测试中如有 `getByText('✓')` `getByText('🎉')` 等文本查询，会失败。调整为 testID 或保留 emoji 字符串作为测试输入（不是断言）
5. **图标缺失风险**：Ionicons 可能没有某个 emoji 对应的图标，需在 Icon.tsx 扩展时确认每个映射名都存在于 Ionicons.glyphMap。如不存在，选用近义图标并在 commit message 中说明
6. **保守策略**：如不确定某处 emoji 是否属"功能性"，保留现状并在完成报告中记录疑点
7. **DevToolPanel 状态文本拆分**：`'✅ 注入完成！...'` 是 setState 字符串，需拆分为 ReactNode 数组或改为 JSX。注意 setState 类型可能需要从 `string` 改为 `React.ReactNode`
8. **触控目标**：本任务只换图标源，不补触控目标（除非该处触控目标已 < 44x44 且本任务改动会触及）

## 工作流约定

1. 读取本交接文档后用 TodoWrite 拆分 7 个阶段
2. 按阶段 1-7 顺序执行，每完成一阶段在 TodoWrite 标记
3. 严格遵守"约束条件"中的禁止行为列表
4. 发现方案问题立即停止并报告（如某 Ionicons 名称不存在、测试断言无法调整等）
5. 跑四闸验证
6. commit 使用精确文件添加（不要 `git add -A`）
7. commit message 必须包含任务 ID `T-030`
8. 生成完成报告回复主对话，包含：
   - commit hash
   - 变更文件清单（含 +/- 行数）
   - 四闸结果（具体数字）
   - 10 项功能验收逐项 ✅/❌
   - 偏离方案记录（无 / 描述 + 理由）
   - 自验证补充说明（特别说明 Icon.tsx 扩展的映射数、EmptyState 升级后的调用方、保留的 emoji 清单）

## 完成标准

- 7 阶段全部完成
- 10 项功能验收全部 ✅
- 四闸全绿
- commit message 含 T-030
- 完成报告回复主对话

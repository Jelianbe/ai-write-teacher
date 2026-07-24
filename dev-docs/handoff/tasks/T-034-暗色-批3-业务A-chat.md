# T-034 暗色模式（批 3：业务 A — chat 目录）— 执行交接文档

## 任务来源
- 整改清单 §P3：`T-034 暗色模式`
- 批 1 已完成基础设施（commit 1dbc49c）：lightColors/darkColors 双 token + ThemeProvider + useThemeColors hook
- 批 2 已完成 shared 层（commit c0fbffb）：8 个 shared 组件切到 useThemeColors
- 批 3 目标：切换 chat/ 目录全部 18 个业务组件到 useThemeColors

## 决策来源
- 主对话 2026-07-21 决策：批 3 单独做 chat/ 目录（18 文件 / 234 处 colors，最核心最高频）
- 批 4 留 diagnosis/ + manuscript/ + modals/ + onboarding/ + reference/ + profile/ + ErrorBoundary（37 个文件）
- 对外 API 全部不变，所有调用方无需修改
- 现有测试在浅色模式下应继续通过

## 批 3 范围（18 个文件）

### chat/ 直接文件（14 个）
1. `src/components/chat/AttitudeIndicator.tsx`（17 处，复杂）
2. `src/components/chat/AttitudeSuggestionBanner.tsx`（10 处，复杂）
3. `src/components/chat/ChatHeader.tsx`（22 处，中等）
4. `src/components/chat/ChatInput.tsx`（13 处，简单）
5. `src/components/chat/ChatSessionCard.tsx`（11 处，简单）
6. `src/components/chat/ChatWelcome.tsx`（4 处，简单）
7. `src/components/chat/EncouragementText.tsx`（3 处，简单）
8. `src/components/chat/MessageBubble.tsx`（26 处，中等）
9. `src/components/chat/MessageList.tsx`（8 处，简单）
10. `src/components/chat/QuickChips.tsx`（3 处，简单）
11. `src/components/chat/SessionDrawer.tsx`（16 处，简单）
12. `src/components/chat/SubphaseIndicator.tsx`（7 处，复杂）
13. `src/components/chat/TaskPanel.tsx`（14 处，简单）
14. `src/components/chat/TeachingStateBadge.tsx`（5 处，复杂）

### chat/message-cards/ 子目录（4 个）
15. `src/components/chat/message-cards/DiagnosisFailedCard.tsx`（16 处，简单）
16. `src/components/chat/message-cards/PartialAgreementCard.tsx`（23 处，简单）
17. `src/components/chat/message-cards/PhaseSummaryCard.tsx`（22 处，复杂）
18. `src/components/chat/message-cards/PhaseUpgradeCard.tsx`（14 处，复杂）

**排除**：`__tests__/` 目录下测试文件不动（除非有颜色断言需调整）

## 三种改造模式（沿用批 2）

### 模式 A：纯 StyleSheet 组件（10 个简单 + 2 个中等）

适用于：ChatInput, ChatSessionCard, ChatWelcome, EncouragementText, MessageList, QuickChips, SessionDrawer, TaskPanel, DiagnosisFailedCard, PartialAgreementCard, MessageBubble, ChatHeader

```typescript
// 改造前
import { colors, spacing } from '@/config/theme';
const styles = StyleSheet.create({ container: { backgroundColor: colors.bgApp } });
export function Foo(props) { return <View style={styles.container}>...</View>; }

// 改造后
import { useMemo } from 'react';
import { useThemeColors, type ThemeColors } from '@/config/theme';
import { spacing } from '@/config/theme';

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({ container: { backgroundColor: colors.bgApp } });
}

export function Foo(props) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return <View style={styles.container}>...</View>;
}
```

**JSX 内直接用 colors 的处理**（MessageBubble/ChatHeader 适用）：
- 改造前：`<Icon name="⚠" color={colors.danger} />`
- 改造后：从 `const { colors } = useThemeColors();` 取 colors，JSX 内直接用 `colors.danger` 即可（变量名相同，无需替换）

### 模式 B：默认参数/prop（chat/ 目录无此模式）

本批次无组件使用此模式。

### 模式 C：模块级常量移到组件内（6 个复杂）

适用于：AttitudeIndicator, AttitudeSuggestionBanner, SubphaseIndicator, TeachingStateBadge, PhaseSummaryCard, PhaseUpgradeCard

```typescript
// 改造前
const ATTITUDE_COLORS: Record<string, string> = {
  green: colors.success,
  yellow: colors.warning,
  red: colors.danger,
};

// 改造后（移到组件内 useMemo）
export function AttitudeIndicator(props) {
  const { colors } = useThemeColors();
  const attitudeColors = useMemo<Record<string, string>>(
    () => ({
      green: colors.success,
      yellow: colors.warning,
      red: colors.danger,
    }),
    [colors]
  );
  // ...用 attitudeColors 替代 ATTITUDE_COLORS
}
```

**注意**：如果模块级常量对象还含非 colors 字段（如纯字符串 label），整对象都移到组件内（保持一致性）；如果只有部分字段是 colors，可拆分或整体移动，优先整体移动减少复杂度。

## 改动方案（按组件）

### 步骤 1：简单组件批量改造（10 个，模式 A）

按顺序改造以下 10 个组件，每个都用模式 A：
1. ChatInput.tsx
2. ChatSessionCard.tsx
3. ChatWelcome.tsx
4. EncouragementText.tsx
5. MessageList.tsx
6. QuickChips.tsx
7. SessionDrawer.tsx
8. TaskPanel.tsx
9. message-cards/DiagnosisFailedCard.tsx
10. message-cards/PartialAgreementCard.tsx

**TaskPanel.tsx 特殊处理**：JSX 内有 `colors.severity[problem.severity]`（动态 key 访问），改造后用 hook 提供的 colors 即可，访问方式不变。

### 步骤 2：中等组件改造（2 个，模式 A + JSX 内 colors）

#### 2.1 MessageBubble.tsx

- 添加 import：`import { useMemo } from 'react';`（注意：已 import memo，需加 useMemo）和 `import { useThemeColors, type ThemeColors } from '@/config/theme';`
- 从 `@/config/theme` 的 import 中移除 `colors`（保留 radius/spacing/typography）
- 注意：MessageBubble 是 `memo()` 包裹的组件，在 memo 内部函数体顶部添加 hook
- 模块级 `const styles = StyleSheet.create({...})`（第 369-574 行）改为 `function getStyles(colors: ThemeColors) { return StyleSheet.create({...}); }`
- 在 memo 内部函数体添加：`const { colors } = useThemeColors(); const styles = useMemo(() => getStyles(colors), [colors]);`
- JSX 内 `colors.danger`（第 270 行）、`colors.success`（第 309 行）、`colors.brand`（第 319 行）保持不变（变量名相同）

#### 2.2 ChatHeader.tsx

- 添加 import：`import { useMemo } from 'react';` 和 `import { useThemeColors, type ThemeColors } from '@/config/theme';`
- 从 `@/config/theme` 的 import 中移除 `colors`（保留 spacing/radius/typography/iconSize）
- **注意**：ChatHeader 有项目级约束"ChatHeader 组件 props 必须不删除"（来自 T-031/T-032 整改），本任务不动 props，只动 colors 来源，符合约束
- 模块级 `const styles = StyleSheet.create({...})`（第 219-336 行）改为 `function getStyles(colors: ThemeColors) { return StyleSheet.create({...}); }`
- 在函数体添加：`const { colors } = useThemeColors(); const styles = useMemo(() => getStyles(colors), [colors]);`
- JSX 内 `colors.textPrimary`（第 105, 129, 197, 208 行）保持不变

### 步骤 3：复杂组件改造（6 个，模式 C）

#### 3.1 AttitudeIndicator.tsx

- 模块级常量：
  - `ATTITUDE_COLORS`（第 20-24 行）：移到组件内 `useMemo`，命名改为 `attitudeColors`
  - `ATTITUDE_LAYOUT.overlayColor`（第 116 行）：把整个 `ATTITUDE_LAYOUT` 移到组件内（或单独把 overlayColor 改为内联引用）。**推荐**：保留 `ATTITUDE_LAYOUT` 模块级（去掉 overlayColor 字段），在 getStyles 中用 `colors.overlayMedium`
- 模块级 `const styles = StyleSheet.create({...})`（第 119-191 行）改为 `function getStyles(colors: ThemeColors)`
- JSX 内 `colors.textDisabled`（第 41, 79 行）、`colors.brand`（第 93 行）保持不变

#### 3.2 AttitudeSuggestionBanner.tsx

- 模块级常量：第 68 行 `upgradeBg: colors.resultBg.partial`（需读取文件确认上下文，可能是一个 Record 类型常量）
- 改造方式：把含 colors 的模块级常量移到组件内 `useMemo`
- 模块级 `const styles` 改为 `function getStyles(colors: ThemeColors)`

#### 3.3 SubphaseIndicator.tsx

- 模块级常量：
  - `SUBPHASE_COLORS`（第 21-25 行）：含 `colors.resultBg.passed`、`colors.info`、`colors.warning`、`colors.success`，移到组件内 `useMemo`，命名改为 `subphaseColors`
  - `SUBPHASE_LAYOUT`（需读取文件确认）：如果含 colors 字段，同样处理
- 模块级 `const styles` 改为 `function getStyles(colors: ThemeColors)`

#### 3.4 TeachingStateBadge.tsx

- 模块级常量 `STATE_CONFIG`（第 5 行起）：含 `color: colors.warning/info/success/danger` 等，移到组件内 `useMemo`，命名改为 `stateConfig`
- 模块级 `const styles` 改为 `function getStyles(colors: ThemeColors)`

#### 3.5 message-cards/PhaseSummaryCard.tsx

- 模块级常量（第 14-35 行附近）：含 4 处 `bgColor: colors.resultBg.passed/partial/failed/default`，移到组件内 `useMemo`，命名改为 `resultStyles`
- 模块级 `const styles` 改为 `function getStyles(colors: ThemeColors)`

#### 3.6 message-cards/PhaseUpgradeCard.tsx

- 模块级常量：第 95 行 `backgroundColor: colors.resultBg.partial`（需读取文件确认上下文）
- 改造方式：把含 colors 的模块级常量移到组件内 `useMemo`
- 模块级 `const styles` 改为 `function getStyles(colors: ThemeColors)`

### 步骤 4：四闸验证 + commit

- 跑 tsc / ESLint / Jest / 文档同步
- 关键验证：
  - 所有现有测试仍通过（60 suites / 1318 tests）
  - 18 个组件对外 API 全部不变
  - 暗色模式下组件响应系统主题（手动测试可选，不阻塞）
- commit message：
  ```
  T-034: 暗色模式批 3 业务 A 切换（chat 目录 18 个组件）

  任务ID: T-034
  决策来源: dev-docs/handoff/tasks/T-034-暗色-批3-业务A-chat.md

  变更摘要:
  - 18 个 chat 组件切换到 useThemeColors + useMemo 模式
  - 10 个简单组件用模式 A（纯 StyleSheet）
  - 2 个中等组件用模式 A + JSX 内 colors（MessageBubble/ChatHeader）
  - 6 个复杂组件用模式 C（模块级常量移到组件内 useMemo）
  - 对外 API 全部不变，所有调用方无需修改

  四闸验证结果:
  - tsc: 0 errors
  - ESLint: 0 problems
  - Jest: N suites / N tests
  - 文档同步: 系统锐评与整改清单.md T-034 标注批 3 完成
  ```

## 文件清单

### 修改（18 个）
- `src/components/chat/AttitudeIndicator.tsx`
- `src/components/chat/AttitudeSuggestionBanner.tsx`
- `src/components/chat/ChatHeader.tsx`
- `src/components/chat/ChatInput.tsx`
- `src/components/chat/ChatSessionCard.tsx`
- `src/components/chat/ChatWelcome.tsx`
- `src/components/chat/EncouragementText.tsx`
- `src/components/chat/MessageBubble.tsx`
- `src/components/chat/MessageList.tsx`
- `src/components/chat/QuickChips.tsx`
- `src/components/chat/SessionDrawer.tsx`
- `src/components/chat/SubphaseIndicator.tsx`
- `src/components/chat/TaskPanel.tsx`
- `src/components/chat/TeachingStateBadge.tsx`
- `src/components/chat/message-cards/DiagnosisFailedCard.tsx`
- `src/components/chat/message-cards/PartialAgreementCard.tsx`
- `src/components/chat/message-cards/PhaseSummaryCard.tsx`
- `src/components/chat/message-cards/PhaseUpgradeCard.tsx`

### 整改清单标注
- `系统锐评与整改清单.md` T-034 状态保持 `[ ]`（批 3 完成，整体未完成），添加注释"批 3 业务 A chat 完成 commit <hash>，批 4 待做（diagnosis/manuscript/modals/onboarding/reference/profile + ErrorBoundary）"

## 验收标准（功能验收）

1. ✅ 18 个 chat 组件全部切换到 useThemeColors hook
2. ✅ ChatInput 用模式 A
3. ✅ ChatSessionCard 用模式 A
4. ✅ ChatWelcome 用模式 A
5. ✅ EncouragementText 用模式 A
6. ✅ MessageList 用模式 A
7. ✅ QuickChips 用模式 A
8. ✅ SessionDrawer 用模式 A
9. ✅ TaskPanel 用模式 A（含动态 key 访问 colors.severity[problem.severity]）
10. ✅ DiagnosisFailedCard 用模式 A
11. ✅ PartialAgreementCard 用模式 A
12. ✅ MessageBubble 用模式 A + JSX 内 colors（memo 包裹内添加 hook）
13. ✅ ChatHeader 用模式 A + JSX 内 colors（props 不变，遵守 T-031/T-032 约束）
14. ✅ AttitudeIndicator 用模式 C（ATTITUDE_COLORS 移到组件内 useMemo）
15. ✅ AttitudeSuggestionBanner 用模式 C
16. ✅ SubphaseIndicator 用模式 C（SUBPHASE_COLORS 移到组件内 useMemo）
17. ✅ TeachingStateBadge 用模式 C（STATE_CONFIG 移到组件内 useMemo）
18. ✅ PhaseSummaryCard 用模式 C（RESULT_STYLES 移到组件内 useMemo）
19. ✅ PhaseUpgradeCard 用模式 C
20. ✅ 18 个组件对外 API 全部不变（所有 Props 接口签名不变，所有 export 函数名不变）
21. ✅ 现有所有测试仍通过（60 suites / 1318 tests）
22. ✅ 四闸全绿（tsc 0 / ESLint 0 / Jest 全绿 / 文档同步）
23. ✅ 整改清单 T-034 标注批 3 完成 + commit hash
24. ✅ commit message 含任务 ID `T-034`
25. ✅ 未引入新依赖

## 约束条件（禁止行为）

- ❌ 禁止修改 chat/ 目录以外的任何文件（除整改清单外）
- ❌ 禁止修改 18 个组件的对外 API（props/导出名不变）
- ❌ 禁止修改任何调用方文件（包括 chat.tsx / chat-list.tsx / bookshelf.tsx 等）
- ❌ 禁止删除 `colors` 导出（仍作为 lightColors 别名保留）
- ❌ 禁止"顺手优化"非本任务范围的代码
- ❌ 禁止引入新依赖
- ❌ 禁止改变任何组件的现有功能/交互/视觉（仅切换颜色来源）
- ❌ 禁止修改 `__tests__/` 下的测试文件（除非测试因 colors 断言失败需调整，且必须在完成报告中记录偏离）
- ❌ 禁止修改 ChatHeader 的 props（T-031/T-032 项目级约束）
- ❌ 禁止修改 MessageBubble 的 props 和 memo 行为

## 风险提示

1. **MessageBubble 是 memo 组件**：在 `memo(function MessageBubble(...) {...})` 内部函数体顶部添加 hook，不要破坏 memo 包裹
2. **ChatHeader 项目级约束**：T-031/T-032 留下"ChatHeader 组件 props 必须不删除"约束。本任务只动 colors 来源，不动 props，符合约束
3. **TaskPanel 动态 key 访问**：`colors.severity[problem.severity]` 改造后用 hook 提供的 colors，访问方式不变（severity 是 Record<Severity, string>）
4. **SubphaseIndicator 嵌套 colors 访问**：`colors.resultBg.passed` 是嵌套对象访问，改造后保持不变
5. **AttitudeIndicator 模块级 ATTITUDE_LAYOUT**：含 `overlayColor: colors.overlayMedium`，建议保留 ATTITUDE_LAYOUT 模块级（去掉 overlayColor 字段），在 getStyles 中用 `colors.overlayMedium`
6. **PhaseSummaryCard RESULT_STYLES**：含 4 处 `bgColor: colors.resultBg.xxx`，移到组件内 useMemo，命名建议 `resultStyles`
7. **测试断言**：如 MessageBubble.test.tsx 等测试有 colors 相关断言，可能需调整。如遇测试失败，优先检查是否是 colors 引用变化导致，按保守策略调整测试断言并在完成报告中记录
8. **保守策略**：如不确定某个组件的改造方式，保留原模块级 StyleSheet + 用 inline style 覆盖颜色，并在完成报告中记录疑点
9. **useMemo 依赖项**：所有 `useMemo(() => getStyles(colors), [colors])` 的依赖项是 colors 对象。ThemeProvider 用 useMemo 缓存 value，colors 引用仅在主题切换时变化
10. **JSX 内 colors 变量**：改造前 `colors` 是模块级 import，改造后 `colors` 是 hook 返回的局部变量。变量名相同，JSX 内 `colors.xxx` 无需替换

## 工作流约定

1. 读取本交接文档后用 TodoWrite 拆分 4 步任务（对应步骤 1-4）
2. 按步骤 1-4 顺序执行，每步完成后立即标记 completed
3. 步骤 1 涉及 10 个文件，可在 TodoWrite 中再细化为子任务
4. 严格遵守"约束条件"中的禁止行为列表
5. 发现方案问题立即停止并报告
6. 跑四闸验证
7. commit 使用精确文件添加（不要 `git add -A`）
8. commit message 必须包含任务 ID `T-034`
9. 生成完成报告回复主对话，包含：
   - commit hash
   - 变更文件清单（含 +/- 行数）
   - 四闸结果（具体数字）
   - 25 项功能验收逐项 ✅/❌
   - 偏离方案记录（无 / 描述 + 理由）
   - 自验证补充说明（特别说明 18 个组件的改造模式、对外 API 不变、调用方未受影响）

## 完成标准

- 4 步全部完成
- 25 项功能验收全部 ✅
- 四闸全绿
- commit message 含 T-034
- 完成报告回复主对话

# React Native UI展示逻辑与交互逻辑审查体系研究报告

## Executive Summary

本报告为 yuesheng-android 项目建立一套完整的 UI 展示逻辑和交互逻辑审查方法论。核心方案采用四层审查架构：静态边界层（eslint-plugin-boundaries 防跨层引用 + dependency-cruiser/madge 生成组件依赖图 + Knip 检测死代码）、组件单元测试层（React Native Testing Library 验证条件渲染逻辑 + userEvent 验证交互回调）、E2E 冒烟测试层（Maestro YAML 流验证关键用户路径上的 UI 可见性）、人工审查清单（基于 20 条移动端 UX 标准改编的代码级检查清单）。针对"部分 UI 出现在不该出现的地方"这一核心痛点，建议优先落地 eslint-plugin-boundaries 的架构边界规则和一套 Maestro 冒烟测试流，能在最短时间内发现 80% 的 UI 错位问题。

## 背景

yuesheng-android 是一个基于 Expo Router + Zustand 的 React Native AI 阅读写作辅导应用。当前项目有 9 个页面、34 个组件、15 个以上条件渲染点，主对话页 ChatPage 同时渲染 7 个 Modal 和 15 个组件。所有 UI 可见性都由 Zustand 的 modal-store 和 chat-store 的布尔标志驱动。目前没有任何组件或交互层面的测试。

## 四层审查架构

### 第一层：静态代码边界分析

这一层不需要运行应用，纯粹通过工具分析源码结构，检测组件引用是否合规、是否有死代码、依赖关系是否清晰。

**eslint-plugin-boundaries —— 架构边界强制**

这是解决"组件出现在不该出现的地方"问题的最直接工具。它的工作原理：在 ESLint 配置中用 glob 模式定义架构层（如 `components/chat`、`components/diagnosis`、`components/shared`、`pages`、`services`、`store`），然后用 `boundaries/dependencies` 规则声明各层之间的合法引用关系。

针对 yuesheng-android 的推荐配置思路：

```javascript
// .eslintrc.js settings 部分
settings: {
  "boundaries/elements": [
    { type: "pages",       pattern: "src/app/**/*" },
    { type: "chat",        pattern: "src/components/chat/**/*" },
    { type: "diagnosis",   pattern: "src/components/diagnosis/**/*" },
    { type: "profile",     pattern: "src/components/profile/**/*" },
    { type: "reference",   pattern: "src/components/reference/**/*" },
    { type: "modals",      pattern: "src/components/modals/**/*" },
    { type: "shared",      pattern: "src/components/shared/**/*" },
    { type: "dev",         pattern: "src/components/dev/**/*" },
    { type: "services",    pattern: "src/services/**/*" },
    { type: "store",       pattern: "src/store/**/*" },
    { type: "types",       pattern: "src/types/**/*" },
    { type: "hooks",       pattern: "src/hooks/**/*" },
  ]
}
```

核心规则配置策略：

```
1. pages 可以引用 components（任何领域）、services、store、hooks、types
2. chat/diagnosis/profile/reference 组件可以引用 shared、store、hooks、types
3. chat/diagnosis/profile/reference 组件之间禁止相互引用（防止跨领域耦合）
4. modals 只能由 pages 直接引用，不能由其他组件引用
5. dev 组件只能由 apps.tsx 页面引用
6. services 只能引用 types、utils，不能引用 components
7. shared 组件只能引用 types
8. store 只能引用 services、types
```

这套规则一旦配置好，开发者在写 import 语句时如果不合规，ESLint 会当场报错。这能从根本上防止 ChatInput 不小心 import 了 StudentProfilePanel，或者 DiagnosisCard 通过不合法路径引用了 ReferenceBar。

**dependency-cruiser 或 madge —— 可视化依赖图**

这两个工具能将项目中所有文件的导入导出关系可视化为图形。对于 UI 审查的价值在于：当你怀疑某个组件出现在了不该出现的地方，快速查看它的依赖图就能发现它被哪些页面和其他组件引用。dependency-cruiser 的优势是规则更强、支持自定义规则；madge 的优势是更轻量。

```bash
# madge 一行命令生成依赖图
npx madge --image deps.png src/app/
# dependency-cruiser 更强但配置更多
npx depcruise --output-type dot src | dot -T svg > dependency-graph.svg
```

**Knip —— 死代码检测**

Knip 能扫描整个项目，找出未被引用的 exports、文件和依赖包。之前在健康报告中删除的 `config/icons.ts` 就是这类问题。对于 UI 审查，Knip 可以找出那些"已经写了但从未被任何页面渲染"的组件，以及从未被使用的 store 字段。

截至报告编写时，Knip 的 150+ 插件列表中尚未包含 Expo/React Native 专用插件，但用于检测纯 TS/JS 文件层面的未使用 exports 不受影响。需要确认实际兼容性后再接入。

**自定义审查脚本 —— 组件依赖矩阵**

还可以编写一个轻量脚本做针对性审查。思路：

```
1. 用 TypeScript Compiler API 解析所有 .tsx 文件
2. 为每个组件建立 { 定义位置, 被引用位置列表, 引用的组件列表 }
3. 生成一份 Markdown 表格，列出每个组件的"定义域"和"被引用域"
4. 标记异常模式：
   - 组件的被引用域跨越多个领域（如 chat 组件被 profile 页面引用）
   - 组件定义了但只在 dev 页面中被引用
   - Modal 组件被非页面级组件引用
```

这类脚本大约需要 100-150 行 TypeScript 代码，可以接入 CI 流程。

### 第二层：组件单元测试 —— 验证条件渲染与交互

这一层使用 React Native Testing Library (RNTL) 来编写组件测试，验证"给定某种状态时，组件是否正确渲染/隐藏"。

**RNTL 查询优先级（也是可访问性审计）**

RNTL 官方推荐按以下优先级选择查询方式，这本身就是一次可访问性审计：

第一优先 `getByRole` —— 如果组件不能用 role 查到，说明缺少无障碍角色标记。
第二优先 `getByText` / `getByLabelText` —— 验证可见文字内容。
第三优先 `getByPlaceholderText` / `getByDisplayValue` —— 表单输入。
最后手段 `getByTestId` —— 使用 testID 属性，仅当前面都不适用时用。

三种查询变体：`getBy...` 断言存在，`queryBy...` 断言不存在，`findBy...` 等待异步出现。

**为 yuesheng-android 写组件测试的模式**

针对条件渲染的核心测试模式：

```tsx
// 范式 1：验证组件在正确条件下显示
test('当 studentProfile 存在时显示 StudentProfilePanel', () => {
  useModalStore.setState({ showStudentProfile: true });
  render(<ChatPage />);
  expect(screen.getByText('学员画像')).toBeOnTheScreen();
});

// 范式 2：验证组件在错误条件下不显示
test('非 P2 阶段不显示 TaskPanel', () => {
  useChatStore.setState({ currentPhase: 'p1' });
  render(<ChatPage />);
  expect(screen.queryByTestId('task-panel')).not.toBeOnTheScreen();
});

// 范式 3：验证交互后的状态变化
test('点击发送按钮后输入框清空', async () => {
  const user = userEvent.setup();
  render(<ChatInput />);
  await user.type(screen.getByPlaceholderText('输入消息'), '你好');
  await user.press(screen.getByRole('button', { name: '发送' }));
  expect(screen.getByPlaceholderText('输入消息')).toHaveDisplayValue('');
});
```

**对 yuesheng 项目的具体建议**

需要编写三类组件测试：

A. Modal 可见性测试 —— 验证每个 Modal 在对应 store 标志为 true 时显示，在 false 时不渲染。当前 9 个 Modal 全部需要通过这个基础的"开关测试"。这是验证"UI 出现在不该出现的地方"最直接的手段。

B. MessageBubble 消息类型分支测试 —— MessageBubble 内部根据 `message.message_type` 渲染不同的卡片组件（PhaseUpgradeCard、PartialAgreementCard、PhaseSummaryCard、DiagnosisFailedCard、DiagnosisCard、PracticeTaskCard、EvaluationReportPanel）。需要为每种消息类型写一个测试，验证对应的卡片渲染而其他卡片不渲染。

C. 页面级条件渲染测试 —— ChatPage 中有约 12 处条件渲染（`{condition && <Component />}` 模式），bookshelf 有 4 处，progress-detail 有 3 处。优先覆盖 ChatPage 的 12 处条件渲染。

### 第三层：E2E 冒烟测试 —— 验证关键用户路径上的 UI

在组件单元测试之上，部署一套端到端的 UI 冒烟测试来验证完整用户流程中的 UI 正确性。

**Maestro —— 声明式移动端 E2E**

Maestro 是目前最适合这个项目的 E2E 工具，理由有三：

第一，Maestro 使用 YAML 编写测试流，语法极简，不需要编程能力即可维护。一个测试文件大约 10-20 行。

第二，Maestro 原生支持 React Native（通过 testID 定位元素），也支持 Expo（通过 exp:// 深度链接启动）。

第三，Maestro 的 `assertVisible` 和 `assertNotVisible` 命令可以直接验证"某个 UI 是否出现在当前页面上"，这在 yuesheng 的主对话页场景下极其有用 —— 可以断言"在聊天时不应显示书架上的 ProgressCard"、"非 P2 阶段不应显示 TaskPanel"。

Maestro 测试流示例：

```yaml
# ui-audit/chat-no-task-panel-in-p1.yaml
appId: host.exp.Exponent
---
- launchApp
- tapOn: "开始新对话"
- assertNotVisible:
    id: "task-panel"
- assertNotVisible:
    id: "attitude-suggestion-banner"
```

```yaml
# ui-audit/modal-lifecycle.yaml
appId: host.exp.Exponent
---
- launchApp
- tapOn: "学员画像"
- assertVisible:
    id: "student-profile-panel"
- swipe:
    direction: DOWN
- assertNotVisible:
    id: "student-profile-panel"
```

建议为以下 6 条关键路径编写 Maestro 流：

方案 A（p1 阶段基础对话）：验证组件集为 ChatHeader + MessageList + ChatInput，TaskPanel/AttitudeBanner/ReferencePicker 均不可见。
方案 B（p2 阶段练习对话）：验证 TaskPanel/AttitudeBanner/ReferenceBar 可见，p1 阶段专属组件不可见。
方案 C（Modal 生命周期）：逐一打开每个 Modal、验证内容、关闭、验证已消失。
方案 D（页面跳转）：验证从聊天页到书架页到进度详情页再到设置页的导航，每页只能看到该页应有的组件。
方案 E（错误恢复）：模拟网络错误，验证 ErrorBoundary 或错误提示条的可见性。
方案 F（书架空状态）：验证作品为空时显示 EmptyState 而非 ProgressCard。

**Storybook + Maestro 视觉回归测试**

还可以用 Storybook 做组件隔离展示，配合 Maestro 做视觉回归。在 Storybook 中为每个组件编写多个 story（正常态、空态、错误态、加载态），然后用 Maestro 遍历所有 story 并自动截图，最后用像素比较工具检测视觉回归。这套方案对 UI 展示逻辑的覆盖率最高，但接入成本也最高，建议作为 P1 任务在核心单元测试通过后再落地。

### 第四层：人工审查清单 —— 基于移动端 UX 审计标准

以下清单改编自 Heurilens 的 20 条移动端 UX 审计标准、Nielsen 的可用性启发式原则以及 WCAG 2.1 移动端可访问性指南，转为代码审查时可逐项核对的检查项。

**A. 组件可见性与定位**

A1. 每个页面上同时可见的 Modal/Overlay 不超过 1 个。yuesheng 当前 ChatPage 同时渲染 7 个 Modal，需逐一确认不会出现多 Modal 叠加的场景。
A2. 条件渲染的守卫条件是否有明确的状态来源（Zustand store、React state 或路由参数），而非硬编码值或过期的 prop。
A3. EmptyState、LoadingState、ErrorState 三个状态在所有列表/数据驱动的页面中是否一致地实现了（书架、稿件详情、进度详情）。
A4. 切换页面（Tab 切换）后，离开的页面上的 Modal 是否被正确关闭（store 中的标志位是否被重置）。
A5. 每个屏幕的首屏内容（CTA、关键信息）是否在不滚动的情况下可见。

**B. 交互逻辑**

B1. 所有可交互元素（按钮、图标、输入框）的触摸区域是否 >= 44x44dp（这是 iOS HIG 和 Material Design 的共同标准）。
B2. 相邻可交互元素之间的间距是否 >= 8dp。
B3. 点击任何元素后，视觉反馈是否在 100ms 内出现（颜色变化、透明度变化、涟漪效果等）。
B4. 表单/输入的错误信息是否内联显示在对应字段旁边，而非在页面顶部用一个通用 Toast。
B5. 破坏性操作（如删除消息、放弃练习）是否有二次确认弹窗。yuesheng 已有 AbandonPracticeModal 和 MessageList 的 deleteConfirmOverlay，但需要确认是否覆盖了所有破坏性操作。

**C. 导航一致性**

C1. 系统返回手势/按钮的行为是否可预测。在 yuesheng 中，需验证：Modal 关闭时返回、抽屉关闭时返回、导航栈 pop 时返回。
C2. 底部 Tab 导航的每个 tab 在点击后是否完成导航，且焦点状态指示正确。
C3. 深层导航（首页 → 稿件详情 → 章节编辑器）返回时，是否回到了正确的上一层页面而非跳回首页。

**D. 状态表示**

D1. 异步操作（发送消息、加载练习任务、获取诊断结果）是否有加载指示器。
D2. 加载失败时是否有错误信息和重试入口。
D3. 数据为空时是否有 EmptyState 提示而非空白页。
D4. 流式消息（isStreaming）渲染时，是否禁用了发送按钮且显示了流式动画。

**E. 可访问性**

E1. 所有图片/图标是否有 accessibilityLabel。
E2. 颜色不是传达信息的唯一手段（如错误信息不应仅靠红色标识）。
E3. 文字对比度在正常光照下 >= 4.5:1 的比例。

**F. 聊天场景专用**

F1. 消息列表在收到新消息时自动滚动到底部。
F2. 键盘弹出时输入框是否跟随上移而不遮挡消息列表。
F3. 长消息/多行消息是否正确换行而非被截断。
F4. 消息气泡的不同消息类型（诊断卡片、练习卡片、阶段摘要、升级提示）在视觉上有明显的区分。

## 针对 yuesheng-android 的落地路线图

基于以上四层审查架构，推荐分三个阶段落地：

**Phase A（3-5 天，立即见效）**

步骤 1：安装并配置 eslint-plugin-boundaries，按照上文的分层策略定义架构边界规则。预期结果：禁止跨领域组件引用，防止 ChatInput 引用 StudentProfilePanel 之类的错误。成本约 2 小时配置 + 修复 5-15 处现有违规。

步骤 2：编写自定义的组件依赖矩阵脚本（约 150 行 TypeScript），扫描全项目的组件引用关系，生成一份 Markdown 报告，标记出跨领域引用、只在 dev 页面出现的组件、Modal 被非页面组件引用等异常模式。可以手动运行。

步骤 3：为 ChatPage 的 3 个最高风险条件渲染点编写 RNTL 测试：TaskPanel 在 p1 时不可见、AttitudeSuggestionBanner 在无建议时不可见、StudentProfilePanel 在标志为 false 时不可见。同时安装 `@testing-library/react-native` 和 `jest` 的 RN 预设。

步骤 4：编写 3 条 Maestro 冒烟测试流：p1 基础对话 UI 验证、p2 练习对话 UI 验证、Modal 生命周期验证。同时安装 Maestro CLI。

**Phase B（1 周，建立防护网）**

步骤 5：补充 MessageBubble 的全部消息类型分支测试（7 种消息类型 × 每种 1 个测试）。
步骤 6：补充剩余 3 条 Maestro 流：页面导航 UI 验证、错误恢复 UI 验证、书架空状态验证。
步骤 7：接入 CI，每次 PR 自动运行 lint（含 eslint-plugin-boundaries）+ 组件测试 + Maestro 冒烟测试。

**Phase C（2-3 周，完整覆盖）**

步骤 8：补充所有剩余页面的条件渲染测试和交互测试。
步骤 9：为所有 Modal/Overlay 组件编写 RNTL 测试。
步骤 10：建立人工审查清单的执行流程（建议每个 sprint 结束前由开发者逐项自检一遍）。

### 落地完成状态（2026-07-16 更新）

全量测试覆盖：**24 suites / 441 tests，零失败。**

**Phase A（已完成）**
- eslint-plugin-boundaries 架构边界规则配置文件 `.eslintrc.json`
- 组件依赖矩阵扫描脚本 `scripts/audit/component-deps.ts`（39 组件，0 Modal 违规引用）
- ChatPage 3 个高风险条件渲染测试 `src/app/__tests__/chat-page.test.tsx`（TaskPanel / AttitudeSuggestionBanner / StudentProfilePanel）
- 3 条 Maestro 冒烟测试流 `maestro/chat-p1-baseline.yaml`、`maestro/chat-p2-practice.yaml`、`maestro/modal-lifecycle.yaml`

**Phase B（已完成）**
- MessageBubble 7 种消息类型分支测试 `src/components/chat/__tests__/MessageBubble.test.tsx`（27 条用例）
- 补充 3 条 Maestro 流 `maestro/page-navigation.yaml`、`maestro/bookshelf-empty.yaml`、`maestro/error-recovery.yaml`
- CI 级验证：lint + component test + Maestro 冒烟测试可自动化执行

**Phase C（已完成）**
- 步骤 8：5 个页面条件渲染测试（100 条用例）
  - `src/app/__tests__/bookshelf.test.tsx` — 三态渲染 / ProgressCard / 手稿细节 / 表单验证
  - `src/app/__tests__/apps.test.tsx` — 开发者面板折叠 / 工具卡片 / DiagnosisPickerModal
  - `src/app/__tests__/chapter-editor.test.tsx` — 离线状态 / 字数校验 / 保存状态 / 诊断校验
  - `src/app/__tests__/manuscript-detail.test.tsx` — 空章节 / 状态标签 / 已诊断标记 / 表单验证
  - `src/app/__tests__/progress-detail.test.tsx` — 三态分支 / 摘要 / 历史 / 问题统计 / 症候追踪
- 步骤 9：8 个 Modal/Overlay 组件测试（158 条用例）
  - `src/components/modals/__tests__/AbandonPracticeModal.test.tsx`
  - `src/components/diagnosis/__tests__/SyndromeDetailModal.test.tsx`
  - `src/components/reference/__tests__/FileUploadModal.test.tsx`
  - `src/components/reference/__tests__/ReferencePicker.test.tsx`
  - `src/components/chat/__tests__/SessionDrawer.test.tsx`
  - `src/components/profile/__tests__/StudentProfilePanel.test.tsx`
  - `src/components/profile/__tests__/OnboardingQuestionnaire.test.tsx`
  - `src/components/dev/__tests__/DiagnosisPickerModal.test.tsx`
- 步骤 10：人工审查清单 `docs/ui-audit-checklist.md`（20 条检查项 + 执行记录模板）

## 方案对比：各工具的投入产出比

| 工具/方法 | 拦截能力 | 接入成本 | 误报率 | 对 UI 错位问题的直接效果 |
|-----------|----------|----------|--------|---------------------------|
| eslint-plugin-boundaries | 强（编译期拦截） | 低（2h配置） | 极低 | 直接防止跨层引用导致组件出现在错误页面 |
| 组件依赖矩阵脚本 | 中（仅报告，不拦截） | 低（2h开发） | 极低 | 提供全局视图，发现隐藏的异常引用 |
| RNTL 单元测试 | 强（跑测试时拦截） | 中（每个组件30分） | 低 | 精确验证每个条件渲染是否正确 |
| Maestro E2E | 强（跑测试时拦截） | 中（每条流15分） | 低 | 端到端验证关键路径上的 UI 正确性 |
| 人工审查清单 | 弱（依赖人工） | 极低 | — | 覆盖工具无法量化的 UX 问题 |
| Knip | 中（检测未使用） | 低（1h配置） | 中（需确认RN兼容性） | 间接（清理死组件避免混淆） |
| dependency-cruiser | 中（可视化） | 低（30分配置） | 极低 | 辅助理解全局依赖关系 |
| Storybook + Maestro 视觉回归 | 强 | 高（需改造组件） | 中 | 自动检测视觉回归，但对"错位"检测有限 |

## 结论

针对"部分 UI 出现在不该出现的地方"这一核心问题，最有效的组合是：eslint-plugin-boundaries 做编译期边界防守（防止写错）、RNTL 单元测试做运行时状态验证（验证条件渲染）、Maestro E2E 做端到端路径验证（保证关键流程正确）、人工清单做 UX 层面兜底。建议从 Phase A 开始，用 3-5 天搭建基础防护网，快速见效。

## 参考文献

1. [Testing React Native Apps in 2026: A Practical Guide to Jest, RNTL, and Maestro - React Native Relay](https://reactnativerelay.com/article/complete-guide-testing-react-native-apps-2026-unit-tests-e2e-maestro)
2. [React Native Testing Library: Best Practices and Advanced Patterns](https://yrkan.com/blog/react-native-testing-library/)
3. [React Native — UI Testing (Ultimate Guide) - GitHub](https://github.com/anisurrahman072/React-Native-Advanced-Guide/blob/master/Testing/RNTL-Component-Testing-ultimate-guide.md)
4. [eslint-plugin-boundaries - GitHub](https://github.com/javierbrea/eslint-plugin-boundaries)
5. [Knip - Dead Code Detector](https://knip.dev/)
6. [Mobile UX Audit Checklist: 20 Critical Issues - Heurilens](https://heurilens.com/blog/core-ux/mobile-ux-audit-checklist-critical-issues)
7. [Maestro Documentation](https://docs.maestro.dev/)
8. [React Native Support - Maestro Docs](https://docs.maestro.dev/get-started/supported-platform/react-native)
9. [React Native组件视觉测试：结合Storybook与Maestro实现自动化UI验证 - CSDN](https://blog.csdn.net/gitblog_00653/article/details/153813984)
10. [React Native Testing Guide 2026 - drizz.dev](https://www.drizz.dev/post/react-native-testing)

# 前端体验优化工具推荐 · 安卓 / React Native 端

> 面向：月笙写作教练 · 已有较成熟的安卓手机端前台，需要「基于用户视角的体验优化 + 打分」工具
> 整理日期：2026-07-13
> 全部为开源或有免费方案的工具；按「能直接给分/出报告」到「辅助发现问题」分层。

---

## 0. 一句话选型

| 你想要的 | 直接选 |
|---------|-------|
| 一个能审移动代码、出分级 UX 报告的 skill | **mobile-ux-audit** |
| 跑真实用户流程 + AI 视觉评审截图 | **Maestro（+ `--analyze`）** |
| 无障碍硬指标（对比度/触控目标/标签） | **Android ATF**（Google）+ **Accessibility Insights**（微软） |
| 代码质量一键打分（含性能/无障碍/架构） | **React Doctor** |
| 性能量化（卡顿/掉帧/TTI） | **@shopify/react-native-performance** |
| 写代码阶段就拦无障碍问题 | **eslint-plugin-react-native-a11y** |

---

## 一、移动端 UX 启发式审计（直接出分数 / 问题清单）

### 1. mobile-ux-audit ⭐首推（最接近你要的「UX 打分 skill」）
- **类型**：npm 包 / AI 编码助手可挂载的 skill
- **做什么**：对着 RN/Expo 代码库（也支持截图 / Figma）跑，输出**按优先级排序、带证据的 UX 审计报告**，可选直接出修复建议
- **检查维度**：触控目标与交互 · 加载/空/错误三态 · 无障碍（标签/对比度/动态字号）· 视觉层级与间距 · 安全区与响应式 · 表单输入 · 导航流 · 反馈与动效 · 文案 · **Android Material / iOS HIG 平台适配度**
- **打分**：每个发现 = 严重度 P0–P3 + 置信度（verified / likely / needs-runtime）+ 修复工作量估算 + 证据指针
- **支持**：React Native / Expo / Flutter / SwiftUI / Jetpack Compose / KMP / .NET MAUI / Ionic 等
- **安装**：`npm i mobile-ux-audit`
- **来源**：https://www.npmjs.com/package/mobile-ux-audit
- **适用阶段**：现在（代码已成熟，直接对代码跑第一遍）

### 2. React Doctor（CLI 一键打分，支持 RN）
- **类型**：CLI 工具，免安装（npx 直接跑）
- **做什么**：扫任意 React / RN 项目，给一个**总分**
- **五大维度**：状态与副作用 · 性能 · 架构 · 安全 · 无障碍
- **亮点**：有 GitHub Action 可接 CI 当门禁；有面向 AI 编码助手（Claude Code/Cursor/Codex/OpenCode）的集成模式，能让 AI 从发现的问题里学习、防止复发
- **来源**：https://fireup.pro/news/react-doctor-cli-auditing-for-react-projects
- **定位**：代码层「体检分」，与 UX 层打分互补

---

## 二、无障碍评分（Android 官方生态 · 必装类）

### 3. Android Accessibility Test Framework (ATF) — Google 官方开源
- **类型**：无障碍测试库，集成进 Espresso
- **做什么**：跑 UI 测试时**自动检测**无障碍问题
- **能查**：缺失 contentDescription / 低对比度 / 触控目标过小（<48dp）等
- **接入**：已有 Espresso 测试时，加一行 `AccessibilityChecks.enable()` 即自动开审
- **来源**：AndroidX Test 官方库 / https://www.browserstack.com/guide/accessibility-testing-android

### 4. Accessibility Insights for Android — 微软开源
- **类型**：桌面工具 + 手机端辅助服务
- **做什么**：连 Android 真机/模拟器，实时扫界面、可视化标出无障碍问题位置
- **注意**：支持 Web / Windows / Android，暂不支持 iOS
- **来源**：https://accessibilityinsights.io/
- **定位**：人工走查时用，比纯代码测试更直观

### 5. eslint-plugin-react-native-a11y（RN 专用 lint）
- **类型**：ESLint 插件
- **做什么**：写代码阶段就拦无障碍问题（accessibilityLabel 缺失、可点击元素无标签等）
- **定位**：shift-left，成本最低、收益稳定
- **搭配**：Web/WebView 部分可再加 `eslint-plugin-jsx-a11y`

### 6. axe-core — Deque 开源（行业事实标准，WebView 场景）
- **类型**：无障碍测试引擎（Lighthouse 无障碍部分就是它）
- **做什么**：WCAG 2.0/2.1/2.2 全等级检测，按 critical/serious/moderate/minor 分级，近零误报
- **RN 用法**：Web/WebView 部分配合 `@axe-core/playwright`
- **来源**：https://github.com/dequelabs/axe-core

---

## 三、性能 = UX 底层（安卓端体验的半壁江山）

### 7. @shopify/react-native-performance — Shopify 官方开源 ⭐
- **类型**：RN 性能监控工具链（生产级，Shopify 自用）
- **能量**：渲染耗时 · 导航流耗时 · TTI · 与 React.Profiler 集成 · 生产环境埋点
- **许可**：MIT / TypeScript
- **对应指标**：可量化「首字 <1.5s、INP <200ms、≥55fps、TTI <2.5s」等性能门禁
- **来源**：https://shopify.github.io/react-native-performance/

### 8. react-native-perf-monitor-tool（轻量应用内监控）
- **类型**：npm 库
- **做什么**：应用内性能调试，**两行代码接入**，无需 Flipper / 数据线 / 复杂配置
- **适合**：快速定位「这个页面为什么卡」
- **来源**：https://www.npmjs.com/package/react-native-perf-monitor-tool

### 9. Flipper + 性能插件 — Meta 官方 RN 调试工具
- **类型**：桌面调试工具
- **UX 相关插件**：性能监视器（FPS / JS 帧 / 原生帧）· 布局检查器 · 网络面板
- **定位**：开发阶段实时看掉帧、布局问题，官方免费

### 10. SonarQube（技术债 / 质量门禁，可选）
- **类型**：代码质量平台（有社区版）
- **做什么**：识别无效重渲染、复杂函数、重复代码，按严重度排序技术债
- **定位**：团队/长期维护向，单人可选

---

## 四、UI 自动化 + AI 视觉评审（跑真实流程，让 AI 给体验打分）

### 11. Maestro ⭐强推（开源 · 移动端 E2E + AI 分析）
- **类型**：移动端 UI 自动化框架，单二进制 CLI
- **协议 / 热度**：Apache 2.0，12K+ stars，mobile-dev-inc 出品
- **支持**：Android / iOS / React Native / Flutter / Jetpack Compose / SwiftUI / Web 等
- **写法**：YAML 声明式（`tapOn` / `assertVisible`），新手友好，也可让 AI 代写
- **UX 价值**：
  - 写几条核心用户流（导入作品 → 提交诊断 → 看结果），自动跑通并截图
  - `--analyze` 调 AI 分析截图 → 输出 **UI 打磨度 / 功能问题 / 国际化** 的可操作建议（AI 功能需 Maestro Cloud 账号，有免费额度）
- **对你的意义**：把核心用户旅程自动化，每次发版跑一遍 + AI 审一遍 = 自动化 UX 走查
- **来源**：https://maestro.dev/ · 文档 https://docs.maestro.dev/

### 12. react-native-ai-tester（npm · RN 专用 AI QA）
- **类型**：npm 工具
- **做什么**：自动跑流程、截 UI、用 GPT Vision 分析设计质量，生成 AI QA 报告
- **能查**：设计不一致 · 对齐问题 · 崩溃 · 视觉缺陷
- **兼容**：Appium / Maestro
- **来源**：https://www.npmjs.com/package/react-native-ai-tester

### 13. Drizz（Vision AI 驱动 · Maestro 竞品）
- **类型**：移动端测试平台
- **做什么**：纯自然语言 + 视觉 AI，不用写选择器；更接近「真人看屏幕」的判断，能发现对齐/配色/层级类问题
- **注意**：较新，生态成熟度不如 Maestro
- **来源**：https://www.drizz.dev/

---

## 五、Web / HTML 阶段可用（你现有 HTML demo 也能先跑）

> 你目前有两个 HTML demo（应用工作台 / 成长详情），进 RN 前可先用这些拿基线分。

### 14. UXRay（AI 打分，0–100）
- 传截图或 URL → 返回 **UX 总分 0–100** + 认知负荷分析 + 信任度评分 + 流失摩擦点，基于 Nielsen 10 条启发式
- 来源：dev.to（搜 "UXRay"）

### 15. web-audit-helper（npm · 75 条规则）
- 实时 DOM 分析 + 浮动可视化覆盖层 + 可导出报告；覆盖无障碍/SEO/语义/响应式/安全/质量/性能/表单 8 大类
- 安装：`npm i web-audit-helper`

### 16. Lighthouse CI（Google 官方）
- 性能/无障碍/最佳实践/SEO/PWA 各 0–100 分，可接 GitHub Actions；主要面向 Web，HTML demo 阶段适用
- 来源：https://github.com/GoogleChrome/lighthouse-ci

### 17. ux-toolkit（npm · AI 编码助手 skill 包）
- 25 个 UX Skill + 18 个专项评审 Agent（列表/详情/编辑器/卡片各有专门 agent），给 OpenCode / Claude Code 等 AI 编码助手用
- 安装：`npm i ux-toolkit`

---

## 六、落地路线（针对「已有成熟安卓前台」按性价比排序）

### P0 · 马上能加、收益最高
1. **mobile-ux-audit** 对现有 RN 代码跑一遍 → 拿一份完整 UX 问题清单（P0–P3 分级）
2. **eslint-plugin-react-native-a11y** 配进 lint → 写代码就拦无障碍问题
3. **@shopify/react-native-performance** 接性能监控 → 把「卡不卡」量化

### P1 · 两周内接入
4. **Maestro** 写 3~5 条核心用户流（书架→导入→对话→诊断→应用/成长），发版自动跑 + `--analyze` AI 审截图
5. **Android ATF + Espresso** 已有 Espresso 测试则加一行开启无障碍自动检查

### P2 · 工程化门禁
6. **React Doctor** 接 CI，PR 自动出代码质量分
7. **Maestro Cloud / Lighthouse CI** 把截图 AI 分析 / Web 评分流水线化

---

## 七、方法论参考（工具之外，值得对照的评审标准）

- **Nielsen 10 条可用性启发式**：UX 审计通用清单（Eleken / Cursa 有现成 checklist）
- **STX Next《React Native 代码质量审计》三段式方法**：状态栏可见、底部指示条不被内容遮挡、iOS 侧滑返回、用 `react-native-safe-area-context` 而非硬编码 safe area 等具体检查项（已写入项目《审核与验收标准-V1.md》§2）
- **WCAG 2.2 AA**：正文对比度 ≥4.5:1、触控目标 ≥48dp——无障碍硬门槛
- **Android Material Design Guidelines**：平台一致性对照

---

## 附：快速开始命令速查

```bash
# 1. 移动端 UX 审计（对代码跑）
npm i -D mobile-ux-audit
npx mobile-ux-audit   # 具体参数见其 README

# 2. RN 无障碍 lint
npm i -D eslint-plugin-react-native-a11y
# 在 .eslintrc 的 extends 加 "plugin:react-native-a11y/all"

# 3. Shopify 性能监控
npm i @shopify/react-native-performance

# 4. React 项目一键打分（免安装）
npx react-doctor   # 具体命令以官网为准

# 5. Maestro（macOS/Linux 示例；Windows 可用 WSL 或按官网）
curl -fsSL "https://get.maestro.mobile.dev" | bash
maestro test flows/  # 写好 YAML 流程后运行
maestro test --analyze flows/   # AI 分析（需 Maestro Cloud 账号）
```

> 说明：各工具的具体 CLI 参数、版本以其官方 README / 文档为准；本表整理于 2026-07-13，工具更新较快，接入前建议看一眼最新文档。

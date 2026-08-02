# 研究计划：React Native UI 展示逻辑与交互逻辑审查体系

## 研究目标
为 yuesheng-android (React Native + Expo + Zustand) 项目建立一套完整的 UI 展示逻辑和交互逻辑审查方法论，并推荐配套开源工具。

## 查询类型
**Breadth-first query** — 分为四个独立的子研究领域：
1. UI 组件测试与审查方法论（国际社区）
2. React Native 开源测试/审查工具生态
3. 移动端 UI/UX 审查标准与交互逻辑验证
4. 中文社区（微信公众号）的 React Native UI 测试实践

## 子代理配置

### 子代理 1: RN UI 测试方法论 (react_native_ui_testing_methodology)
- **目标**: 研究 React Native 应用中 UI 展示逻辑审查的最佳实践、组件隔离测试、快照测试、视觉回归测试的标准方法
- **搜索方向**: React Native Testing Library, Storybook for RN, component-driven development, UI state audit
- **预期输出**: 一套可操作的 RN 组件 UI 审查流程

### 子代理 2: 开源审查工具生态 (opensource_audit_tools)
- **目标**: 找到能辅助自动化 UI 审查的开源工具 / 项目
- **搜索方向**: eslint-plugin-react-native 规则、accessibility linting、component dependency analysis、visual regression tools
- **预期输出**: 工具列表 + 适用场景 + 接入成本评估

### 子代理 3: 移动端 UI 审查标准 (mobile_ui_audit_standards)
- **目标**: 移动端 UI/UX 审查行业标准和交互逻辑规范
- **搜索方向**: mobile heuristics evaluation, UI audit checklist, interaction design patterns, accessibility standards (WCAG for mobile)
- **预期输出**: 可改编为代码审查清单的标准框架

### 子代理 4: 微信公众号文章 (wechat_articles)
- 使用 wechat-article-search skill 搜索中文社区的最新实践文章
- 关键词: "React Native UI测试" "组件化开发规范" "移动端UI审查" "前端UI自动化测试"
- 预期输出: 中文社区 2025-2026 年相关高质量文章列表

## 合成策略
将所有子代理的发现整合为：
1. 一份适配 yuesheng-android 项目现状的 UI 审查清单 (checklist)
2. 一套可落地的审查流程
3. 推荐的开源工具组合

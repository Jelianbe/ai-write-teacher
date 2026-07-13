# Phase 9 · 前端工具集成与自动化审查

> 阶段：GStack 第2阶段（产品官+架构师）
> 日期：2026-07-13
> 目标：将推荐的UX工具落地，建立自动化审查能力

---

## 一、用户故事

### US-TI-01：作为开发者，我希望在编码时自动检测无障碍问题，避免后期返工
**验收标准**：
- eslint-plugin-react-native-a11y 配置完成
- 可运行 `npm run lint:a11y` 检查无障碍问题
- 新代码提交前自动检测关键无障碍问题（accessibilityLabel缺失等）

### US-TI-02：作为开发者，我希望量化应用性能，了解卡顿/掉帧情况
**验收标准**：
- @shopify/react-native-performance 集成完成
- 关键页面（对话页、书架页、应用页）有性能埋点
- 可查看TTI、渲染耗时等核心指标

### US-TI-03：作为开发者，我希望一键生成代码质量报告，了解当前状态
**验收标准**：
- npx react-doctor 可运行并生成报告
- 报告包含状态/性能/架构/安全/无障碍五个维度
- 报告可作为后续优化的基准线

---

## 二、工具选型

| 工具 | 类型 | 性价比 | 接入难度 | 产出 |
|------|------|--------|---------|------|
| eslint-plugin-react-native-a11y | ESLint插件 | ⭐⭐⭐⭐⭐ | 低 | lint报告 |
| @shopify/react-native-performance | npm包 | ⭐⭐⭐⭐ | 中 | 性能数据 |
| react-doctor | CLI工具 | ⭐⭐⭐ | 低 | 质量报告 |

### 不选的工具及原因

| 工具 | 不选原因 |
|------|---------|
| mobile-ux-audit | 尚未验证可用性，文档不完整 |
| Maestro | 需要编写YAML流程，复杂度高，暂作为P2 |
| Android ATF | 需要Espresso测试框架，当前无测试 |
| Flipper | 开发调试工具，非自动化审查 |

---

## 三、验收标准

### 3.1 工具集成完成
- [ ] eslint-plugin-react-native-a11y 安装并配置
- [ ] @shopify/react-native-performance 安装并集成
- [ ] package.json 新增 lint:a11y 脚本

### 3.2 审查报告生成
- [ ] 无障碍lint报告（npm run lint:a11y）
- [ ] 代码质量报告（npx react-doctor）
- [ ] 工具审查报告归档到 dev-docs/artifacts/

### 3.3 交叉比对
- [ ] 工具审查结果与 design-patterns.md 交叉比对
- [ ] 差距分析文档（gap-analysis.md）生成

---

## 四、Out of Scope

- Maestro E2E测试流程编写
- Android ATF无障碍自动化测试
- CI/CD流水线集成
- 性能监控后台搭建
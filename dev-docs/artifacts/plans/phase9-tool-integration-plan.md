# Phase 9 · 工具集成技术方案

> 阶段：GStack 第2阶段（架构师）
> 日期：2026-07-13
> 目标：详细设计工具集成的技术方案

---

## 一、模块划分

### M1：无障碍 Lint 集成
- 安装 eslint-plugin-react-native-a11y
- 配置 .eslintrc
- 新增 npm run lint:a11y 脚本
- 运行并生成报告

### M2：性能监控集成（方案变更 2026-07-13）

> 原方案：安装 @shopify/react-native-performance
> 变更原因：该包已被 Shopify 官方废弃（4 年未更新，标记 "Package no longer supported"）
> 新方案：自建轻量性能埋点，零外部依赖

- 创建 src/services/performance.ts 核心埋点服务（mark/measure/log/getMetrics）
- 创建 src/components/PerfMonitor.tsx（React Profiler API 集成）
- 在关键页面（对话/书架/应用）添加性能埋点
- 开发环境 console 输出，预留远程上报接口

### M3：代码质量诊断
- 运行 npx react-doctor
- 生成质量报告

### M4：交叉比对与差距分析
- 将工具报告与 design-patterns.md 交叉比对
- 生成 gap-analysis.md

---

## 二、技术实现步骤

### M1 步骤

**步骤1：安装依赖**
```bash
npm i -D eslint-plugin-react-native-a11y
```

**步骤2：配置 .eslintrc**
- 在 extends 数组中添加 "plugin:react-native-a11y/all"
- 在 rules 中按需调整规则

**步骤3：添加脚本**
```json
{
  "scripts": {
    "lint:a11y": "eslint --ext .ts,.tsx src/ --rule \"plugin:react-native-a11y/all\""
  }
}
```

**步骤4：运行并输出报告**
```bash
npm run lint:a11y > dev-docs/artifacts/audits/a11y-lint-report.md
```

### M2 步骤

**步骤1：创建核心埋点服务** `src/services/performance.ts`
- 使用 `performance.now()` 高精度计时
- 提供 `perf.mark(name)` / `perf.measure(name, start)` / `perf.log()` / `perf.getMetrics()` API
- 开发环境自动输出到 console，生产环境静默
- 预留 `setReporter(fn)` 接口供远程上报扩展

**步骤2：创建 React Profiler 组件** `src/components/PerfMonitor.tsx`
- 使用 React.Profiler API 包裹子组件树
- onRender 回调记录 mount/update 阶段耗时
- 递归过滤实际耗时（actualDuration）

**步骤3：页面埋点**
- 对话页：消息发送耗时（sendMessage start → onComplete/onError）
- 书架页：列表加载耗时（loadManuscripts start → end）
- 应用页：页面渲染耗时（Profiler 自动采集）

**步骤4：布局集成**
- 在 `_layout.tsx` 中用 PerfMonitor 包裹 Stack 导航
- 开发环境可通过 __DEV__ 开关控制

### M3 步骤

**步骤1：运行 react-doctor**
```bash
npx react-doctor > dev-docs/artifacts/audits/react-doctor-report.md
```

### M4 步骤

**步骤1：整理工具审查结果**
- a11y-lint-report.md
- react-doctor-report.md

**步骤2：与 design-patterns.md 交叉比对**
- 设计优点是否在代码中体现
- 工具发现的问题是否与设计差距一致

**步骤3：生成 gap-analysis.md**
- 优先级排序
- 每个差距的修复建议
- 关联设计模式引用

---

## 三、预期产出

| 文件 | 内容 |
|------|------|
| dev-docs/artifacts/audits/a11y-lint-report.md | 无障碍lint报告 |
| dev-docs/artifacts/audits/react-doctor-report.md | 代码质量报告 |
| dev-docs/artifacts/gap-analysis.md | 差距分析报告 |

---

## 四、风险评估

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| eslint-plugin-react-native-a11y 规则过严 | 误报多，影响开发 | 按需关闭部分规则 |
| @shopify/react-native-performance 体积较大 | 增加包体积 | 仅在开发/测试环境启用 |
| react-doctor 不支持RN | 报告不完整 | 作为参考，手动补充RN特有项 |

---

## 五、复杂度评估

| 模块 | 复杂度 | 预估时间 |
|------|--------|---------|
| M1 无障碍Lint | 低 | 1小时 |
| M2 性能监控 | 中 | 2小时 |
| M3 代码质量诊断 | 低 | 0.5小时 |
| M4 交叉比对 | 中 | 2小时 |
| **总计** | | **5.5小时** |
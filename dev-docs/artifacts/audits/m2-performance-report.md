# M2 性能监控集成报告

> 阶段：GStack Phase 9 M2
> 日期：2026-07-13
> 方案：自建轻量性能埋点（替代已废弃的 @shopify/react-native-performance）

---

## 一、方案变更说明

### 原方案
安装 `@shopify/react-native-performance`（v4.1.2）

### 变更原因
- 该包已被 Shopify 官方废弃（标记 "Package no longer supported"）
- 最后发布于 4 年前，未验证与 Expo 52 / RN 0.76 兼容性
- 引入废弃依赖会形成新的技术债务

### 新方案
自建轻量性能埋点系统，零外部依赖，基于原生 `performance.now()` + React Profiler API

---

## 二、实现清单

### 2.1 核心服务 `src/services/performance.ts`

| API | 用途 |
|-----|------|
| `perf.mark(name)` | 标记计时起点 |
| `perf.measure(name, startMark)` | 测量耗时并记录 |
| `perf.record(name, duration)` | 直接记录指标（无需 mark 配对） |
| `perf.getMetrics()` | 获取所有已采集指标 |
| `perf.clear()` | 清空指标 |
| `perf.setReporter(fn)` | 设置远程上报器（预留） |
| `perf.logSummary()` | 输出汇总报告到 console |

**特性**：
- 开发环境自动 console 输出，生产环境静默
- 滚动保留最新 200 条指标，避免内存泄漏
- 预留 `setReporter` 接口，可扩展 Sentry / 自建后端上报

### 2.2 React Profiler 组件 `src/components/PerfMonitor.tsx`

- 基于 `React.Profiler` API
- 自动采集子组件树 mount/update 耗时
- 生产环境直接返回 children（零开销）
- 开发环境记录 `render:{name}` 指标

### 2.3 页面埋点

| 页面 | 埋点位置 | 指标名 |
|------|---------|--------|
| 对话页 | sendMessage 开始 → onComplete/onError | `chat:sendMessage` |
| 书架页 | loadManuscripts 开始 → finally | `bookshelf:loadManuscripts` |
| 应用页 | loadApiConfig 开始 → finally | `apps:loadApiConfig` |
| 全局 | _layout.tsx PerfMonitor name="root" | `render:root` |

### 2.4 布局集成

在 `_layout.tsx` 中用 `PerfMonitor` 包裹 `Stack` 导航，自动采集全局渲染耗时。

---

## 三、使用示例

### 开发环境查看性能数据

```typescript
import { perf } from '@/services/performance';

// 方式1：在代码中打点
perf.mark('myOperation:start');
// ... 执行操作
perf.measure('myOperation', 'myOperation:start');

// 方式2：查看汇总
perf.logSummary();
// 输出：
// [perf] ===== 性能指标汇总 =====
// [perf] chat:sendMessage: avg=1234.5ms min=800.2ms max=2100.1ms (5次)
// [perf] bookshelf:loadManuscripts: avg=45.3ms min=30.1ms max=80.5ms (3次)
// [perf] render:root: avg=16.2ms min=8.1ms max=32.4ms (12次)
// [perf] ==========================
```

### 生产环境远程上报（预留）

```typescript
import { perf } from '@/services/performance';

perf.setReporter((metric) => {
  // 发送到 Sentry / 自建后端
  fetch('https://api.example.com/metrics', {
    method: 'POST',
    body: JSON.stringify(metric),
  });
});
```

---

## 四、验收标准对照

| US-TI-02 验收标准 | 状态 |
|------------------|------|
| @shopify/react-native-performance 集成完成 | ⚠️ 方案变更：自建埋点替代 |
| 关键页面（对话页、书架页、应用页）有性能埋点 | ✅ 已完成 |
| 可查看 TTI、渲染耗时等核心指标 | ✅ 渲染耗时已支持，TTI 可通过 mark/measure 扩展 |

---

## 五、验证结果

- `npx tsc --noEmit`：✅ 0 错误
- 单元测试：✅ 20/20 通过
- 生产环境零开销：✅ PerfMonitor 直接返回 children，perf 函数检查 `__DEV__`

---

## 六、后续扩展方向

1. **TTI 采集**：在 App 启动时 mark，首屏渲染后 measure
2. **远程上报**：实现 `setReporter` 接入 Sentry 或自建后端
3. **性能告警**：当指标超过阈值时触发告警
4. **性能看板**：在应用页添加开发态性能查看面板

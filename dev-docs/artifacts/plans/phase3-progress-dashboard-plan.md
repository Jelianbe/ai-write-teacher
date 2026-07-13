# Plan: Phase 3 学习进度可视化与数据导出

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase3-progress-dashboard-spec.md](../specs/phase3-progress-dashboard-spec.md)

## 方案概述

Phase 3 利用已有数据层（diagnosis_summary、active_problem、diagnosis_results）构建学习进度可视化。新增 progress-service.ts 聚合各表数据，在书架页（bookshelf.tsx）添加进度卡片组件，点击进入详情页展示诊断历史和问题统计。报告生成通过拼接文本实现，支持复制到剪贴板。

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 新建 | `src/services/progress-service.ts` | 进度数据聚合服务 |
| 修改 | `src/app/(tabs)/bookshelf.tsx` | 添加学习进度卡片 |
| 新建 | `src/app/progress-detail.tsx` | 进度详情页（诊断历史 + 问题统计） |
| 修改 | `src/app/_layout.tsx` | 注册 progress-detail 路由 |
| 新建 | `src/components/ProgressCard.tsx` | 进度卡片组件 |
| 新建 | `src/components/ProgressReport.tsx` | 学习报告组件 |

## 数据层影响

- 是否需要新表/新字段：否（使用已有 diagnosis_summary、active_problem、diagnosis_results）
- 迁移脚本：否
- 影响 DAO：无新增 DAO，复用现有查询

## 状态层影响

- 涉及的 Zustand store：无（纯展示，数据从 service 实时加载）

## 实现步骤（原子化拆分）

### 步骤 1：新建 progress-service.ts（DoD-1）

**文件**：`src/services/progress-service.ts`（新建）

提供以下方法：
```typescript
export async function getProgressSummary(sessionId: string): Promise<ProgressSummary>;
export async function getDiagnosisHistory(sessionId: string): Promise<DiagnosisRecord[]>;
export async function getProblemStats(sessionId: string): Promise<ProblemStat[]>;
export async function generateReport(sessionId: string): Promise<string>;
```

**验证方式**：调用方法返回正确数据结构

### 步骤 2：创建 ProgressCard 组件（DoD-2）

**文件**：`src/components/ProgressCard.tsx`（新建）

显示：阶段、问题总数、已解决数、进度条

**验证方式**：组件正确渲染进度信息

### 步骤 3：修改书架页添加进度卡片（DoD-3）

**文件**：`src/app/(tabs)/bookshelf.tsx`（修改）

添加进度卡片，点击跳转到详情页

**验证方式**：书架页显示进度卡片

### 步骤 4：创建进度详情页（DoD-4）

**文件**：`src/app/progress-detail.tsx`（新建）

包含：诊断历史列表、问题统计、报告生成按钮

**验证方式**：详情页展示完整进度信息

### 步骤 5：注册路由（DoD-5）

**文件**：`src/app/_layout.tsx`（修改）

注册 `/progress-detail` 路由

**验证方式**：导航正常

### 步骤 6：创建 ProgressReport 组件（DoD-6）

**文件**：`src/components/ProgressReport.tsx`（新建）

生成文本报告，支持复制

**验证方式**：报告生成和复制功能正常

## 复杂度评估

- 预估改动行数：约 250 行
- 涉及文件数：6 个（4 新建 + 2 修改）
- 新增类/服务数：1 个服务 + 2 个组件 + 1 个页面
- 复杂度判定：○ 中等

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 8/10 - 复用现有 DAO，新增 service 层聚合数据，符合分层架构 | 8/10 - 方案满足所有用户故事 | CONFIRMED |
| 需求覆盖度 | 9/10 - 覆盖所有 5 条验收标准 | 9/10 - 三用户故事均有对应实现 | CONFIRMED |
| 复杂度可控 | 8/10 - 纯展示功能，无状态管理，复杂度低 | 8/10 - Out of Scope 明确，不引入额外复杂度 | CONFIRMED |
| 可维护性 | 8/10 - service 层抽象清晰，便于后续扩展图表 | 7/10 - 文字展示为后续图表预留接口 | CONFIRMED |

## 决策记录

**决策 1：进度数据通过 service 实时聚合**
- 选择：每次打开页面实时查询 DB
- 理由：数据量小（诊断记录通常 < 50 条），实时性要求高，避免缓存过期问题

**决策 2：报告格式为纯文本**
- 选择：拼接文本字符串，支持复制
- 理由：避免引入 PDF/图片生成库，保持轻量，满足分享需求

**决策 3：详情页作为独立路由**
- 选择：使用 React Navigation 注册独立页面
- 理由：与现有导航模式一致，便于后续扩展

## 回退方案

如果方案失败，回退步骤：
1. 移除 progress-service.ts 和相关组件
2. 回退 bookshelf.tsx 和 _layout.tsx
3. 删除 progress-detail.tsx
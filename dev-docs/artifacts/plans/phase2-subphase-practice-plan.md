# Plan: Phase 2 子阶段管理与练习任务系统

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase2-subphase-practice-spec.md](../specs/phase2-subphase-practice-spec.md)

## 方案概述

Phase 2 激活 `teaching_state.current_subphase` 字段，定义 P2 阶段下的三段子流程：DIAGNOSIS（诊断）→ PRACTICE（练习）→ FEEDBACK（反馈）。扩展 chat-store 添加 `currentSubphase` 状态和 `setSubphase` action，通过 teaching-state-dao 的 `updateSubphase` 持久化。对话页 header 显示子阶段状态，侧边栏展示 active_problem 列表及关联的 suggested_actions，支持任务完成标记和练习反馈流程。

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/types/db.ts` | 新增 TeachingSubphase 类型 |
| 修改 | `src/store/chat-store.ts` | 新增 currentSubphase 状态和 setSubphase action |
| 修改 | `src/services/chat-service.ts` | 新增 setSubphase 和 loadSubphase 方法 |
| 修改 | `src/db/dao/teaching-state-dao.ts` | 新增 getSubphase 方法（已有 updateSubphase） |
| 修改 | `src/app/(tabs)/index.tsx` | 对话页添加子阶段指示和任务列表侧边栏 |
| 修改 | `src/assets/skills/teaching-strategy.ts` | 新增 3.10 节子阶段行为指引 |
| 新建 | `src/components/SubphaseIndicator.tsx` | 子阶段状态指示组件 |
| 新建 | `src/components/TaskPanel.tsx` | 练习任务列表组件 |

## 数据层影响

- 是否需要新表/新字段：否（`current_subphase` 字段已存在于 `teaching_state` 表）
- 迁移脚本：否（字段已有，只需写入数据）
- 影响 DAO：`teaching-state-dao.ts` 新增 `getSubphase` 方法

## 状态层影响

- 涉及的 Zustand store：`chat-store.ts`
- 新增 state：`currentSubphase: TeachingSubphase | null`
- 新增 actions：`setSubphase: (subphase: TeachingSubphase | null) => Promise<void>`

## 实现步骤（原子化拆分）

### 步骤 1：定义 TeachingSubphase 类型（DoD-1）

**文件**：`src/types/db.ts`（修改）

```typescript
export type TeachingSubphase = 'DIAGNOSIS' | 'PRACTICE' | 'FEEDBACK';
```

**验证方式**：TypeScript 编译通过（`npx tsc --noEmit`）

### 步骤 2：扩展 chat-service 添加 subphase 方法（DoD-2）

**文件**：`src/services/chat-service.ts`（修改）

新增方法：
```typescript
export async function setSubphase(sessionId: string, subphase: TeachingSubphase | null): Promise<void>;
export async function loadSubphase(sessionId: string): Promise<TeachingSubphase | null>;
```

**验证方式**：调用 `loadSubphase` 返回 null（初始状态）

### 步骤 3：扩展 chat-store 添加 subphase 状态（DoD-3）

**文件**：`src/store/chat-store.ts`（修改）

新增：
- state：`currentSubphase: TeachingSubphase | null`
- action：`setSubphase: (subphase: TeachingSubphase | null) => Promise<void>`

修改：
- `initSession` 加载 subphase
- `sendMessage.onComplete` 刷新 subphase

**验证方式**：store 初始化后 `currentSubphase` 为 null

### 步骤 4：创建 SubphaseIndicator 组件（DoD-4）

**文件**：`src/components/SubphaseIndicator.tsx`（新建）

显示当前子阶段，颜色区分：
- DIAGNOSIS：蓝色（诊断中）
- PRACTICE：橙色（练习中）
- FEEDBACK：绿色（反馈中）

**验证方式**：组件能正确渲染三种子阶段状态

### 步骤 5：创建 TaskPanel 组件（DoD-5）

**文件**：`src/components/TaskPanel.tsx`（新建）

显示 active_problem 列表，每个问题关联 suggested_actions，支持标记完成。

**验证方式**：组件能显示问题列表和任务内容

### 步骤 6：修改对话页集成子阶段和任务列表（DoD-6）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. header 添加 SubphaseIndicator（仅 P2 阶段显示）
2. 添加 TaskPanel 侧边栏（仅 P2 阶段显示）
3. 练习完成后触发 AI 评估

**验证方式**：P2 阶段对话页显示子阶段状态和任务列表

### 步骤 7：更新 teaching-strategy.ts 添加子阶段指引（DoD-7）

**文件**：`src/assets/skills/teaching-strategy.ts`（修改）

在 3.9 节之后追加 3.10 节，描述 P2 各子阶段的行为指引。

**验证方式**：策略文件内容完整

## 复杂度评估

- 预估改动行数：约 350 行
- 涉及文件数：8 个（2 新建 + 6 修改）
- 新增类/服务数：2 个组件
- 复杂度判定：○ 中等

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 8/10 - 复用现有 DAO 和 store 模式，新增类型和组件符合架构规范 | 8/10 - 方案满足子阶段切换和任务管理需求 | CONFIRMED |
| 需求覆盖度 | 9/10 - 覆盖所有 5 条验收标准 | 9/10 - 三用户故事均有对应实现 | CONFIRMED |
| 复杂度可控 | 7/10 - 涉及文件较多但单文件改动不大，风险可控 | 8/10 - Out of Scope 明确，不引入额外复杂度 | CONFIRMED |
| 可维护性 | 8/10 - 类型定义清晰，组件职责单一，便于后续扩展 | 7/10 - 手动切换子阶段便于后续实现自动规则 | CONFIRMED |

## 决策记录

**决策 1：子阶段类型定义为联合类型而非枚举**
- 选择：`type TeachingSubphase = 'DIAGNOSIS' | 'PRACTICE' | 'FEEDBACK'`
- 理由：与现有 `TeachingPhase` 保持一致，避免 enum 序列化问题，便于 DB 存储

**决策 2：子阶段切换采用乐观更新**
- 选择：先更新 UI state，再持久化到 DB，失败时 revert
- 理由：与 `setAttitude` 保持一致的模式，保证 UI 响应性

**决策 3：TaskPanel 仅在 P2 阶段显示**
- 选择：非 P2 阶段不渲染任务面板
- 理由：P0/P1 阶段没有 active_problem，任务面板无意义

## 回退方案

如果方案失败，回退步骤：
1. 移除 `SubphaseIndicator` 和 `TaskPanel` 组件
2. 回滚 `chat-store.ts` 和 `chat-service.ts` 的 subphase 相关修改
3. 回滚 `teaching-strategy.ts` 的 3.10 节
4. `teaching_state.current_subphase` 保持 NULL（与之前一致）
# Plan: Phase 4 书架与作品管理

## 元信息
- 日期：2026-07-12
- Agent：架构师
- 关联 spec：[phase4-bookshelf-management-spec.md](../specs/phase4-bookshelf-management-spec.md)

## 方案概述

Phase 4 复用已有的数据层（manuscripts/chapters/session_reference 表及 DAO），补全 UI 界面。书架页展示作品列表，支持新建作品；点击作品进入章节列表页，支持新建和编辑章节；对话页添加引用选择功能，可关联作品/章节作为 AI 上下文。

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/app/(tabs)/bookshelf.tsx` | 作品列表 + 新建作品 |
| 新建 | `src/app/manuscript-detail.tsx` | 章节列表页 + 新建章节 |
| 新建 | `src/app/chapter-editor.tsx` | 章节编辑器 |
| 修改 | `src/app/_layout.tsx` | 注册新路由 |
| 修改 | `src/app/(tabs)/index.tsx` | 对话页添加引用显示和选择 |
| 新建 | `src/components/ReferencePicker.tsx` | 引用选择组件 |

## 数据层影响

- 是否需要新表/新字段：否（manuscripts、chapters、session_reference 均已存在）
- 迁移脚本：否
- 影响 DAO：无（basic-dao.ts 和 reference-dao.ts 已提供完整 CRUD）

## 状态层影响

- 涉及的 Zustand store：无新增，复用 chat-store 的 currentSessionId
- 新增 state：无（各页面组件内部管理本地状态）

## 实现步骤（原子化拆分）

### 步骤 1：书架页作品列表（DoD-1, DoD-2）

**文件**：`src/app/(tabs)/bookshelf.tsx`（修改）

功能：
- 调用 `listManuscripts()` 显示作品列表
- 新建作品弹窗（标题、简介、类型）
- 点击作品跳转到章节列表页

**验证方式**：书架页显示作品列表，可新建作品

### 步骤 2：章节列表页（DoD-3, DoD-4）

**文件**：`src/app/manuscript-detail.tsx`（新建）

功能：
- 调用 `listChapters(manuscriptId)` 显示章节列表
- 新建章节（输入标题）
- 点击章节跳转到编辑器
- "开始分析"按钮跳转到对话页并设置引用

**验证方式**：章节列表页显示章节，可新建章节

### 步骤 3：章节编辑器（DoD-4）

**文件**：`src/app/chapter-editor.tsx`（新建）

功能：
- 编辑章节标题和内容
- 自动保存（debounce）
- 字数统计

**验证方式**：可编辑章节内容，保存后列表更新

### 步骤 4：注册路由（DoD-1~4）

**文件**：`src/app/_layout.tsx`（修改）

注册：
- `/manuscript-detail`
- `/chapter-editor`

**验证方式**：导航正常

### 步骤 5：对话页引用功能（DoD-5, DoD-6）

**文件**：`src/app/(tabs)/index.tsx`（修改）

功能：
- Header 显示当前引用的作品/章节名称
- 点击可打开引用选择器
- 选择后设置为会话主引用

**验证方式**：对话页显示引用，可切换引用

### 步骤 6：引用选择组件（DoD-5）

**文件**：`src/components/ReferencePicker.tsx`（新建）

功能：
- 展示作品列表
- 展开作品显示章节
- 点击选择引用

**验证方式**：选择器可正常选择引用

## 复杂度评估

- 预估改动行数：约 450 行
- 涉及文件数：6 个（3 新建 + 3 修改）
- 新增类/服务数：0 个新服务，1 个新组件，2 个新页面
- 复杂度判定：○ 中等

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 8/10 - 复用现有 DAO，纯 UI 层实现，符合分层架构 | 8/10 - 方案满足所有用户故事 | CONFIRMED |
| 需求覆盖度 | 9/10 - 覆盖所有 6 条验收标准 | 9/10 - 四用户故事均有对应实现 | CONFIRMED |
| 复杂度可控 | 7/10 - 页面较多但逻辑简单，都是 CRUD UI | 8/10 - Out of Scope 明确，不引入额外复杂度 | CONFIRMED |
| 可维护性 | 8/10 - 组件职责清晰，页面结构扁平 | 7/10 - 纯文本编辑为后续富文本预留空间 | CONFIRMED |

## 决策记录

**决策 1：章节编辑器用纯文本 + 自动保存**
- 选择：TextInput + debounce 自动保存
- 理由：Out of Scope 明确不做富文本，纯文本足够；自动保存提升体验

**决策 2：引用选择用底部弹窗**
- 选择：Bottom Sheet 风格的选择器
- 理由：移动端常见模式，不打断对话流程

**决策 3：作品/章节都按创建时间排序**
- 选择：按 created_at DESC
- 理由：Out of Scope 明确不做排序功能，简单即可

## 回退方案

如果方案失败，回退步骤：
1. 移除 manuscript-detail.tsx、chapter-editor.tsx、ReferencePicker.tsx
2. 回退 bookshelf.tsx 和 index.tsx
3. 回退 _layout.tsx 路由注册
4. 数据层不受影响（已有 DAO 保留）
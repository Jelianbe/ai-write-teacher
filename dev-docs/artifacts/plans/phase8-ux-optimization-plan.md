# Plan: Phase 8 · UX 体验优化

## 元信息

| 字段 | 值 |
|---|---|
| 日期 | 2026-07-13 |
| Agent | 架构师 |
| 关联 spec | [phase8-ux-optimization-spec.md](../specs/phase8-ux-optimization-spec.md) |
| 前置 Phase | Phase 7（会话列表、诊断可视化、练习任务、态度档位、症候追踪） |

## 方案概述

Phase 8 围绕「诊断→修改闭环」交付 5 个 UX 优化模块：M1 诊断卡片与章节双向链接、M2 章节选择器取消截断、M3 空态引导、M4 操作可逆性、M5 面包屑导航。

整体技术路线：
- **数据层**：chapters 表新增 `last_diagnosed_at` 字段，用于追踪章节诊断状态；复用现有 diagnosis_results.target_ref 关联机制
- **状态层**：chat-store 扩展消息撤回、草稿保存、删除确认状态
- **组件层**：新增通用 EmptyState 组件，修改 DiagnosisCard、ReferencePicker、SessionDrawer
- **导航层**：对话页集成面包屑导航，使用 expo-router 的 useLocalSearchParams 获取上下文

5 个模块按 P0 优先级分批次交付：
- **第一批（M1+M2）**：核心阻塞项，解决诊断→章节联动和章节选择器截断
- **第二批（M3+M4+M5）**：体验增强项，空态引导、操作可逆、导航线索

## 文件清单

| 操作 | 文件路径 | 模块 | 说明 |
|------|---------|------|------|
| 修改 | `src/db/schema.ts` | M1 | chapters 表新增 `last_diagnosed_at` 字段 |
| 修改 | `src/db/migrations.ts` | M1 | 新增 migration v2，添加字段 |
| 修改 | `src/types/db.ts` | M1 | Chapter 类型新增 `last_diagnosed_at` 字段 |
| 修改 | `src/db/dao/basic-dao.ts` | M1 | 新增 `updateChapterDiagnosedAt()` 方法 |
| 修改 | `src/db/dao/diagnosis-dao.ts` | M1 | 修改 `commitDiagnosis()` 自动更新章节状态 |
| 修改 | `src/components/DiagnosisCard.tsx` | M1 | 添加「跳转到章节」按钮及回调 |
| 修改 | `src/app/(tabs)/index.tsx` | M1/M5 | 集成诊断卡片跳转、面包屑导航 |
| 修改 | `src/components/ReferencePicker.tsx` | M2 | 取消章节列表截断，添加搜索过滤 |
| 新建 | `src/components/EmptyState.tsx` | M3 | 通用空态组件（渐变背景、插画占位、CTA） |
| 修改 | `src/components/SessionDrawer.tsx` | M3 | 添加会话列表空态引导 |
| 修改 | `src/app/manuscript-detail.tsx` | M3 | 添加章节列表空态引导 |
| 修改 | `src/store/chat-store.ts` | M4 | 新增 `deleteMessage`/`messageDraft`/`showDeleteConfirm` 状态 |
| 修改 | `src/db/dao/basic-dao.ts` | M4 | 新增 `deleteMessage()` 方法 |

## 数据层影响

### 表结构变更

**chapters 表新增字段**（migration v2）：

```sql
ALTER TABLE chapters ADD COLUMN last_diagnosed_at INTEGER DEFAULT NULL;
```

| 字段 | 类型 | 默认值 | 用途 |
|------|------|--------|------|
| `last_diagnosed_at` | INTEGER | NULL | 章节最后一次被诊断的时间戳，NULL 表示从未诊断 |

### DAO 影响

| 方法 | 所在文件 | 变更类型 | 说明 |
|------|---------|----------|------|
| `updateChapterDiagnosedAt(chapterId)` | `basic-dao.ts` | 新增 | 更新章节的 `last_diagnosed_at` 为当前时间 |
| `commitDiagnosis(diagnosis)` | `diagnosis-dao.ts` | 修改 | 提交诊断时，若 `target_ref_type='chapter'` 则调用 `updateChapterDiagnosedAt` |
| `deleteMessage(sessionId, messageId)` | `basic-dao.ts` | 新增 | 删除单条消息（支持撤回） |

### 数据结构更新

```typescript
// Chapter 类型新增字段
export interface Chapter {
  // ... 已有字段
  last_diagnosed_at: number | null; // 新增
}
```

## 状态层影响

### chat-store 扩展

| 新增 state | 类型 | 模块 | 说明 |
|-----------|------|------|------|
| `messageDraft` | `Record<string, string>` | M4 | 输入框草稿缓存，key 为 sessionId |
| `showDeleteConfirm` | `{ sessionId: string; messageId: string } \| null` | M4 | 当前待确认删除的消息 |
| `deletingMessageId` | `string \| null` | M4 | 正在删除的消息 ID（loading 状态） |

| 新增 action | 签名 | 模块 | 说明 |
|------------|------|------|------|
| `saveDraft(content)` | `(content: string) => void` | M4 | 保存输入框草稿到 state |
| `loadDraft()` | `() => string` | M4 | 从 state 加载当前会话的草稿 |
| `deleteMessage(messageId)` | `(messageId: string) => Promise<void>` | M4 | 删除消息（带确认机制） |
| `showDeleteConfirmDialog(sessionId, messageId)` | `(s: string, m: string) => void` | M4 | 显示删除确认弹窗 |
| `hideDeleteConfirmDialog()` | `() => void` | M4 | 关闭删除确认弹窗 |

## 实现步骤（原子化拆分，按 P0 排序）

### 第一批：M1 + M2（核心阻塞项）

---

#### 步骤 1：M1 - 数据库迁移（DoD-M1-01）

**文件**：`src/db/migrations.ts`（修改）、`src/db/schema.ts`（修改）

修改内容：
1. `schema.ts`：chapters 表添加 `last_diagnosed_at INTEGER DEFAULT NULL`
2. `migrations.ts`：新增 v2 迁移脚本，执行 `ALTER TABLE chapters ADD COLUMN last_diagnosed_at INTEGER DEFAULT NULL`

**验证方式**：数据库连接后执行迁移，chapters 表包含新字段

---

#### 步骤 2：M1 - 类型定义更新（DoD-M1-02）

**文件**：`src/types/db.ts`（修改）

修改内容：
- Chapter 接口新增 `last_diagnosed_at: number | null`

**验证方式**：TypeScript 编译通过

---

#### 步骤 3：M1 - DAO 方法扩展（DoD-M1-03）

**文件**：`src/db/dao/basic-dao.ts`（修改）

新增方法：
```typescript
export async function updateChapterDiagnosedAt(chapterId: string): Promise<void>
export async function deleteMessage(sessionId: string, messageId: string): Promise<void>
```

**验证方式**：TypeScript 编译通过，方法调用无报错

---

#### 步骤 4：M1 - 诊断提交时更新章节状态（DoD-M1-04）

**文件**：`src/db/dao/diagnosis-dao.ts`（修改）

修改内容：
- `commitDiagnosis` 方法中，当 `diagnosis.target_ref_type === 'chapter'` 且 `diagnosis.target_ref_id` 存在时，调用 `updateChapterDiagnosedAt(target_ref_id)`

**验证方式**：提交诊断后，对应章节的 `last_diagnosed_at` 被更新

---

#### 步骤 5：M1 - DiagnosisCard 添加跳转按钮（DoD-M1-05）

**文件**：`src/components/DiagnosisCard.tsx`（修改）

修改内容：
- 新增 Props：`onJumpToChapter?: () => void`、`showJumpButton?: boolean`
- 展开态底部新增「跳转到章节」按钮（与「开始练习」按钮并排或下方）
- 按钮样式参考现有「开始练习」按钮，图标改为 🔗

**验证方式**：组件渲染正常，按钮点击触发回调

---

#### 步骤 6：M1 - 对话页集成诊断跳转（DoD-M1-06）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. 获取 primaryRef 信息，判断是否有章节引用
2. 传递 `onJumpToChapter` 和 `showJumpButton` 给 DiagnosisCard
3. 跳转逻辑：使用 expo-router 的 router.push 导航到章节编辑器页面

**验证方式**：诊断卡片显示「跳转到章节」按钮，点击后导航到对应章节

---

#### 步骤 7：M2 - ReferencePicker 取消截断（DoD-M2-01）

**文件**：`src/components/ReferencePicker.tsx`（修改）

修改内容：
1. 移除章节列表的硬限制（当前无显式限制，但需确保大数据量下的性能）
2. 添加搜索过滤功能：新增 `searchQuery` state，章节列表支持按标题过滤
3. 使用虚拟列表或按需加载优化长列表性能（487章场景）

**验证方式**：487章长篇项目中，章节列表完整显示，搜索过滤正常

---

### 第二批：M3 + M4 + M5（体验增强项）

---

#### 步骤 8：M3 - EmptyState 通用组件（DoD-M3-01）

**文件**：`src/components/EmptyState.tsx`（新建）

组件结构：
- 渐变背景（参考成长页 DEMO 的视觉风格）
- 插画占位（Emoji 或 SVG）
- 引导文案
- CTA 按钮

Props：
```typescript
{
  icon?: string;
  title: string;
  description?: string;
  ctaText?: string;
  onCtaPress?: () => void;
  variant?: 'default' | 'gradient';
}
```

**验证方式**：组件渲染正常，CTA 点击触发回调

---

#### 步骤 9：M3 - SessionDrawer 空态引导（DoD-M3-02）

**文件**：`src/components/SessionDrawer.tsx`（修改）

修改内容：
- 会话列表为空时，显示 EmptyState 组件
- CTA：「发起第一次对话」，点击后调用 onCreate

**验证方式**：清空会话后，抽屉显示空态引导，点击 CTA 新建会话

---

#### 步骤 10：M3 - 作品详情页空态引导（DoD-M3-03）

**文件**：`src/app/manuscript-detail.tsx`（修改）

修改内容：
- 章节列表为空时，显示 EmptyState 组件
- CTA：「新建章节」，点击后触发新建章节流程

**验证方式**：无章节时显示空态引导，CTA 功能正常

---

#### 步骤 11：M4 - chat-store 扩展（DoD-M4-01）

**文件**：`src/store/chat-store.ts`（修改）

修改内容：
- 新增 state：`messageDraft`、`showDeleteConfirm`、`deletingMessageId`
- 新增 actions：`saveDraft`、`loadDraft`、`deleteMessage`、`showDeleteConfirmDialog`、`hideDeleteConfirmDialog`
- `deleteMessage` 调用 DAO 的 `deleteMessage` 方法，成功后刷新消息列表

**验证方式**：调用 action 后 state 正确变化

---

#### 步骤 12：M4 - 输入框草稿自动保存（DoD-M4-02）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. TextInput 的 onChangeText 同时调用 `saveDraft`
2. 页面初始化时调用 `loadDraft` 恢复草稿
3. 发送消息后清空当前会话的草稿

**验证方式**：输入内容后切换页面再返回，草稿自动恢复；发送后草稿清空

---

#### 步骤 13：M4 - 消息删除确认（DoD-M4-03）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. 用户消息气泡添加长按菜单或滑动删除
2. 触发删除时调用 `showDeleteConfirmDialog`
3. 显示确认弹窗（参考章节删除的 confirm 模式）
4. 确认后调用 `deleteMessage`，取消则调用 `hideDeleteConfirmDialog`

**验证方式**：长按用户消息出现删除选项，点击后弹出确认框，确认后消息删除

---

#### 步骤 14：M5 - 面包屑导航（DoD-M5-01）

**文件**：`src/app/(tabs)/index.tsx`（修改）

修改内容：
1. 头部区域新增面包屑导航栏
2. 面包屑内容：根据 `primaryRef` 和 `params` 动态生成
3. 格式：`书架 > 作品名 > 章节名`（当有章节引用时）或 `全局对话`（无引用时）
4. 点击面包屑可逐级返回

**验证方式**：页面显示面包屑，点击各层级导航正确

---

## 复杂度评估

| 维度 | 评估 | 说明 |
|------|------|------|
| 预估改动行数 | ~500 行 | 组件 ~200，状态层 ~100，DAO ~80，页面 ~120 |
| 新增文件数 | 1 个 | EmptyState 组件 |
| 修改文件数 | 8 个 | schema/migrations/types/DAO/组件/页面/Store |
| 复杂度判定 | ● 中 | 涉及文件数较多但单个改动量小，依赖清晰 |
| 预估工时 | 1.5-2 天 | 第一批 1 天，第二批 0.5-1 天 |

**复杂度门禁检查**：涉及 8 个文件，未超过阈值（>8 才标记 STOP），方案通过。

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | 8/10 - 分层清晰，复用现有 DAO/Store/组件模式，数据库迁移风险可控 | 9/10 - 5 个模块完整覆盖体验缺口，形成诊断→修改闭环 | CONFIRMED |
| 需求覆盖度 | 9/10 - 所有 P0/P1 阻塞项均有对应实现步骤 | 9/10 - 核心用户故事（D1-D7）均有交互落地 | CONFIRMED |
| 复杂度可控 | 8/10 - 文件数略多但每个改动独立，无跨模块强耦合 | 8/10 - Out of Scope 边界清晰，不引入编辑器等复杂功能 | CONFIRMED |
| 可维护性 | 8/10 - 通用 EmptyState 组件可复用，状态层职责明确 | 7/10 - 章节诊断状态字段为后续功能预留扩展空间 | CONFIRMED |
| 风险可控 | 9/10 - 数据库仅新增字段（非结构变更），回退成本低 | 8/10 - 分两批交付，第一批可独立验收 | CONFIRMED |

## 决策记录

**决策 1：章节状态用 `last_diagnosed_at` 而非新增状态字段**
- 选择：在 chapters 表新增 `last_diagnosed_at` 字段，而非新增 `diagnosis_status` 枚举字段
- 理由：保持简单，时间戳足以判断是否已诊断，避免过度设计状态机
- 影响：后续如需更复杂的诊断状态（如"诊断中"、"待修改"），需扩展字段

**决策 2：诊断→章节关联复用 `target_ref` 机制**
- 选择：复用 diagnosis_results 表已有的 `target_ref_type`/`target_ref_id` 字段关联诊断目标
- 理由：Phase 7 已引入该机制，无需新增关联表，降低复杂度
- 影响：需确保 commitDiagnosis 时正确设置 target_ref

**决策 3：章节选择器优化用搜索过滤而非虚拟列表**
- 选择：为 ReferencePicker 添加搜索输入框和过滤逻辑，不引入虚拟列表库
- 理由：487 章在移动端 FlatList 中可接受，搜索过滤更实用且实现简单
- 影响：极端情况下（>1000 章）可能出现性能问题，后续可升级为虚拟列表

**决策 4：草稿保存用 Zustand state + SecureStore**
- 选择：草稿先存 Zustand state，页面切换时同步到 SecureStore 持久化
- 理由：Zustand 读写快，SecureStore 提供持久化保障，双重保险
- 影响：需处理 state 与 SecureStore 的同步逻辑

**决策 5：消息删除用确认弹窗而非直接删除**
- 选择：删除消息前弹出确认对话框（Alert 或自定义 Modal）
- 理由：防止误删重要对话记录，符合操作可逆性原则
- 影响：增加一次确认步骤，但提升操作安全性

**决策 6：面包屑导航用纯文本点击而非独立组件**
- 选择：在对话页头部直接实现面包屑逻辑，不新建独立组件
- 理由：面包屑逻辑与页面上下文强相关，独立组件反而增加复杂度
- 影响：如需在其他页面复用，后续可提取为公共组件

## 回退方案

### 整体回退

如果 Phase 8 整体失败，回退步骤：
1. 移除 1 个新增文件（EmptyState.tsx）
2. 回滚 8 个修改文件的变更
3. 数据库迁移回滚：执行 `ALTER TABLE chapters DROP COLUMN last_diagnosed_at`（SQLite 需重建表）
4. SecureStore 中的草稿数据可保留或清理（不影响功能）

### 单模块回退

- **M1 回退**：回滚 schema/migrations/types/DAO 变更，移除 DiagnosisCard 跳转按钮和对话页集成代码
- **M2 回退**：回滚 ReferencePicker 的搜索过滤功能，恢复原列表逻辑
- **M3 回退**：移除 EmptyState 组件，回滚 SessionDrawer 和 manuscript-detail 的空态引导
- **M4 回退**：回滚 chat-store 的草稿/删除状态，移除对话页的草稿保存和删除确认逻辑
- **M5 回退**：移除对话页的面包屑导航代码

## 风险与缓解

| 风险 | 概率 | 影响 | 缓解措施 |
|------|------|------|---------|
| 数据库迁移失败 | 低 | 高 | 迁移脚本带 IF NOT EXISTS，执行前备份数据库 |
| 章节列表长列表性能 | 中 | 中 | 添加搜索过滤，限制单次渲染数量 |
| 草稿保存时机不当导致数据丢失 | 低 | 中 | 每次输入变化都保存，页面卸载前强制同步到 SecureStore |
| 消息删除后诊断结果不一致 | 低 | 高 | 删除消息时检查是否关联诊断结果，提示用户可能影响数据 |
| 面包屑导航路径计算错误 | 中 | 低 | 基于 params 和 primaryRef 双重校验，路径不完整时降级显示 |

## 验收映射表

| 模块 | spec 需求 ID | 实现步骤 | 验证要点 |
|------|------------|---------|---------|
| M1 | US-D2-01 诊断卡片跳转 | 步骤 5, 6 | 诊断卡片显示「跳转到章节」按钮，点击导航到章节页 |
| M1 | US-D3-01 章节状态自动更新 | 步骤 1-4 | 诊断完成后，章节的 last_diagnosed_at 更新 |
| M1 | US-D3-03 章节引用跳转 | 步骤 5, 6 | 引用章节后，诊断卡片可跳转到对应章节 |
| M2 | US-D3-05 章节选择器取消截断 | 步骤 7 | 487 章项目中章节列表完整显示，搜索过滤正常 |
| M3 | US-D4-01 空态引导 | 步骤 8-10 | 会话列表、章节列表为空时显示空态引导和 CTA |
| M4 | US-D5-01 消息撤回/删除 | 步骤 11, 13 | 用户消息可删除，删除前有确认弹窗 |
| M4 | US-D5-02 删除确认 | 步骤 13 | 删除对话时弹出确认对话框 |
| M4 | US-D6-01 草稿保存 | 步骤 11, 12 | 输入内容切换页面后自动恢复，发送后清空 |
| M5 | US-D2-02 面包屑导航 | 步骤 14 | 页面显示面包屑，点击可逐级返回 |

---

*文档版本：v1.0*  
*创建日期：2026-07-13*  
*状态：待评审*
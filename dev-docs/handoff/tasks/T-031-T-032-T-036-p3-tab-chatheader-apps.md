# 任务交接：T-031+T-032+T-036 P3 第一梯队 UI 重构

## 基本信息

| 字段 | 值 |
|---|---|
| 任务 ID | T-031 + T-032 + T-036 |
| 任务 slug | p3-tab-chatheader-apps |
| 创建时间 | 2026-07-20 |
| 主对话 session | 当前主对话 |
| 优先级 | high |
| 风险等级 | standard（多文件改动，涉及 Tab 结构重组 + 组件简化） |
| 关联 roadmap | 系统锐评与整改清单.md 的 P3 部分 |

## 背景上下文

### 这个任务要解决什么问题

T-020（收窄到轻量写作爱好者）和 T-021（编辑器为主、对话为辅）决策已落地到 PRODUCT.md 和 AGENTS.md（commit 3e2e1f7），但 UI 代码还没改。本任务是 P3 第一梯队，把 T-020/T-021 决策落地到 UI：

- **T-031**：Tab 从"书架/对话/应用"改为"书架/写作/成长"，对话收起到写作页内
- **T-032**：ChatHeader 砍到只剩 返回/标题/更多 三项，phase/subphase/attitude 收到更多菜单
- **T-036**：apps.tsx 删除 4 个锁定工具，换成"敬请期待"单一入口

### 决策已定（主对话与用户确认）

1. 「写作」Tab = **章节编辑器入口**（展示最近编辑的章节列表 + "开始新写作"按钮，顶部有对话入口）
2. 「成长」Tab = **成长数据 + 设置 + "敬请期待"单一入口**（删 4 个锁定工具）
3. ChatHeader = **全收起到更多菜单**（只留 返回/标题/更多 三项）

### 不做会有什么后果

- UI 与 PRODUCT.md/AGENTS.md 声称的产品形态脱节
- 用户看到的还是"对话为主"的旧形态，与"编辑器为主"决策矛盾

## 方案详情

### 真源确认（执行对话必须先做）

**当前 Tab 结构**（`src/app/(tabs)/_layout.tsx`）：
- bookshelf.tsx → 书架 Tab
- index.tsx → 对话 Tab（直接进当前会话）
- apps.tsx → 应用 Tab（成长卡 + 7 个工具箱）

**目标 Tab 结构**：
- bookshelf.tsx → 书架 Tab（不变）
- index.tsx → 写作 Tab（改造为章节编辑器入口，对话收起到顶部按钮）
- apps.tsx → 成长 Tab（改造为成长数据 + 设置 + 敬请期待）

### 要做什么（按文件分步骤）

#### 步骤 1：改 Tab 结构（T-031）

文件：`src/app/(tabs)/_layout.tsx`

改动：
1. 把 `index` Tab 的 title 从"对话"改为"写作"，图标从 MessageCircle 改为编辑相关图标（如 MaterialIcons 的 `edit` 或 `create`）
2. 把 `apps` Tab 的 title 从"应用"改为"成长"，图标从 Grid3x3 改为成长相关图标（如 MaterialIcons的 `trending-up` 或 `show-chart`）
3. `bookshelf` Tab 保持不变

#### 步骤 2：改造 index.tsx 为写作 Tab（T-031）

文件：`src/app/(tabs)/index.tsx`

当前：对话页（直接进当前会话，含 ChatHeader + ChatInput + MessageList）
目标：写作工作区入口页，包含：
1. 顶部：标题"写作" + 右上角对话入口按钮（图标按钮，跳转到对话页）
2. 主体：最近编辑的章节列表（从 DB 查询 chapters，按 updated_at DESC 排序，显示标题/作品名/更新时间/字数）
3. 底部：「开始新写作」按钮（跳转到 create-project.tsx 或直接进 chapter-editor）

**关键约束**：
- 对话功能不能丢——必须保留跳转入口（顶部按钮）
- **对话入口必须足够明显**（审计提醒：对话是产品核心差异化，不是该被边缘化的功能）。顶部对话按钮要用品牌色或图标+文字组合，不能用小图标藏在角落
- 原对话页的 ChatHeader/ChatInput/MessageList 等组件**不删**，移到新的对话页路由（如 `src/app/chat.tsx` 或保留在某个路由）
- 原对话页的对话逻辑可以移到新路由文件，或保留在 index.tsx 但用条件渲染

**推荐方案**：
- 新建 `src/app/chat.tsx` 作为对话页（从原 index.tsx 复制对话逻辑）
- index.tsx 改为写作工作区入口
- 顶部对话按钮跳转 `/chat`

#### 步骤 3：简化 ChatHeader（T-032）

文件：`src/components/chat/ChatHeader.tsx`

当前 7 个元素：会话按钮 / 入口标签 / phase 标签 / subphase 指示器 / subphase 切换按钮 / 画像按钮 / 态度指示器

目标 3 个元素：
1. **返回**（左侧，返回上一页）
2. **标题**（中间，显示"会话"或会话标题）
3. **更多**（右侧，点击弹出菜单）

「更多」菜单包含（用下拉菜单或 ActionSheet）：
- phase 标签显示（只读，不可切换）
- subphase 显示和切换
- attitude 选择
- 画像入口
- 会话列表入口

**关键约束**：
- 原有功能不能丢（phase/subphase/attitude/画像/会话列表都必须还能访问）
- ChatHeader 的 props 不变，只是渲染方式改变
- 调用方（chat 页面）的代码尽量不动

#### 步骤 4：改造 apps.tsx 为成长 Tab（T-036 + T-031）

文件：`src/app/(tabs)/apps.tsx`

当前 7 个工具：写作诊断（可用）/ 智能续写（锁定）/ 大纲规划（锁定）/ 设置（可用）/ 训练营（锁定）/ 能力图谱（可用）/ 复盘（锁定）

目标：
1. 保留 GrowthOverviewCard（成长概览卡）
2. 删除 7 个工具箱网格
3. 替换为 3 个入口：
   - **设置**（跳转 /settings）
   - **写作诊断**（打开 DiagnosisPickerModal）
   - **敬请期待**（单一入口，点击显示"更多功能开发中"提示）
4. 删除 `AVAILABLE_TOOLS` 数组和 `handleToolPress` 的锁定分支
5. 删除 `TOOL_ICON_BG` 常量（不再需要）
6. 保留 `GrowthOverviewCard` 和开发者工具面板（`__DEV__` 块）

#### 步骤 5：更新测试（T-031/T-032/T-036）

文件：
- `src/app/__tests__/apps.test.tsx` — 更新测试以匹配新的成长 Tab 结构
- `src/app/__tests__/chat-page.test.tsx` — 如果对话页移到 chat.tsx，更新测试路径
- 可能需要新建 `src/app/__tests__/writing-tab.test.tsx` — 测试写作 Tab

**关键约束**：
- 所有现有测试必须通过或合理更新
- 不允许删除测试来"让测试通过"
- 如果测试断言的内容已不存在（如锁定工具），更新断言到新内容

#### 步骤 6：整改清单标注

文件：`系统锐评与整改清单.md`

把 T-031/T-032/T-036 的 `- [ ]` 改为 `- [x]`，补 commit hash。

### 为什么这样做

1. **T-021 决策已定**——编辑器为主、对话为辅，Tab 必须改
2. **写作 Tab = 章节编辑器入口**——符合"编辑器为主"决策，用户进 App 第一眼是写作
3. **对话收起到顶部按钮**——对话是辅助，但入口必须保留
4. **ChatHeader 全收起**——减少认知负担，但功能不丢
5. **apps.tsx 删锁定工具**——T-020 收窄到轻量写作爱好者，不需要网文/训练营/复盘等重度功能
6. **保留"敬请期待"入口**——给未来功能留扩展点

### 替代方案

**替代方案 A：保留对话 Tab，只改名字**
- 不选，理由：T-021 明确决策"对话收起到写作页内"，保留 Tab 违反决策

**替代方案 B：ChatHeader 保留 phase 标签**
- 不选，理由：用户决策选 A（全收起），phase 信息在"更多"菜单里仍可查看

**替代方案 C：apps.tsx 保留 3 个可用工具**
- 不选，理由：用户决策选 A（只留成长数据 + 设置 + 敬请期待），工具箱精简更符合收窄策略

## 文件清单

| 文件路径 | 改动类型 | 说明 | 预估行数变化 |
|---|---|---|---|
| src/app/(tabs)/_layout.tsx | 修改 | Tab 名称和图标 | +0 / -0 |
| src/app/(tabs)/index.tsx | 重写 | 对话页 → 写作工作区入口 | -100 / +80 |
| src/app/chat.tsx | 新增 | 对话页（从原 index.tsx 复制对话逻辑） | +100 |
| src/app/(tabs)/apps.tsx | 修改 | 删 7 工具箱，改为 3 入口 | -50 / +20 |
| src/components/chat/ChatHeader.tsx | 重写 | 7 元素 → 3 元素 + 更多菜单 | -80 / +60 |
| src/app/__tests__/apps.test.tsx | 修改 | 更新测试 | -20 / +20 |
| src/app/__tests__/chat-page.test.tsx | 修改 | 更新测试路径 | +5 / -5 |
| src/app/__tests__/writing-tab.test.tsx | 新增 | 写作 Tab 测试 | +50 |
| 系统锐评与整改清单.md | 修改 | T-031/T-032/T-036 标注 ✅ | +3 / -3 |

总计约 9 文件改动，预估 -120 / +340 行。

## 验收标准（可量化）

### 四闸（强制）

- [ ] 闸1 tsc：0 错误
- [ ] 闸2 ESLint：0 errors
- [ ] 闸3 Jest：所有测试通过（含更新后的测试）
- [ ] 闸4 文档同步：通过

### 功能验收

- [ ] Tab 结构：3 个 Tab 标题分别为"书架"/"写作"/"成长"
- [ ] 写作 Tab：显示章节列表 + "开始新写作"按钮 + 顶部对话入口
- [ ] 对话页：从写作 Tab 顶部按钮可跳转到对话页，对话功能正常
- [ ] ChatHeader：只有 返回/标题/更多 三项，点击"更多"弹出菜单含 phase/subphase/attitude/画像/会话列表
- [ ] 成长 Tab：显示成长卡 + 设置 + 写作诊断 + 敬请期待（无锁定工具）
- [ ] 原有功能全部保留：对话/诊断/画像/会话列表/设置/成长数据都能访问

### 范围约束验收

- [ ] 改动文件清单与"文件清单"章节一致
- [ ] 未触碰"约束条件"中列出的任何文件

## 约束条件（不能动什么）

### 禁止修改的文件

- `src/db/` — 数据库层不动
- `src/services/` — 业务服务层不动
- `src/store/` — 状态管理不动（chat-store 不动）
- `src/config/theme.ts` — 主题不动（颜色/spacing 不动）
- `src/components/chat/ChatInput.tsx` — 对话输入框不动
- `src/components/chat/MessageList.tsx` — 消息列表不动
- `src/components/chat/AttitudeIndicator.tsx` — 态度选择器不动（移到更多菜单里用）
- `src/components/chat/SubphaseIndicator.tsx` — 子阶段指示器不动（移到更多菜单里用）
- `src/components/profile/GrowthOverviewCard.tsx` — 成长卡不动
- `AGENTS.md` / `PRODUCT.md` — 已在 T-020/T-021 改过，本任务不动
- `PRD-V2.1-数据模型规格.md` — 不动

### 禁止删除的内容

- ChatHeader 的所有 props 必须保留（功能不丢，只是渲染方式变）
- 对话功能必须保留（移到新路由，不能删）
- GrowthOverviewCard 必须保留
- 开发者工具面板（`__DEV__` 块）必须保留

### 禁止使用的模式

- ❌ 禁止删除测试来让测试通过
- ❌ 禁止用 `// @ts-ignore` 绕过类型错误
- ❌ 禁止用 `eslint-disable` 绕过 lint 错误
- ❌ 禁止改 theme.ts 的颜色/spacing 值
- ❌ 禁止改 chat-store 的 API
- ❌ 禁止用 `git add -A`，必须精确添加文件

## 风险提示

| 风险 | 可能性 | 影响 | 缓解措施 |
|---|---|---|---|
| 对话页迁移后功能异常 | 中 | 用户无法对话 | 主对话二次验收时手动验证对话流程 |
| ChatHeader 更多菜单实现复杂 | 中 | subphase/attitude 选择交互不顺畅 | 先用简单 Modal 或 ActionSheet，不追求复杂动画 |
| 测试更新不完整 | 中 | 四闸失败 | 执行对话必须跑完全量 Jest，不能只跑相关测试 |
| Tab 重构后导航断裂 | 低 | 路由跳转 404 | tsc 会检查路由类型，expo-router 有静态分析 |

## 相关文档链接

- **整改清单**：[系统锐评与整改清单.md](file:///d:/teacher/yuesheng-android/系统锐评与整改清单.md) §P3 T-031/T-032/T-036
- **项目宪法**：[AGENTS.md](file:///d:/teacher/yuesheng-android/AGENTS.md)
- **机制说明**：[handoff/README.md](file:///d:/teacher/yuesheng-android/dev-docs/handoff/README.md)
- **T-020/T-021 决策**：commit 3e2e1f7（PRODUCT.md + AGENTS.md 已否定方向补充）
- **当前 Tab 结构**：[src/app/(tabs)/_layout.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/_layout.tsx)
- **当前对话页**：[src/app/(tabs)/index.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/index.tsx)
- **当前应用页**：[src/app/(tabs)/apps.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/apps.tsx)
- **当前 ChatHeader**：[src/components/chat/ChatHeader.tsx](file:///d:/teacher/yuesheng-android/src/components/chat/ChatHeader.tsx)
- **章节编辑器**：[src/app/chapter-editor.tsx](file:///d:/teacher/yuesheng-android/src/app/chapter-editor.tsx)
- **成长详情页**：[src/app/growth.tsx](file:///d:/teacher/yuesheng-android/src/app/growth.tsx)
- **之前 commit**：`bc45afb`（T-062 标注完成）

## 上下文摘要（给执行对话的精简背景）

月笙写作教练是 Expo SDK 57 / RN 0.86 / TS 写作教学 App。T-020（收窄到轻量写作爱好者）和 T-021（编辑器为主、对话为辅）决策已落地文档，但 UI 代码还没改。本任务是 P3 第一梯队，把决策落地到 UI。

3 个任务合并执行：
1. **T-031**：Tab 从"书架/对话/应用"改为"书架/写作/成长"，对话收起到写作页顶部按钮
2. **T-032**：ChatHeader 砍到 返回/标题/更多 三项，phase/subphase/attitude 收到更多菜单
3. **T-036**：apps.tsx 删 4 个锁定工具，改为成长数据 + 设置 + 写作诊断 + 敬请期待

决策已定：
- 写作 Tab = 章节编辑器入口（章节列表 + 开始新写作 + 顶部对话入口）
- 成长 Tab = 成长数据 + 设置 + 敬请期待
- ChatHeader = 全收起到更多菜单

关键约束：
1. 对话功能不能丢（移到新路由 `/chat`）
2. ChatHeader 的 props 不变，只改渲染方式
3. 不动 db/services/store/theme.ts
4. 不删测试，合理更新断言

## 主对话签名

- 主对话 AI 确认此方案可执行：是
- 方案创建人：主对话
- 方案版本：v1.0
- 最后更新：2026-07-20

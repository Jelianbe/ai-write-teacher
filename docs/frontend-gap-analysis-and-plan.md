# 月笙写作教练 - 前端差距分析与改造方案

## 一、现状总结

### HTML 设计原型（15个完整页面）
| # | 页面 | 功能描述 |
|---|------|----------|
| 1 | bookshelf.html | 书架（有数据态）：书卡列表、三Tab导航、搜索+新建 |
| 2 | empty-bookshelf.html | 书架（空态）：引导新建或导入 |
| 3 | create-project.html | 新建作品：完整表单（名称/体裁/简介/章节命名/语言/导入） |
| 4 | project-detail.html | 项目详情：卷章列表、sub-tab（章节/对话/素材）、状态筛选 |
| 5 | project-settings.html | 项目设置：封面/名称/体裁/简介/标签增删/统计/删除 |
| 6 | chapter-editor.html | 章节编辑器：段落诊断标记、浮动诊断面板、工具栏 |
| 7 | chat-list.html | 对话列表：会话卡片列表、三Tab导航 |
| 8 | chat-detail.html | 对话详情：消息气泡、诊断卡片(L3/L2/L1)、快捷Chip、输入栏 |
| 9 | diagnosis-loading.html | 诊断加载态：骨架屏动画、流式加载模拟 |
| 10 | growth-detail.html | 成长详情：统计卡片、诊断历史列表、严重度筛选 |
| 11 | import-confirm.html | 导入确认：章节多选、编码选择、分割方式配置 |
| 12 | import-success-sheet.html | 导入成功：底部弹出引导立即诊断 |
| 13 | materials.html | 素材列表：素材卡片、分类筛选（全部/图片/文档/链接） |
| 14 | more-menu-sheet.html | 更多菜单：底部弹出（导出/分享/设置/删除） |
| 15 | apps.html | 应用工作台：成长概览、工具网格(3可用+3锁定)、Tab导航 |

### RN 现有项目（6个页面）
| # | 路由 | 页面 | 完成度 |
|---|------|------|--------|
| 1 | (tabs)/bookshelf.tsx | 书架 | 75% - 基础CRUD完成，缺导入引导、体裁选择、空态优化 |
| 2 | (tabs)/index.tsx | 对话主页面 | 90% - 功能完善，缺移动端优化 |
| 3 | (tabs)/apps.tsx | 应用工作台 | 50% - 有工具箱和开发者面板，缺成长概览、成长详情页 |
| 4 | manuscript-detail.tsx | 作品详情 | 70% - 章节列表完成，缺sub-tab（素材/对话）、卷分组、筛选 |
| 5 | chapter-editor.tsx | 章节编辑器 | 65% - 编辑+诊断提交完成，缺诊断标记可视化、浮动诊断面板 |
| 6 | progress-detail.tsx | 学习进度 | 60% - 统计+历史完成，缺筛选、状态徽标、汇总栏 |

---

## 二、差距分析（按严重程度排序）

### P0 - 完全缺失（影响核心流程）

#### 1. 对话列表页面 (chat-list.html → 新页面)
**现状**：对话页(index.tsx)是单会话详情视图，没有历史会话列表。
**缺失**：
- 会话卡片列表（标题/作品名/时间/未读状态）
- 点击进入历史会话
- 搜索会话功能
- 缺少该页面跳转入口（从书架/项目详情页的"对话"sub-tab）
**方案**：创建 `src/app/chat-list.tsx` + `src/components/chat/ChatSessionCard.tsx`

#### 2. 项目设置页面 (project-settings.html → 新页面)
**现状**：完全不存在。用户无法修改作品元数据。
**缺失**：
- 作品名称/体裁/简介编辑
- 标签系统（增删）
- 统计信息展示
- 删除项目（带确认）
- 封面更换
**方案**：创建 `src/app/project-settings.tsx`

#### 3. 导入确认页面 (import-confirm.html → 新页面)
**现状**：`FileUploadModal` 组件存在但非常基础。
**缺失**：
- 章节预览列表（标题+字数+状态标签）
- 全选/多选checkbox
- 编码格式选择（自动检测/UTF-8/GBK）
- 章节分割方式（按标题/按空行/自定义正则）
- 已存在章节的disabled状态
**方案**：创建 `src/app/import-confirm.tsx` + `src/components/reference/ImportChapterList.tsx`

#### 4. 导入成功引导 (import-success-sheet.html → 新组件)
**现状**：完全缺失。
**缺失**：导入完成后的底部弹出卡片，引导立即诊断。
**方案**：创建 `src/components/reference/ImportSuccessSheet.tsx`

### P1 - 页面存在但功能不匹配

#### 5. 书架页增强 (bookshelf.tsx)
**缺失与HTML的差距**：
- 创建作品只用了Modal，HTML有独立全功能create-project页
- HTML有"搜索"按钮和"新建"品牌色按钮分开；RN一致
- 书卡展示：HTML有章节数和字数统计，RN显示0章/0字
- 缺少体裁颜色图标（紫色/蓝色/绿色轮换）
- 空状态：HTML有"或导入已有文件"引导，RN只有新建引导
**方案**：增强bookshelf.tsx
  - 书卡添加真实章节/字数统计
  - 添加体裁图标颜色映射
  - 空状态增加导入引导文案+按钮
  - 新建从Modal改为跳转独立create-project页面

#### 6. 作品详情页增强 (manuscript-detail.tsx)
**缺失与HTML的差距**：
- HTML有sub-tab切换（章节/对话/素材），RN只有章节列表
- HTML有卷分组展示，RN平铺无分组
- HTML有状态筛选（全部/已完成/待诊断），RN无
- HTML有更多菜单按钮(···)，RN无
- 缺少"导入章节"按钮
- 每章缺少"待诊断"标记和"已完成"对勾
**方案**：增强manuscript-detail.tsx
  - 添加sub-tab栏（章节/对话/素材）✅
  - 添加卷分组数据结构支持
  - 添加章节状态筛选
  - 添加更多菜单入口
  - 添加导入章节入口

#### 7. 章节编辑器增强 (chapter-editor.tsx)
**缺失与HTML的差距**：
- HTML有诊断标记的段落边框(红色=错误/橙色=警告)，RN无
- HTML有浮动诊断面板显示问题详情，RN无
- HTML有字数统计+保存状态栏，RN有但交互不同
- HTML底部有工具栏(保存/诊断/撤销/字数)，RN只有提交诊断按钮
**方案**：增强chapter-editor.tsx
  - 添加诊断标记可视化（段落级高亮）
  - 添加浮动诊断面板组件
  - 底部工具栏完善

#### 8. 应用工作台增强 (apps.tsx)
**缺失与HTML的差距**：
- HTML有用户成长概览卡片(头像/阶段/三个统计)，RN无
- HTML有"成长详情"入口链接，RN无
- HTML有3×2工具网格(3可用+3锁定)，RN是列表+开发者面板
- HTML工具卡片有P1标签，RN有"开发中"badge但样式不同
- 缺少训练营/能力图谱/复盘三个锁定工具
**方案**：增强apps.tsx
  - 添加成长概览卡片
  - 添加成长详情入口
  - 重构工具区为网格布局
  - 添加锁定工具卡片

#### 9. 对话详情增强 (index.tsx → 部分匹配chat-detail.html)
**缺失与HTML的差距**：
- HTML有快捷诊断Chip按钮(3个快速入口)，RN无
- HTML有章节引用卡片(附在用户消息下方)，RN有reference但样式不同
- HTML有诊断卡片(L3红色/L2橙色/L1绿色左边框+查看原文+应用改写)，RN有诊断确认但UI不同
- HTML有不含底部Tab导航的独立页面，RN嵌入Tab中
**方案**：增强chat相关组件
  - MessageList添加快捷Chip组件
  - 诊断卡片添加左边框颜色+查看原文+应用改写按钮
  - 章节引用卡片UI优化

### P2 - 已有页面但UI/交互需优化

#### 10. 诊断加载态 (diagnosis-loading.html)
**缺失**：骨架屏动画组件不存在。当前只有简单的ActivityIndicator。
**方案**：创建 `src/components/chat/DiagnosisSkeleton.tsx`
  - 3条不同延迟的shimmer骨架条
  - "月笙正在分析..."动画文字

#### 11. 素材页面 (materials.html → 新页面)
**缺失**：完全不存在。但HTML原型有，且project-detail需跳转到此页。
**方案**：创建 `src/app/materials.tsx` 或作为project-detail的sub-tab
  - 素材卡片列表（图标/名称/类型/大小/关联章节/时间）
  - 分类筛选（全部/图片/文档/参考链接）

#### 12. 更多菜单 (more-menu-sheet.html → 新组件)
**缺失**：底部操作菜单不存在。
**方案**：创建 `src/components/modals/MoreMenuSheet.tsx`
  - 导出项目/分享/项目设置/删除项目
  - 半透明遮罩+底部滑入动画

#### 13. 成长详情增强 (progress-detail.tsx)
**缺失与HTML的差距**：
- HTML有筛选Chips（全部/L3严重/L2注意/L1建议），RN无
- HTML有诊断条目列表含状态badge(已应用/待处理/已忽略)，RN有但UI不同
- HTML有底部汇总栏"共23条诊断·14已处理·6待处理·3已忽略"
**方案**：增强progress-detail.tsx
  - 添加严重度筛选Chips
  - 诊断条目UI对齐HTML原型
  - 添加底部汇总栏

#### 14. 空状态书架 (empty-bookshelf.html)
**现状**：`EmptyState`组件已覆盖，但缺少导入引导。
**方案**：在EmptyState组件props增加secondaryAction支持。

---

## 三、改造方案（按优先级排序）

### 阶段一：补全缺失页面（3个新页面 + 1个新组件）✅ 已完成
| 优先级 | 任务 | 状态 |
|--------|------|------|
| P0-1 | 创建 `src/app/chat-list.tsx` | ✅ |
| P0-2 | 创建 `src/app/project-settings.tsx` | ✅ |
| P0-3 | 创建 `src/app/import-confirm.tsx` | ✅ |
| P0-4 | 创建 `src/components/reference/ImportSuccessSheet.tsx` | ✅ |

### 阶段二：增强现有页面（6个增强任务）✅ 已完成
| P1-1 | 增强 `bookshelf.tsx` | ✅ |
| P1-2 | 增强 `manuscript-detail.tsx` | ✅ |
| P1-3 | 增强 `chapter-editor.tsx` | ✅ |
| P1-4 | 增强 `apps.tsx` | ✅ |
| P1-5 | 增强聊天组件（QuickChips集成+诊断卡片+章节引用） | ✅ |
| P1-6 | 创建 `materials.tsx` 或整合到 manuscript-detail | ✅ |

### 阶段三：UI/交互对齐（4个细项）✅ 已完成
| P2-1 | 创建 `DiagnosisSkeleton.tsx` | ✅ |
| P2-2 | 创建 `MoreMenuSheet.tsx` | ✅ |
| P2-3 | 增强 `progress-detail.tsx` | ✅ |
| P2-4 | 路由注册 | ✅ |

### 阶段四：全链路导航验证 ✅ 已完成
- 所有页面间跳转路径完整
- Tab导航在所有相关页面正确工作
- 返回导航和面包屑正确
- 零 lint 错误

### 新增的组件（超出原计划）
| 组件 | 用途 |
|------|------|
| `DiagnosisFloatingPanel.tsx` | 浮动诊断面板（底部滑出展示诊断详情） |
| `MaterialCard.tsx` | 素材卡片复用组件 |
| `ImportChapterList.tsx` | 导入章节选择列表（含多选/全选/状态标记） |
| `EmptyState` secondaryAction | 支持双行动按钮（主操作+辅助操作） |

### 已知限制
- 章节编辑器段落级诊断标记：RN TextInput 不支持行内富文本着色，需要 WebView 富文本编辑器方案（后续专项）

---

## 四、需要新建/修改的文件清单

### 新建文件
1. `src/app/chat-list.tsx` - 对话列表页
2. `src/app/project-settings.tsx` - 项目设置页  
3. `src/app/import-confirm.tsx` - 导入确认页
4. `src/app/materials.tsx` - 素材页
5. `src/app/create-project.tsx` - 新建作品页（从Modal升级为独立页）
6. `src/components/chat/ChatSessionCard.tsx` - 会话卡片
7. `src/components/chat/QuickChips.tsx` - 快捷诊断Chip组
8. `src/components/chat/DiagnosisSkeleton.tsx` - 诊断加载骨架屏
9. `src/components/diagnosis/DiagnosisFloatingPanel.tsx` - 浮动诊断面板
10. `src/components/modals/MoreMenuSheet.tsx` - 更多菜单底部弹出
11. `src/components/reference/ImportChapterList.tsx` - 导入章节列表
12. `src/components/reference/ImportSuccessSheet.tsx` - 导入成功引导
13. `src/components/profile/GrowthOverviewCard.tsx` - 成长概览卡片
14. `src/components/materials/MaterialCard.tsx` - 素材卡片

### 修改文件
1. `src/app/_layout.tsx` - 注册新路由
2. `src/app/(tabs)/bookshelf.tsx` - 增强书卡+空态+创建入口
3. `src/app/(tabs)/apps.tsx` - 增加成长概览+工具网格
4. `src/app/manuscript-detail.tsx` - sub-tab+筛选+更多菜单
5. `src/app/chapter-editor.tsx` - 诊断标记+浮动面板
6. `src/app/progress-detail.tsx` - 筛选chips+汇总栏
7. `src/components/shared/EmptyState.tsx` - 支持secondaryAction
8. `src/config/theme.ts` - 补充缺失色值

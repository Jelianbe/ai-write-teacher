## 任务目标

将"月笙写作教练"App的UI按照TraeWork设计系统进行改造，使界面风格与设计稿对齐。

## 项目背景

- 项目位于 `d:\teacher\yuesheng-android`
- 技术栈: Expo SDK 57 + React Native + TypeScript
- 当前代码质量: TypeScript 0错, ESLint 0错, Jest 44套件/755测试全通过
- 设计稿位于 `d:\teacher\yuesheng-android\yuesheng-traework\pages\` (bookshelf.html, chat-list.html, chat-detail.html)
- 详细的分析记忆文件在 `.codebuddy/memories/ui-redesign-context.md`

## 改造步骤（请按顺序执行）

### 第1步: 建立Design Token主题文件

在 `src/config/` 下创建 `theme.ts`，从HTML设计稿中提取TraeWork设计系统的所有颜色/字体/间距/圆角变量，替换现有的硬编码颜色值。关键变量:
- 品牌主色: `#4B3FE3` (替换现有的 `#6366f1`)
- 背景色: `#FFFFFF` (替换 `#f9f8fb`), 次要背景: `#F5F5F5`
- 文字: `#171717` / `#404040` / `#737373`
- 边框: `rgba(115,115,115,0.12)`
- 状态色: 成功`#15A877`/警告`#E27900`/错误`#E8463A`

### 第2步: 改造消息气泡 (MessageBubble.tsx)

- 用户气泡: 圆角改为 16-16-4-16 (仅右下角尖)，背景色 #4B3FE3，文字白色
- AI气泡: 圆角改为 16-16-16-4 (仅左下角尖)，白色背景+1px灰色边框，文字 #171717
- AI消息前添加"月"字圆形头像 (40px, 品牌紫色背景, 白色文字)

### 第3步: 改造诊断卡片 (DiagnosisCard.tsx)

参考 chat-detail.html 中的诊断卡片设计:
- 卡片容器: #F5F5F5背景, 12px圆角, 1px灰色边框
- 左侧4px彩色边条 (L3=红/L2=橙/L1=绿)
- 头部: 标题(13px semibold) + 严重等级Tag
- 原文引用块: 斜体, 灰色叠加背景, 8px圆角
- 改写建议块: 左侧4px品牌紫色边条
- 底部操作按钮: "查看原文"(secondary) + "应用此改写"(brand)，右对齐

### 第4步: 改造对话详情页 (src/app/(tabs)/index.tsx)

- 添加欢迎区块: 大号AI头像 + 欢迎语 + 快捷提问chips (3个带边框按钮)
- 添加章节引用卡片: 用户消息下方显示文档图标+"《书名》第X章-共XXXX字"
- 改造输入栏 (ChatInput.tsx): +按钮(secondary) + @按钮(ghost) + 圆角输入框(F5F5F5背景,36px高,full圆角) + 圆形品牌发送按钮

### 第5步: 改造书架页面 (bookshelf.tsx)

- 卡片改为设计稿样式: 彩色图标(32px圆角方, 紫/蓝/绿) + 书名(13px semibold) + 类型描述(12px tertiary) + 分割线 + 章节数·字数(11px tertiary)
- Navbar: 左侧搜索图标 + 居中标题 + 右侧品牌色"+"按钮
- 移除进度卡片或调整为设计风格

### 第6步: 改造对话列表 (SessionDrawer.tsx 或新建页)

- 对话卡片: 40px圆形头像(品牌紫=未读, 灰色=已读) + 标题(14px semibold) + 作品名(11px tertiary) + 时间 + 品牌色Tag(未读时)
- Header: 居中"对话"标题 + 右侧搜索按钮

### 第7步: 改造底部导航栏

- 书架/对话/应用 三tab
- 选中态: 品牌紫色图标+文字
- 未选中: 灰色图标+文字
- 图标22px, 标签10px

## 改造原则

1. 每次修改后运行 `npx tsc --noEmit` 确保TypeScript 0错误
2. 每次修改后运行 `npx eslint . --no-error-on-unmatched-pattern` 确保0错误0警告
3. 尽量不改动业务逻辑，只改造UI层的样式和布局
4. 颜色值统一使用theme.ts中导出的变量，不要硬编码
5. 先用 `.codebuddy/memories/ui-redesign-context.md` 获取详细的差异对比

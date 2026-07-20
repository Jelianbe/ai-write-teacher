# 参考前端设计优点 · 从 HTML DEMO 提取

> 来源：扫描月笙写作教练项目所有 HTML 参考文件，提取值得借鉴的设计决策
> 提取日期：2026-07-13
> 用途：作为 RN 前端优化的设计参考和验收标准

---

## 一、核心设计优点（Top 5）

### 1. Design Token 系统
**来源**：yuesheng-app-preview/pages/apps.html
**描述**：`:root` 中定义 8 大类 token（Primary Color / Neutral Scale / Semantic State / Severity / Typography / Spacing / Radius / Animation），字号系统包含 `--text-xs` 到 `--text-2xl` 且配套行高，动画 token 含三种 `cubic-bezier` 缓动函数。
**可借鉴**：抽取 `theme.ts`，统一所有颜色、间距、圆角、字体、阴影、动画配置。

### 2. 诊断卡片左侧色条 + 四段式结构
**来源**：yuesheng-app-preview/pages/chat-detail.html
**描述**：左侧 4px 宽色条（L3红 #D4645C / L2金 #B8956E / L1绿 #7BA089），内容分四段：标题+徽章 → 证据原文（斜体灰底+左边框）→ 建议文字（加粗前缀）→ 改写示例（紫底+紫边+斜体）。
**可借鉴**：重构 DiagnosisCard，增加左侧色条，优化四段式视觉层次。

### 3. 不对称气泡圆角
**来源**：yuesheng-app-preview/pages/chat-detail.html
**描述**：用户气泡 `border-radius: 16px 16px 4px 16px`（右下角小圆角），AI 气泡 `border-radius: 16px 16px 16px 4px`（左下角小圆角）。
**可借鉴**：对话页气泡改用不对称圆角，暗示消息来源。

### 4. 状态圆点 + 文字双重表达
**来源**：yuesheng-app-preview/pages/project-detail.html
**描述**：已诊断=绿色圆点+内嵌白色对勾+"已诊断"，未诊断=金色圆点+"未诊断"。圆点+文字双重表达，色盲用户也能识别。
**可借鉴**：章节列表增加状态圆点组件。

### 5. 消息发送完整反馈链路
**来源**：月笙写作教练-项目详情DEMO-v2.html
**描述**：发送中（opacity:.5 + 三点呼吸动画）→ 发送失败（红色边框 + "发送失败，点击重试"）→ 发送成功（恢复正常）。消息对象有 `status: 'sending'|'sent'|'failed'` 字段。
**可借鉴**：对话页增加消息状态字段，实现完整反馈链路。

---

## 二、跨文件共性设计模式

| 模式 | 出现文件 | 核心特征 |
|------|---------|---------|
| 三段式导航 | bookshelf, chat-detail, project-detail | 左按钮/居中标题/右按钮，标题绝对定位居中 |
| 左侧色条 + 严重度徽章 | chat-detail, 成长页 | 4px 左侧色条 + 圆形徽章双重表达 |
| 状态圆点 + 文字双表达 | project-detail, 成长页 | 颜色圆点 + 文字描述，色盲友好 |
| 空态三段式 | 项目详情DEMO, 成长页 | 图标/主文案/副文案/CTA 四要素 |
| 手风琴展开 | 项目详情DEMO, project-detail | max-height 过渡 + scrollIntoView |
| 不对称气泡圆角 | chat-detail, 项目详情DEMO | 用户右下小圆角 / AI 左下小圆角 |
| 内嵌入口行 | 应用工作台, apps | 分隔线 + 文字 + 箭头，卡片底部入口 |
| 计数标签 | project-detail, apps | 浅紫背景 + 小圆角，标题旁独立标签 |

---

## 三、交互细节亮点

### 3.1 段落级诊断高亮联动
**来源**：月笙写作教练-项目详情DEMO-v2.html
**流程**：对话点击"查看原文"→ 切换项目详情 → 自动展开章节 → 滚动到段落 → 闪烁高亮（0.5s闪3次）→ 2s后移除。
**价值**：实现"对话 ↔ 原文"的精准跨页面联动。

### 3.2 底部导航栏上下文卡片
**来源**：yuesheng-app-preview/pages/project-detail.html
**设计**：项目详情页底部导航额外嵌入紫色"项目对话"卡片，点击直接进入对话。
**价值**：比 FAB 更整合，比 tab 更 contextual。

### 3.3 诊断卡片三态机 + 撤销快照
**来源**：月笙写作教练-项目详情DEMO-v2.html
**设计**：pending/applied/ignored 三态 + revisionHistory 快照支持撤销。
**价值**：完整的可逆操作设计。

### 3.4 隐性诊断进度
**来源**：月笙-成长页DEMO-v1.html
**设计**：只显示"2/5 已解决"进度条，不暴露症候细节。
**价值**：保护用户认知负荷，给予成就感。

### 3.5 按压态双层反馈
**来源**：yuesheng-app-preview/pages/bookshelf.html
**设计**：`:hover` → 浅紫背景；`:active` → 更深背景。
**价值**：两层按压反馈，避免单一态呆板。

---

## 四、视觉设计规范

### 4.1 颜色系统
| 用途 | 颜色值 | 语义 |
|------|--------|------|
| 主色 | #6366f1 | 按钮/链接/激活态 |
| 主色浅底 | #eef2ff | 卡片背景/选中态 |
| 主色禁用 | #c7d2fe | 按钮disabled |
| L3严重 | #D4645C | 红色 |
| L2中等 | #B8956E | 金色 |
| L1轻微 | #7BA089 | 绿色 |
| 页面背景 | #f9f8fb | 微紫白 |
| 卡片背景 | #ffffff | 纯白 |
| 主文字 | #1f2937 | gray-800 |
| 次文字 | #6b7280 | gray-500 |
| 弱文字 | #9ca3af | gray-400 |
| 分隔线 | #e5e7eb | gray-200 |

### 4.2 间距系统
| Token | 值 | 用途 |
|-------|-----|------|
| xs | 4px | 内边距/小间距 |
| sm | 8px | 标签间距/小间距 |
| md | 12px | 卡片内边距/按钮间距 |
| lg | 16px | 页面内边距/区块间距 |
| xl | 20px | 大区块间距 |
| 2xl | 24px | 页面级间距 |
| 3xl | 32px | 容器级间距 |

### 4.3 圆角系统
| Token | 值 | 用途 |
|-------|-----|------|
| xs | 4px | 小标签/小图标 |
| sm | 6px | 标签/Chip |
| md | 8px | 按钮 |
| lg | 10px | 卡片 |
| xl | 12px | 大卡片 |
| 2xl | 16px | 气泡/大容器 |
| 3xl | 20px | Modal |

### 4.4 动画系统
| Token | 值 | 用途 |
|-------|-----|------|
| duration-fast | 150ms | 快速过渡（hover/active） |
| duration-normal | 250ms | 标准过渡（展开/收起） |
| duration-slow | 350ms | 慢速过渡（页面切换） |
| easing-standard | cubic-bezier(0.4, 0, 0.2, 1) | Material Design 标准 |
| easing-bounce | cubic-bezier(0.34, 1.56, 0.64, 1) | 弹性效果 |

---

## 五、验收标准

### 5.1 设计一致性检查项
- [ ] 所有颜色来自 theme.ts，无硬编码 hex 值
- [ ] 严重度三色（L3红/L2金/L1绿）在所有组件中一致
- [ ] 间距使用 spacing scale（xs/sm/md/lg/xl）
- [ ] 圆角使用 radius scale
- [ ] 动画使用统一的 duration 和 easing

### 5.2 交互完整性检查项
- [ ] 消息发送有完整状态（sending/sent/failed）
- [ ] 发送失败有重试按钮
- [ ] 空态页面有引导性文案和 CTA
- [ ] 加载态有骨架或加载指示
- [ ] 错误态有统一处理和降级

### 5.3 视觉质量检查项
- [ ] 诊断卡片有左侧色条
- [ ] 气泡使用不对称圆角
- [ ] 章节状态有圆点+文字双重表达
- [ ] 按钮有按压态反馈
- [ ] 图标系统统一（emoji或统一字体库）
# 月笙写作教练 - Code Wiki

> 一款移动端 AI 写作教练应用，以对话为核心交互方式，帮助轻量写作爱好者发现写作问题、掌握改进方法、追踪成长轨迹。

---

## 目录

1. [项目概览](#1-项目概览)
2. [整体架构](#2-整体架构)
3. [目录结构](#3-目录结构)
4. [数据库层](#4-数据库层)
5. [服务层](#5-服务层)
6. [技能系统](#6-技能系统)
7. [状态管理](#7-状态管理)
8. [UI 层](#8-ui-层)
9. [配置层](#9-配置层)
10. [依赖关系](#10-依赖关系)
11. [项目运行方式](#11-项目运行方式)
12. [工程纪律与约定](#12-工程纪律与约定)

---

## 1. 项目概览

| 维度 | 说明 |
|------|------|
| **应用名** | 月笙写作教练 (YueSheng Writing Coach) |
| **定位** | 移动端 AI 写作教练，对话式交互，面向轻量写作爱好者 |
| **产品边界** | 纯前端本地 App，无后端 / 无账号 / 无云同步，API Key 本地加密存储 |
| **技术栈** | Expo SDK 57 + React Native 0.86 + React 19 + TypeScript ~6.0 |
| **数据存储** | expo-sqlite（开启 WAL + foreign_keys）+ expo-secure-store（敏感数据） |
| **状态管理** | Zustand |
| **路由** | Expo Router |
| **LLM 接入** | 用户自定义 API Key + Base URL + Model，兼容 OpenAI 兼容端点 |

### 核心功能

- **AI 对话诊断**：提交写作内容后获得写作问题的详细分析
- **症候教学系统**：基于 19 种写作症候（syndrome）的知识库，提供针对性教学
- **渐进式训练**：按症候难度分级训练（表达类 3 轮 / 结构类 5 轮 / 深层类 5 轮）
- **能力成长画像**：跨会话聚合能力维度评分、写作曲线、症候历史
- **离线写作**：离线写作与草稿自动保存
- **多模型支持**：DeepSeek、Kimi、通义千问、智谱 GLM、OpenRouter、OpenAI、Groq 等

### 教学模型

应用内置一套五阶段教学状态机与三层 AI 架构：

- **教学阶段（P 系）**：`P0_ENGAGE`（接触）→ `P1_WORLD`（建立世界）→ `P2_PRACTICE_LOOP`（练习循环）→ `P3_TRAINING`（训练）→ `P4_REVIEW`（复盘）
- **零基础路径（N 系）**：`N0_ENGAGE` → `N1_ELEMENTS` → `N2_SCENE` → `N3_DIAGNOSE` → `N4_INDEPENDENT`（与 P 系正交，N0-N2 为生成式教学）
- **态度档位**：`doubao`（豆包·温柔）→ `yuesheng`（月笙·平衡）→ `sensei`（师傅·严格）
- **三层 AI 架构**：Editor（观察）→ Reviewer（审稿）→ Teacher（教练建议）

---

## 2. 整体架构

### 分层架构图

```
┌─────────────────────────────────────────────────────┐
│                    UI 层 (app/)                       │
│   Expo Router 页面 + (tabs) 三 Tab（书架/写作/成长）    │
├─────────────────────────────────────────────────────┤
│                 组件层 (components/)                   │
│   chat / diagnosis / manuscript / profile / cards ...  │
├─────────────────────────────────────────────────────┤
│                 Hooks 层 (hooks/)                     │
│   useBootstrap / useDiagnosis / usePractice / useUndo  │
├─────────────────────────────────────────────────────┤
│              状态管理层 (store/ - Zustand)             │
│   chat-store / book-store / diagnosis-store / practice │
├─────────────────────────────────────────────────────┤
│                服务层 (services/)                      │
│   chat-service / diagnosis-service / growth-service    │
│   llm-client / skill-dispatcher / skill-lifecycle      │
│   progressive-diagnosis / syndrome-tracker ...         │
├─────────────────────────────────────────────────────┤
│            数据访问层 (db/dao/ - DAO 模式)              │
│   basic-dao / diagnosis-dao / reference-dao ...        │
├─────────────────────────────────────────────────────┤
│          数据库基础 (db/ - SQLite 单例)                 │
│   schema / migrations / index / validation             │
└─────────────────────────────────────────────────────┘
```

### 数据流向

```
用户操作 → 页件(Page) → Hook → Store(Action) → Service(业务编排) → DAO(CRUD) → SQLite
                                    ↓
                              llm-client → LLM API (XHR 流式)
                                    ↓
                              parser/validator → 诊断结果 → DAO → SQLite
```

### 单一 Owner 原则

每个核心概念只有一个 Owner 文件，共享语义必须进入 Owner，UI/组件/store 只做薄适配：

| 概念 | Owner 文件 |
|------|-----------|
| 对话消息 | [chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts) |
| 对话状态 | [chat-store.ts](file:///d:/teacher/yuesheng-android/src/store/chat-store.ts) |
| 成长数据 | [growth-service.ts](file:///d:/teacher/yuesheng-android/src/services/growth-service.ts) |
| 作品/章节 | [basic-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/basic-dao.ts) |
| 诊断状态 | [diagnosis-service.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-service.ts) |
| 症状追踪 | [syndrome-tracker.service.ts](file:///d:/teacher/yuesheng-android/src/services/syndrome-tracker.service.ts) |
| 渐进诊断流程 | [progressive-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/services/progressive-diagnosis.ts) |

---

## 3. 目录结构

```
yuesheng-android/
├── src/
│   ├── app/                    # 页面（Expo Router 文件路由）
│   │   ├── (tabs)/             # 底部 Tab：书架(bookshelf) / 写作(index) / 成长(growth)
│   │   ├── __tests__/          # 页面测试
│   │   ├── _layout.tsx         # 根布局（引导页 + ThemeProvider + ErrorBoundary）
│   │   ├── chat.tsx            # 对话主页面
│   │   ├── chat-list.tsx       # 会话列表
│   │   ├── chapter-editor.tsx  # 章节编辑器
│   │   ├── manuscript-detail.tsx
│   │   ├── growth-detail.tsx   # 能力画像详情
│   │   ├── settings.tsx        # LLM 配置设置
│   │   ├── card-list.tsx       # 角色卡片列表
│   │   └── ...
│   ├── components/             # 可复用 UI 组件
│   │   ├── chat/               # 对话相关（MessageBubble / ChatInput / SessionDrawer ...）
│   │   ├── diagnosis/          # 诊断相关（DiagnosisCard / SyndromeTag ...）
│   │   ├── manuscript/         # 作品/章节相关
│   │   ├── profile/            # 学员画像（AbilityChart / GrowthOverviewCard ...）
│   │   ├── cards/              # 角色卡片编辑
│   │   ├── reference/          # 引用选择器
│   │   ├── modals/             # 弹窗（AdoptToChapterSheet / MoreMenuSheet ...）
│   │   ├── onboarding/         # 引导流程
│   │   ├── shared/             # 通用组件（Toast / ErrorBoundary / MarkdownRender ...）
│   │   └── dev/                # 开发调试（DevToolPanel / PerfMonitor，release 移除）
│   ├── config/                 # 配置常量
│   │   ├── theme.ts            # 设计 Token（颜色/字体/暗色模式）
│   │   ├── model-presets.ts    # LLM 厂商预设库
│   │   ├── shared-constants.ts # 全局阈值常量（LLM/上下文/训练/诊断 ...）
│   │   ├── skill-ids.ts        # 技能 ID 常量
│   │   └── phase-constants.ts  # 教学阶段常量
│   ├── data/                   # 静态数据（卡片模板）
│   ├── db/                     # 数据库层
│   │   ├── index.ts            # DB 单例 + 工具函数
│   │   ├── schema.ts           # 建表语句（SCHEMA_V1）
│   │   ├── migrations.ts       # 增量迁移（v1-v13）
│   │   ├── validation.ts       # 数据校验
│   │   └── dao/                # DAO 模块（14 个）
│   ├── hooks/                  # 自定义 Hook
│   ├── services/               # 业务服务层（40+ 模块）
│   ├── store/                  # Zustand 状态管理（7 个 store）
│   ├── types/                  # TypeScript 类型（db / display / profile）
│   ├── utils/                  # 工具函数（time / phase-transition / evaluation-helpers）
│   └── assets/skills/          # 技能知识库（40+ skill 文件）
├── android/                    # Android 原生工程
├── assets/                     # 应用图标/启动图
├── scripts/                    # 构建脚本 / 四闸验证
├── package.json
├── app.json                    # Expo 配置
├── tsconfig.json
└── jest.config.js
```

---

## 4. 数据库层

### 4.1 数据库初始化 — [db/index.ts](file:///d:/teacher/yuesheng-android/src/db/index.ts)

单例模式管理 SQLite 连接，关键配置：

- **WAL 模式**：`PRAGMA journal_mode = WAL` — 支持并发读写，移动端性能优化
- **外键约束**：`PRAGMA foreign_keys = ON` — 级联删除依赖（SQLite 默认 OFF）
- **连接健康检查**：`verifyDbConnection` 检测失效连接并自动重建
- **增量迁移**：基于 `PRAGMA user_version` 驱动

核心工具函数：

| 函数 | 说明 |
|------|------|
| `getDb()` | 获取 DB 单例（含健康检查 + 重建逻辑） |
| `closeDb()` | 关闭连接（测试/登出用） |
| `parseJson(raw, fallback)` | 安全 JSON 解析（失败返回 fallback，不 throw） |
| `uuid()` | 生成 UUID v4（含 RN 兜底实现） |
| `nowSec()` | 当前 unix 秒 |
| `queryWithPerf(fn, sql)` | DB 查询性能埋点 |

### 4.2 数据表结构 — [db/schema.ts](file:///d:/teacher/yuesheng-android/src/db/schema.ts)

共 **16 张表**（SCHEMA_V1 内 11 张 + 迁移追加 5 张）：

| # | 表名 | 用途 | 关键字段 |
|---|------|------|---------|
| 1 | `manuscripts` | 作品（书） | title, genre, language, status(active/archived) |
| 2 | `chapters` | 章节 | manuscript_id(FK CASCADE), content, word_count, previous_content(撤销备份) |
| 3 | `sessions` | 对话会话 | title, preview, manuscript_id/chapter_id(主引用冗余缓存), diagnosis_summary(JSON) |
| 4 | `messages` | 对话消息 | session_id(FK CASCADE), role(user/assistant/system), message_type, content |
| 5 | `diagnosis_results` | 诊断结果 | session_id, syndromes(JSON), suggested_actions, confidence, teaching_plan |
| 6 | `teaching_state` | 教学状态机 | session_id(UNIQUE), current_phase(P0-P4), beginner_level(N0-N4), attitude_level |
| 7 | `active_problem` | 活跃问题 | session_id, syndrome_id, severity(L1/L2/L3), status, confirmation_status |
| 8 | `student_model` | 学员模型 | session_id, attitude_preference, teaching_history(JSON), onboarding_data |
| 9 | `session_reference` | 对话↔书/章 多对多桥表 | session_id, ref_type, ref_id, is_primary |
| 10 | `app_state` | 应用级 KV 存储 | key, value |
| 11 | `error_logs` | 错误日志 | level, category, message, stack, context(JSON) |
| 12 | `attached_files` (v5) | 附属文件 | book_id, file_role(outline/material/general), content |
| 13 | `teacher_suggestion` (v8) | 教师建议 | source(editor/diagnosis), teaching_decision(guide/train), task_type, difficulty |
| 14 | `editor_observation` (v9) | 编辑观察 | possible_intent, observations(JSON), strengths, teacher_triggered |
| 15 | `character_cards` (v13) | 角色卡片 | book_id, template_id, name |
| 16 | `character_card_fields` (v13) | 卡片字段 | card_id(FK CASCADE), field_key, field_value |

### 4.3 迁移机制 — [db/migrations.ts](file:///d:/teacher/yuesheng-android/src/db/migrations.ts)

- 基于 `PRAGMA user_version` 的增量迁移，版本从 1 递增（当前 v13）
- **铁律**：禁止改动已发布的历史迁移，新增表/改字段一律追加新迁移
- 每条迁移在独立事务内执行，含版本连续性校验（不允许跳号）

### 4.4 DAO 模块 — [db/dao/](file:///d:/teacher/yuesheng-android/src/db/dao)

14 个 DAO 模块，每个对应一个数据域：

| DAO 文件 | 职责 |
|---------|------|
| [basic-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/basic-dao.ts) | 作品/章节/会话/消息基础 CRUD + 引导状态 |
| [diagnosis-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/diagnosis-dao.ts) | 诊断结果读写、症候批量解决、焦点历史 |
| [reference-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/reference-dao.ts) | 对话↔书/章多对多引用关系 |
| [teaching-state-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/teaching-state-dao.ts) | 教学状态机（phase/subphase/attitude/beginner_level） |
| [student-model-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/student-model-dao.ts) | 学员模型、教学历史追加 |
| [teacher-suggestion-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/teacher-suggestion-dao.ts) | 教师建议持久化 |
| [editor-observation-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/editor-observation-dao.ts) | 编辑观察持久化 |
| [file-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/file-dao.ts) | 附属文件管理 |
| [character-card-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/character-card-dao.ts) | 角色卡片 CRUD |
| [search-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/search-dao.ts) | 证据检索（原文片段匹配） |
| [error-log-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/error-log-dao.ts) | 错误日志读写与清理 |
| [user-preference-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/user-preference-dao.ts) | 用户偏好设置 |
| [appearance-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/appearance-dao.ts) | 外观偏好（暗色模式） |
| [chapter-draft-dao.ts](file:///d:/teacher/yuesheng-android/src/db/dao/chapter-draft-dao.ts) | 章节草稿自动保存 |

---

## 5. 服务层

服务层是业务逻辑的核心，采用「编排者 + 解析器 + 验证器」三段式模式。

### 5.1 LLM 客户端 — [llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)

封装 OpenAI 兼容端点的 HTTP 通信：

| 函数 | 说明 |
|------|------|
| `getLlmConfig()` / `saveLlmConfig()` / `clearLlmConfig()` | API 配置的加密存取（expo-secure-store） |
| `checkNetwork()` | 网络连通性检测（NetInfo） |
| `testLlmConnection(config?)` | 测试连接（非流式最小请求） |
| `chatCompletion(messages)` | 非流式对话（fetch/XHR） |
| `streamChat(messages, callback, abortSignal?)` | **流式对话**（XHR onprogress 解析 SSE delta） |

> RN 的 fetch polyfill 不支持 response.body streaming，因此流式采用 `XMLHttpRequest.onprogress` 手动解析 `data:` SSE 行。

### 5.2 对话服务 — [chat-service.ts](file:///d:/teacher/yuesheng-android/src/services/chat-service.ts)

**对话消息的唯二 Owner**，编排完整的对话发送流程：

```
sendMessage() 流程:
  1. 解析用户消息中的 focus 切换意图（P\d+ 编号匹配）
  2. 加载教学状态 + 活跃问题 + 学员上下文
  3. 构建系统提示（buildSystemPromptV2 — 三级加载）
  4. 注入引用上下文（作品/章节内容 + 附属文件 + 证据片段）
  5. 调用 LLM 流式对话（streamChat）
  6. 实时解析流中的诊断标记（DIAGNOSIS_START）
  7. 完成后：
     - 解析诊断输出（parseDiagnosis）→ 验证（validateDiagnosisOutput）→ 提交（commitDiagnosisWithHistory）
     - 触发 Editor 观察 → Teacher 建议门控
     - 解析训练结果（parseTrainingResult）
     - 更新教学焦点（resolveTeachingFocus）+ 阶段映射（resolvePhaseMapper）
```

关键导出函数：

| 函数 | 说明 |
|------|------|
| `sendMessage(content, callbacks, options)` | 发送消息主流程 |
| `initSession()` | 取或建默认会话 |
| `loadAttitudeState(sessionId)` | 加载态度与阶段状态 |
| `persistAttitude(sessionId, attitude)` | 持久化态度切换（事务） |

### 5.3 诊断服务 — [diagnosis-service.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-service.ts)

**诊断状态的唯一 Owner**，管理症候的锁定/解锁生命周期：

- **锁定前提**：置信度 ≥ 0.7 + 至少 2 处证据 + 学员确认
- **解锁触发**：连续 2 次训练无效 / 质疑 ≥ 2 次 / 学员主动请求重诊
- **漂移监控**：锁定率 / 质疑率 / 重诊一致率

关键函数：`commitDiagnosis`、`commitDiagnosisWithHistory`、`shouldUnlockSyndrome`、`confirmDiagnosis`、`disputeDiagnosis`

### 5.4 渐进诊断 — [progressive-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/services/progressive-diagnosis.ts)

长文本分块诊断机制：

- 超过 4000 字触发分块，单块 3000 字，块间重叠 200 字
- `shouldTriggerDiagnosis(sessionId)` 评估诊断触发时机（距上次诊断至少 3 条消息）
- `runProgressiveDiagnosis(options)` 执行分块诊断并合并结果

### 5.5 技能调度器 — [skill-dispatcher.ts](file:///d:/teacher/yuesheng-android/src/services/skill-dispatcher.ts)

三级加载系统提示构建器（详见 [技能系统](#6-技能系统)）：

- `buildSystemPromptV2(context)` — 生产路径，三级加载约 26K tokens
- `buildSystemPrompt(phase, attitude)` — 旧版包装（内部委托 V2）

### 5.6 成长服务 — [growth-service.ts](file:///d:/teacher/yuesheng-android/src/services/growth-service.ts)

跨会话聚合成长数据：

- `getAbilityScores()` — 6 大能力维度评分（情节/人物/语言/逻辑/情感/主题）
- `getWritingCurve()` — 写作曲线数据点
- `getSyndromeHistory()` — 症候历史事件
- `getGrowthOverview()` — 成长总览

### 5.7 症候追踪 — [syndrome-tracker.service.ts](file:///d:/teacher/yuesheng-android/src/services/syndrome-tracker.service.ts)

跨轮次症候趋势追踪：`loadSyndromeTrends(sessionId)` 聚合历史诊断，计算 improving/stable/worsening 趋势。

### 5.8 三层 AI 服务

| 服务 | 文件 | 职责 |
|------|------|------|
| Editor | [editor-service.ts](file:///d:/teacher/yuesheng-android/src/services/editor-service.ts) | 观察用户写作意图与特征（callEditorStream） |
| Reviewer | [reviewer-service.ts](file:///d:/teacher/yuesheng-android/src/services/reviewer-service.ts) | 审稿（callReviewer，默认关闭 `REVIEWER_GATE.ENABLED=false`） |
| Teacher | [teacher-service.ts](file:///d:/teacher/yuesheng-android/src/services/teacher-service.ts) | 生成教学建议（callTeacherStream，已启用） |

### 5.9 其他关键服务

| 文件 | 职责 |
|------|------|
| [diagnosis-parser.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-parser.ts) | 从流式输出中解析诊断 JSON（含 `DIAGNOSIS_START` 标记） |
| [diagnosis-validator.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-validator.ts) | 诊断结果白名单校验 |
| [focus-resolver.ts](file:///d:/teacher/yuesheng-android/src/services/focus-resolver.ts) | 教学焦点解析（防频繁切换） |
| [phase-mapper-resolver.ts](file:///d:/teacher/yuesheng-android/src/services/phase-mapper-resolver.ts) | 阶段映射（4 条规则互斥校验） |
| [training-evaluator.ts](file:///d:/teacher/yuesheng-android/src/services/training-evaluator.ts) | 训练评估（达标率/卡点判定/升级） |
| [student-profile.ts](file:///d:/teacher/yuesheng-android/src/services/student-profile.ts) | 学员画像计算（熟练度/认知风格/症候聚合） |
| [attitude-advisor.service.ts](file:///d:/teacher/yuesheng-android/src/services/attitude-advisor.service.ts) | 态度档位自动建议（基于严重度/质疑数） |
| [chat-context-builder.ts](file:///d:/teacher/yuesheng-android/src/services/chat-context-builder.ts) | 上下文构建（引用/文件/症候结构化） |
| [context-injector.ts](file:///d:/teacher/yuesheng-android/src/services/context-injector.ts) | 注入管线（代码引擎结果注入 prompt） |
| [skill-lifecycle.ts](file:///d:/teacher/yuesheng-android/src/services/skill-lifecycle.ts) | 技能会话生命周期管理 |
| [chat-gates.ts](file:///d:/teacher/yuesheng-android/src/services/chat-gates.ts) | Teacher 触发条件判断 + suggestion 写入 |
| [error-logger.ts](file:///d:/teacher/yuesheng-android/src/services/error-logger.ts) | 全局错误处理 + 日志（release 静默） |
| [performance.ts](file:///d:/teacher/yuesheng-android/src/services/performance.ts) | 性能埋点（mark/measure/record） |
| [file-parser.ts](file:///d:/teacher/yuesheng-android/src/services/file-parser.ts) | 文件解析（章节拆分） |
| [mention-parser.ts](file:///d:/teacher/yuesheng-android/src/services/mention-parser.ts) | @提及解析 |

---

## 6. 技能系统

### 6.1 三级加载架构 — [assets/skills/](file:///d:/teacher/yuesheng-android/src/assets/skills)

系统提示采用三级加载策略，将旧版 ~117K tokens 压缩至 ~26K tokens（节省 78%）：

| 层级 | 说明 | Token 预算 | 加载策略 |
|------|------|-----------|---------|
| **L1 常驻** | 核心规则 + 态度档位 | ~12000 | 所有场景必加载 |
| **L2 按需** | 按教学子阶段切换 | ~14000/组 | 每次只加载一组 |
| **L3 检索** | 症候/技法详情 | ~600/条 | 代码按需检索后追加 |

### 6.2 技能注册表 — [assets/skills/index.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/index.ts)

`SKILL_REGISTRY` 注册了 40+ 技能，按分组（SkillGroup）归类：

| 分组 | 代表技能 | 说明 |
|------|---------|------|
| `core` | core-iron-triangle, core-product-identity, writing-anchors | 核心铁三角、产品身份、写作锚点 |
| `attitude` | attitude-doubao, attitude-yuesheng, attitude-sensei | 三档态度人格 |
| `diagnosis` | syndrome-diagnosis, diagnosis-confirmation | 症候诊断、诊断确认 |
| `coaching` | coaching-actions, coaching-rhythm, teaching-modes | 教练动作、节奏、模式 |
| `teaching` | teaching-strategy, phase-mapper, gap-detector | 教学策略、阶段映射 |
| `training` | training-templates, training-loop, training-evaluation | 训练模板、循环、评估 |
| `advanced` | narrative-design, plot-design, text-surgery | 叙事设计、情节设计、文本手术 |
| `reference` | technique-library, genre-guide, writing-style | 技法库、类型指南 |

每个技能文件导出 `meta`（SkillMeta：id/group/estimatedTokens/loadWhen）和 `content`（提示词文本）。

### 6.3 V2 试点技能

5 个 V2 技能（training-templates-v2 / training-loop-v2 / text-surgery-v2 / coaching-actions-v2 / training-evaluation-v2），由 `USE_TRAINING_V2_PILOT` 开关控制（默认开启），替换 V1 对应技能，Token 量从 ~11000 降至 ~4000（减少 64%）。

### 6.4 技能层配置 — [assets/skills/skill-layers.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/skill-layers.ts)

- `L1_SKILL_IDS` — L1 常驻技能 ID 列表
- `resolveL2Mode(context)` — 根据教学阶段 + 子阶段解析 L2 加载模式
- `getL2SkillIds(mode)` — 返回该模式下的 L2 技能 ID 列表
- `SYNDROME_IDS` / `TECHNIQUE_IDS` — 19 种症候 ID + 技法 ID 枚举

---

## 7. 状态管理

使用 Zustand（禁止 Redux/MobX），7 个独立 store：

| Store | 文件 | 职责 |
|-------|------|------|
| **chat-store** | [chat-store.ts](file:///d:/teacher/yuesheng-android/src/store/chat-store.ts) | 对话状态：当前会话、消息列表、流式内容、态度/阶段、会话列表、草稿 |
| **book-store** | [book-store.ts](file:///d:/teacher/yuesheng-android/src/store/book-store.ts) | 作品/书架共享状态：稿件列表、章节缓存、诊断快照、跨页联动 |
| **diagnosis-store** | [diagnosis-store.ts](file:///d:/teacher/yuesheng-android/src/store/diagnosis-store.ts) | 诊断流程状态 |
| **practice-store** | [practice-store.ts](file:///d:/teacher/yuesheng-android/src/store/practice-store.ts) | 练习任务状态 |
| **modal-store** | [modal-store.ts](file:///d:/teacher/yuesheng-android/src/store/modal-store.ts) | 弹窗状态（态度建议等） |
| **teacher-suggestion-store** | [teacher-suggestion-store.ts](file:///d:/teacher/yuesheng-android/src/store/teacher-suggestion-store.ts) | 教师建议状态 |
| **toast-store** | [toast-store.ts](file:///d:/teacher/yuesheng-android/src/store/toast-store.ts) | Toast 通知队列 |
| **appearance-store** | [appearance-store.ts](file:///d:/teacher/yuesheng-android/src/store/appearance-store.ts) | 外观偏好（暗色模式） |

### chat-store 核心结构

```typescript
interface ChatState {
  currentSessionId: string | null;
  messages: Message[];
  isStreaming: boolean;
  streamingContent: string;
  currentAttitude: AttitudeLevel;    // doubao | yuesheng | sensei
  currentPhase: TeachingPhase;       // P0-P4
  currentSubphase: TeachingSubphase | null;  // DIAGNOSIS | PRACTICE | FEEDBACK
  sessions: SessionWithPhase[];
  messageDraft: Record<string, string>;
  // ...
}
```

### book-store 跨页联动

通过 `version` 版本号 + 订阅机制实现跨页面数据联动：书架、作品详情、章节编辑器、对话页之间共享稿件/章节/诊断缓存。

---

## 8. UI 层

### 8.1 路由结构 — Expo Router 文件路由

```
_layout.tsx (根布局)
├── (tabs)/              # 底部三 Tab
│   ├── bookshelf.tsx    # 书架 Tab
│   ├── index.tsx        # 写作 Tab（默认）
│   └── growth.tsx       # 成长 Tab
├── chat.tsx             # 对话页
├── chat-list.tsx        # 会话列表
├── chapter-editor.tsx   # 章节编辑器
├── manuscript-detail.tsx
├── growth-detail.tsx    # 能力画像详情
├── settings.tsx         # LLM 设置
├── card-list.tsx        # 角色卡片
├── create-project.tsx
├── project-settings.tsx
├── materials.tsx        # 素材管理
├── import-confirm.tsx
├── progress-detail.tsx
└── +not-found.tsx
```

根布局 [app/\_layout.tsx](file:///d:/teacher/yuesheng-android/src/app/_layout.tsx) 负责：
- 引导页（OnboardingFlow）首启判断
- 全局错误处理（setupGlobalErrorHandlers）
- ThemeProvider（暗色模式）
- ErrorBoundary 包裹
- PerfMonitor 性能监控（DEV）
- ToastContainer

### 8.2 组件分组

| 目录 | 组件 |
|------|------|
| **chat/** | MessageBubble, MessageList, ChatInput, ChatHeader, SessionDrawer, TaskPanel, ThinkingIndicator, TeachingStateBadge, AttitudeIndicator, QuickChips + message-cards/（诊断卡片/教师建议卡片/阶段卡片） |
| **diagnosis/** | DiagnosisCard, SyndromeTag, SyndromeDetailModal, DiagnosisFloatingPanel, PracticeTaskCard, MiniTrendChart |
| **manuscript/** | ManuscriptHeader, ChapterSection, ConversationSection, FileSection, FileViewerModal |
| **profile/** | AbilityChart, GrowthOverviewCard, WritingCurveChart, SyndromeTrendList, StudentProfilePanel, OnboardingQuestionnaire |
| **cards/** | CardEditor, CardListItem, CardSection, TemplatePickerSheet |
| **reference/** | ReferenceBar, ReferencePicker, WorkImportModal |
| **modals/** | AdoptToChapterSheet, MaterialUploadSheet, MoreMenuSheet, AbandonPracticeModal |
| **shared/** | Toast, ErrorBoundary, MarkdownRender, PressableButton, EmptyState, Skeleton, PageHeader, Icon |
| **dev/** | DevToolPanel, DbTestPanel, PerfMonitor（release 构建移除） |

### 8.3 Hooks 层 — [hooks/](file:///d:/teacher/yuesheng-android/src/hooks)

| Hook | 说明 |
|------|------|
| `useBootstrap` | 应用启动初始化（DB / 会话 / 配置） |
| `useDiagnosis` | 诊断流程封装 |
| `usePractice` | 练习任务管理 |
| `useUndoRedo` | 章节编辑撤销/重做（最多 10 步） |
| `useFocusRefresh` | 页面 focus 时刷新数据 |
| `usePrimaryReference` | 主引用管理 |
| `useReferenceQuery` / `useReferenceMutation` | 引用查询/变更 |

---

## 9. 配置层

### 9.1 主题 — [config/theme.ts](file:///d:/teacher/yuesheng-android/src/config/theme.ts)

设计 Token 集中管理，支持浅色/暗色双主题：

- `lightColors` / `darkColors` — 颜色体系（背景层/文字/品牌色/严重度状态色）
- `colors` — lightColors 别名（向后兼容）
- `ThemeProvider` / `useThemeColors` — 暗色模式 Context + Hook
- `typography` / `iconSize` / `spacing` — 字体/图标/间距 Token

### 9.2 模型预设 — [config/model-presets.ts](file:///d:/teacher/yuesheng-android/src/config/model-presets.ts)

`MODEL_PRESETS` 数组定义 7 个 LLM 厂商预设，每个包含：baseUrl / model / minContextTokens / supportsJsonMode / apiKeyHint。系统提示约 26K tokens，低于 32K 上下文的模型会提示用户。

### 9.3 全局常量 — [config/shared-constants.ts](file:///d:/teacher/yuesheng-android/src/config/shared-constants.ts)

集中管理所有阈值常量（避免魔法数字）：

| 常量组 | 说明 |
|--------|------|
| `LLM_CONFIG` | LLM 客户端参数（温度/超时/max_tokens） |
| `CONTEXT_BUDGET` | 上下文预算（总 15000 字符，主/次引用 75%/25%） |
| `ATTITUDE_THRESHOLDS` | 态度切换阈值（升级/降级条件） |
| `PROFICIENCY_THRESHOLDS` | 学员画像熟练度判定阈值 |
| `TRAINING_THRESHOLDS` | 训练调度（冷却 24h / 卡点 3 次 / 升级连续达标） |
| `EVALUATION_THRESHOLDS` | 评估通过率阈值 |
| `DIAGNOSIS_CHUNK` | 分块诊断参数（阈值 4000 / 块 3000 / 重叠 200） |
| `DIAGNOSIS_LOCK` | 诊断锁定阈值（置信度 0.7 / 证据 2 / 失败 2 / 质疑 2） |
| `TOKEN_ESTIMATE` | Token 预算（上限 50000 / 中文比例 0.4） |
| `TEACHER_GATE` | Teacher 门控配置（已启用） |
| `REVIEWER_GATE` | Reviewer 门控配置（默认关闭） |
| `VERDICT_DANGEROUS_WORDS` | 判决词黑名单（教练姿态约束） |

---

## 10. 依赖关系

### 10.1 运行时依赖

| 依赖 | 版本 | 用途 |
|------|------|------|
| `expo` | ^57.0.0 | 应用框架（禁止私自升降级） |
| `react` / `react-native` | 19.2.3 / ^0.86.0 | UI 框架 |
| `expo-router` | ~57.0.6 | 文件路由（禁止直接用 React Navigation） |
| `expo-sqlite` | ~57.0.1 | 本地数据库 |
| `expo-secure-store` | ~57.0.1 | API Key 加密存储（禁止 AsyncStorage） |
| `expo-file-system` | ~57.0.1 | 文件系统 |
| `expo-document-picker` | ~57.0.1 | 文件选择器 |
| `expo-font` / `expo-asset` / `expo-splash-screen` | ~57.x | 字体/资源/启动屏 |
| `@react-native-community/netinfo` | 12.0.1 | 网络状态检测 |
| `react-native-safe-area-context` | ~5.7.0 | 安全区域 |
| `react-native-screens` | 4.25.2 | 屏幕管理 |
| `zustand` | ^4.5.0 | 状态管理 |
| `zod` | ^4.4.3 | Schema 校验 |
| `@expo/vector-icons` | ^15.0.3 | 图标库 |

### 10.2 开发依赖（关键）

| 依赖 | 用途 |
|------|------|
| `typescript` ~6.0.3 | 类型检查（严格模式） |
| `eslint` ^8.57 + `@typescript-eslint/*` | 代码检查 |
| `eslint-plugin-boundaries` | 模块边界约束 |
| `eslint-plugin-react-native-a11y` | 无障碍检查 |
| `prettier` ^3.2.0 | 代码格式化 |
| `jest` ^29.7 + `jest-expo` + `@testing-library/react-native` | 单元测试 |
| `maestro-cli` ^1.1.10 | E2E 测试 |
| `husky` ^9.1.7 | Git hooks |
| `babel-plugin-module-resolver` | `@/` 路径别名 |

### 10.3 模块间依赖方向（严格单向）

```
app/ → components/ → hooks/ → store/ → services/ → db/dao/ → db/
                  ↘                                    ↑
                   config/  ←←←←←←←←←←←←←←←←←←←←←←←←←←
                  ↘
                   types/  （被所有层引用，不依赖任何层）
```

> `eslint-plugin-boundaries` 强制模块边界，禁止反向依赖。

---

## 11. 项目运行方式

### 11.1 前提条件

- Node.js >= 18
- JDK 17
- Android SDK（通过 Android Studio 或独立安装）
- 一个支持的 LLM API Key

### 11.2 安装

```bash
git clone https://github.com/YueSheng/yuesheng-android.git
cd yuesheng-android
npm install

# 配置 Android SDK 路径
# 编辑 android/local.properties，设置 sdk.dir=D:\\Android\\Sdk
```

### 11.3 运行

```bash
# 启动 Metro 开发服务器
npm start

# 在模拟器或真机上运行（Debug）
npm run android
```

### 11.4 构建 Release APK

```bash
cd android
./gradlew assembleRelease
# 产物：android/app/build/outputs/apk/release/app-release.apk
```

### 11.5 配置 API Key

应用内配置（无需环境变量）：

1. 启动应用 → 设置页面
2. 选择 LLM 厂商预设（DeepSeek / 智谱 GLM 等）
3. 输入 API Key
4. Key 通过 `expo-secure-store` 加密存储在设备本地

### 11.6 开发命令

```bash
npm run typecheck        # TypeScript 类型检查
npm run lint             # ESLint 代码检查
npm test                 # Jest 单元测试
node scripts/run-gates.js # 四闸验证（tsc + eslint + jest + 文档同步）
```

### 11.7 测试

```bash
npm test                          # 全部单元测试
npm run test:ui                   # 对话页面测试
npm run test:e2e                  # E2E 测试（P1 + P2）
npm run e2e:p0                    # Maestro P0 闭环测试
npm run test:promptfoo            # Prompt 评估
```

### 11.8 npm scripts 速查

| 命令 | 说明 |
|------|------|
| `npm start` | 启动 Metro |
| `npm run android` | 运行 Android |
| `npm run typecheck` | tsc --noEmit |
| `npm run lint` | ESLint 检查 src/ |
| `npm test` | Jest 测试 |
| `npm run precommit` | 四闸验证（pre-commit hook） |
| `npm run health` | 健康检查 |
| `npm run deps:audit` | 依赖审计 |
| `npm run code-audit` | 代码审计 |

---

## 12. 工程纪律与约定

### 12.1 四闸门禁

git commit 自动触发（Husky pre-commit hook → [scripts/run-gates.js](file:///d:/teacher/yuesheng-android/scripts/run-gates.js)）：

1. **tsc** — TypeScript 0 错误
2. **ESLint** — 0 problems
3. **Jest** — 受影响测试全绿
4. **文档同步** — 0 冲突

任一闸失败阻止提交。紧急情况可 `git commit --no-verify` 绕过。

### 12.2 三修止损

同一问题连续修复三次未解决，停止局部打补丁，重新审计架构 / owner / 真源。

### 12.3 防假完成

没有新鲜验证不宣布完成。声称 done/safe/ready 必须有当前证据（命令、测试、日志、构建）。

### 12.4 安全红线

- API Key 必须存储在 expo-secure-store，禁止 AsyncStorage / SQLite 明文 / 日志
- 数据库必须 `foreign_keys=ON`，级联删除依赖它
- 网络请求必须 HTTPS
- 用户作文内容不得输出到日志

### 12.5 技术栈约束

- 禁止 Redux/MobX（用 Zustand）
- 禁止直接用 React Navigation（用 Expo Router）
- 禁止 AsyncStorage（敏感数据用 expo-secure-store）
- 禁止私自降级/升级 Expo SDK
- 动画仅用 RN 内置 `Animated` + `LayoutAnimation`（禁止引入 reanimated）

### 12.6 真源优先级

事实冲突时按序处理：当前源码/测试/脚本/schema/运行日志 → AGENTS.md → 任务序列文档 → 设计文档/PRD → docs/README → 历史会话/旧记忆。

---

> 本文档基于项目源码自动生成，反映代码当前状态。如代码变更请同步更新。

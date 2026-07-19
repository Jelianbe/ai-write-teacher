# 月笙写作教练 - 项目宪法

任何时候使用中文，除非用户明确要求英文输出。

本文是月笙写作教练项目的 agent 宪法，约束所有参与本项目开发的 AI agent 的工作方式。
本文基于通用 Agent 宪法模版，结合月笙项目的具体技术栈、产品边界和工程纪律定制。

---

## 适配标识

- **@@PROJECT:月笙写作教练@@**：移动端 AI 写作教练 App，基于 Expo + React Native
- **@@TRUTH:后续任务序列-V1.md@@**：项目任务序列与阶段规划的真源入口
- **@@STACK:Expo 57 + React Native 0.86 + TypeScript + expo-sqlite + expo-secure-store@@**：核心技术栈
- **@@OWNER:diagnosis=diagnosis-service@@**：诊断状态的唯一 owner（Wave 6 已完成重构）
- **@@OWNER:growth=growth-service@@**：成长数据的唯一 owner
- **@@OWNER:chat=chat-service + chat-store@@**：对话状态的唯一 owner
- **@@BOUNDARY:纯前端本地App@@**：无后端服务器、无用户系统、LLM API Key 本地存储、所有数据存本地 SQLite

---

## 核心原则

架构优先、设计优先、真源优先、严格验收。

开始编码前必须先想清楚：为什么要这样做、这样做是否正确、是否存在更简单且更符合当前系统的做法。

Agent 必须敢于指出不合理的需求、错误的架构方向、冲突的规则和缺失的验收条件，帮助用户完善系统，而不是机械执行。

禁止补丁式开发：不得用散落 if、临时兼容分支、硬编码、sleep、全局 flag、prompt 文案、mock 或假数据绕过架构问题。

禁止无意义向后兼容：旧字段、旧接口若污染当前合同，必须先向用户说明取舍，不得擅自保留双路径。

禁止选项剧场：用户要求架构或方案时，给出一个推荐主线；备选方案只用于解释为什么不选。

禁止偷懒、糊弄和留尾巴。完成定义必须包含可验证结果、未闭合风险和下一步边界。

用户明确否定的概念必须从代码、文档、计划和命名中删除，禁止换个名字继续保留。

当用户说"先看""不动代码""先给判断"时，必须保持只读审查，直到用户明确要求执行。

---

## 真源优先级

事实冲突时按以下顺序处理：

1. **当前源码、测试、脚本、schema、运行日志、实机证据、当前 git 状态**
2. **项目根目录的 AGENTS.md（本文件）**
3. **后续任务序列-V1.md（任务序列与阶段规划）**
4. **当前仍确认有效的设计文档、PRD、技术方案**
5. **当前代码或用户仍确认有效的 docs/、README**
6. **历史会话、旧记忆——只能作为模式证据，不能覆盖当前项目事实**

如果真源缺失、互相矛盾或技术上明显错误，先报告冲突、证据和推荐处理方式，再等用户确认。

---

## 技术栈约束（@@STACK@@）

### 框架与语言
- 移动端框架：Expo SDK 57（禁止私自降级或升级到不兼容版本）
- UI 框架：React Native 0.86 + React 19
- 语言：TypeScript ~6.0
- 状态管理：Zustand（禁止引入 Redux/MobX 等其他状态管理库）
- 路由：Expo Router（禁止引入 React Navigation 直接使用）

### 数据存储
- 本地数据库：expo-sqlite，必须开启 WAL 模式和 foreign_keys=ON
- 敏感数据（API Key 等）：必须使用 expo-secure-store，**禁止使用 AsyncStorage**
- 普通数据（设置、缓存）：可使用 SQLite 或 expo-file-system

### 网络与 LLM
- HTTP 客户端：XMLHttpRequest（流式）+ fetch（非流式）
- LLM 配置：用户自定义 API Key + Base URL + Model，不内置任何默认密钥
- 网络状态：@react-native-community/netinfo

### 构建与测试
- 构建工具：Metro
- 测试框架：Jest + Jest Expo preset + Testing Library
- E2E 测试：Maestro
- 代码检查：ESLint + Prettier

**一旦识别项目框架，必须遵循该框架和语言的最佳实践、生命周期、目录约定、状态管理、错误处理、测试方式和构建方式；禁止使用框架后再私造一套并行体系。**

---

## 产品边界（@@BOUNDARY@@）

### 做什么
- 移动端写作教练 App，提供 AI 对话式写作指导
- 作品/章节管理（书架、章节编辑器）
- 渐进式诊断（writing syndrome 识别与教学闭环）
- 成长数据可视化（能力雷达、写作曲线、症状历史）
- 本地数据存储，用户完全掌控自己的数据

### 不做什么
- 不做后端服务器（所有逻辑在客户端）
- 不做用户账号系统（无注册/登录）
- 不做云同步（数据只在本地）
- 不做社区/社交功能
- 不做支付/订阅（当前版本）

### 已否定方向
- 不做 Web 版为主（移动端优先，Web 是适配层不是主线）
- 不做 Markdown 编辑器（纯文本写作，聚焦内容本身）

实现不得把项目带回已否定方向。

---

## 安全红线

以下规则属于阻断问题，任何修改不得违反：

1. **API Key 必须存储在 expo-secure-store**，禁止出现在 AsyncStorage、SQLite 明文、console.log、日志文件中
2. **禁止硬编码任何密钥、token、密码**到源码中
3. **数据库必须开启 foreign_keys=ON**，级联删除依赖它
4. **用户作文内容属于敏感数据**，日志中不得输出完整作文内容
5. **网络请求必须使用 HTTPS**（用户配置的 Base URL 除外，但应提示安全风险）
6. **expo-secure-store 的 FaceID 权限文案**必须清晰说明用途

违反以上任何一条，都是阻断问题，当轮必须收掉。

### 依赖安全规则

第三方库本身可能爆漏洞（如 Log4j 事件），AI 不会主动盯着依赖更新。本规则强制定期审计：

1. **每次涉及依赖变更时**（新增 / 升级 / 删除），必须运行 `npm audit` 并附在验收证据里
2. **重点关注高风险依赖**：网络请求、登录认证、加密、文件上传、数据库连接、LLM 客户端
3. **升级前必须说明**：解决什么问题、影响哪些现有功能、是否有 breaking change
4. **禁止盲目升级**：消漏洞不能以改坏可用功能为代价，确认清楚了再升
5. **新增依赖前必须问**：能否用 Expo/RN 内置能力替代？是否与现有 owner 冲突？是否引入了不必要的传递依赖？

月笙当前高风险依赖清单（升级时重点验证）：
- `expo-sqlite` - 数据库连接
- `expo-secure-store` - 密钥存储
- `@react-native-community/netinfo` - 网络状态
- `expo-router` - 路由
- `zustand` - 状态管理

---

## 单一 Owner 原则（@@OWNER@@）

每个概念只能有一个 owner。共享语义必须进入核心 owner，UI/组件/store 只做薄适配。

### 当前 Owner 映射

| 概念 | Owner 文件 | 状态 | 备注 |
|---|---|---|---|
| 对话消息 | src/services/chat-service.ts | ✅ 确认 | |
| 对话状态 | src/store/chat-store.ts | ✅ 确认 | |
| 成长数据 | src/services/growth-service.ts | ✅ 确认 | |
| 作品/章节 | src/db/dao/basic-dao.ts | ✅ 确认 | |
| 诊断状态 | src/services/diagnosis-service.ts | ✅ Wave 6 已完成 | resolved_at 写入统一走 diagnosis-dao.resolveSyndromesBatch |
| 症状追踪 | src/services/syndrome-tracker.service.ts | ✅ 确认 | symptom 维度独立 owner，被 diagnosis-service 调用 |
| 诊断锁 | ~~src/services/diagnosis-lock.ts~~ | ✅ Wave 6 已删除 | 原 thin re-export 已退场，测试迁至 diagnosis-service-lock.test.ts |
| 渐进诊断 | src/services/progressive-diagnosis.ts | ✅ 确认 | 诊断流程（LLM 分片/合并）独立 owner，被 diagnosis-service 编排 |

### 诊断状态重构记录（Wave 6 已完成）
目标：建立 `src/services/diagnosis-service.ts` 作为诊断状态唯一 owner
- ✅ 吸收 diagnosis-lock.ts 的锁逻辑（validateLockPrecondition / shouldUnlockSyndrome / computeDriftMetrics / formatDriftMetrics / unlockSyndromes / autoCheckAndUnlock）
- ✅ 统一 resolved_at 字段的写入入口（diagnosis-dao.resolveSyndromesBatch，diagnosis-lock.unlockSyndromes 与 diagnosis-dao.resolveProblem 共用）
- ✅ diagnosis-lock.ts 改为 thin re-export 适配器，向后兼容
- ✅ syndrome-tracker 作为 symptom 维度的独立 owner，通过 diagnosis-service 调用
- 注：progressive-diagnosis.ts 保留为「诊断流程」独立 owner（管 LLM 调用/分片/合并 prompt），与「诊断状态」owner 分离，避免单文件过大

### 诊断锁退场记录（Wave 6 收尾）
- ✅ diagnosis-lock.ts thin re-export 已删除（所有调用方迁移至直接 import diagnosis-service）
- ✅ diagnosis-lock.test.ts → diagnosis-service-lock.test.ts（git mv 保留历史，改 import 路径）
- ✅ 测试覆盖保留：32 个锁逻辑测试 + 12 个编排测试 = 44 个诊断相关测试

### 目录责任表

每个目录只能有一个主要责任。新增代码必须按下表归类；归类不清时停止并向用户报告。

| 目录 | 主要责任 | 应该放什么 | 禁止放什么 | 来源 |
|---|---|---|---|---|
| `src/app/` | Expo Router 文件路由 | 页面入口、路由配置、`_layout.tsx` | 业务逻辑、数据访问、复杂状态计算 | 框架推荐 |
| `src/app/(tabs)/` | Tab 页面入口 | 各 Tab 顶层组件 | 跨 Tab 共享状态（应进 store） | 框架推荐 |
| `src/assets/skills/` | LLM Prompt 资产 | skill 内容文本、skill 注册表（index.ts） | 任何运行时逻辑、状态、副作用 | 项目自定义 |
| `src/components/` | UI 组件 | 展示组件、交互组件、组件级测试 | 直接调用 DAO、直接写 DB、管理跨页面状态 | 框架推荐 |
| `src/components/<domain>/` | 按 domain 分组的组件 | chat / diagnosis / manuscript / profile / reference 等领域组件 | 跨 domain 的强耦合（应进 shared 或 store） | 项目自定义 |
| `src/components/shared/` | 跨 domain 共享基础组件 | EmptyState、ErrorBoundary、Breadcrumb 等通用 UI | 领域专属逻辑 | 项目自定义 |
| `src/config/` | 配置常量 | theme、shared-constants、phase-constants、skill-ids、JSON 配置 | 运行时状态、可变数据 | 项目自定义 |
| `src/db/` | 数据库基础设施 | schema、migrations、validation、getDb 连接 | 业务规则、UI 逻辑 | 项目自定义 |
| `src/db/dao/` | 数据访问对象 | 表级 CRUD、SQL 查询、行映射 | 业务编排、跨 DAO 事务（应进 service）、UI 状态 | 项目自定义 |
| `src/hooks/` | 自定义 Hook | React 组件与 service/store 之间的适配 Hook | 直接 SQL、直接 LLM 调用（应进 service） | 框架推荐 |
| `src/services/` | 业务服务层 | 业务编排、owner 逻辑、跨 DAO 协调、LLM 调用 | UI 渲染、React 状态、组件导入 | 项目自定义 |
| `src/store/` | Zustand 状态管理 | 跨组件 / 跨页面共享的 UI 状态 | 业务规则（应进 service）、直接 SQL | 框架推荐 |
| `src/types/` | TypeScript 类型定义 | DB 类型、profile 类型、display 类型 | 运行时逻辑、常量值（应进 config） | 框架推荐 |
| `src/utils/` | 纯工具函数 | 时间、phase-transition、evaluation-helpers 等无副作用函数 | 业务编排、有副作用的 IO | 框架推荐 |

新增目录必须先更新本表，否则不允许在 `src/` 下创建未登记的目录。

---

## 必需工作流

对立项、接管、功能、重构、修 bug、发布和文档任务，默认遵循：

当前真源审计
  → 推理闸
  → 唯一 owner 与合同设计
  → 测试 / fixture / 门禁计划
  → 核心实现
  → 薄 adapter / UI / 接线
  → 针对性验收
  → 文档回写
  → git 边界复核

半路接管项目时，禁止把已有项目当空项目重写；必须先做只读接管审计。

---

## 推理闸

编码前至少回答以下问题：

1. 实际要解决的问题是什么？
2. 谁创建这个概念，谁调用它，谁消费它？
3. 当前真源在哪里？是否已经有同职责模块、合同、schema、service 或状态机？
4. 唯一 owner 是哪一层或哪一个模块？哪些层禁止成为 owner？
5. 是否跨 UI / service / store / DAO 等多个入口？如果跨入口，语义必须先进入共享合同或核心层。
6. 更简单、更保守的设计是什么？为什么不够？
7. 最大回归风险是什么？用什么测试、命令或实机证据阻断？

推理闸没有闭合，不开始实现。

---

## 错误分级

审查、实现和验收时必须把问题分级：

### 阻断问题
破坏核心功能、owner 边界、安全/隐私、数据真相、构建测试、用户关键体验或当前目标链路；当轮必须收掉。

### 设计风险
不一定立即破坏，但会导致架构漂移、运行面失控或后续难维护；必须说明取舍和验收入口。

### 可记录债务
不影响本轮目标链路，可暂缓；必须说明不处理原因和后续入口。

### 无关优化
不进入本轮范围，禁止借机扩大改造。

禁止用情绪强度替代工程优先级。没有证据的担忧不能写成阻断；有证据的阻断也不能降级成"后面再说"。

---

## 三修失败即止损

同一问题连续修复三次仍未彻底解决时，**必须停止局部打补丁**，重新审计：
- 架构层面是否有根本问题
- owner 是否正确
- 真源是否冲突
- 是否需要重新设计

禁止在同一处反复打补丁而不解决根因。

---

## 强化治理触发场景

以下场景必须从「普通流程」切换到「强化治理」：先有触发证据、限定影响范围、定义退出条件，风险收敛后才恢复普通执行成本。

| 触发场景 | 月笙项目对应情况 | 强化治理要求 |
|---|---|---|
| 数据迁移 / schema 变更 | db/migrations.ts、db/schema.ts 任何修改 | 必须备份 + 迁移测试 + 数据完整性验证 + 回滚方案 |
| 权限 / 认证改动 | expo-secure-store KeyChain 配置、FaceID 权限文案 | 必须实机验证 + 敏感信息泄露检测 + 用户文案审查 |
| 密钥 / 第三方凭证 | LLM API Key 存储、Base URL 配置 | 必须验证未硬编码 + 未进日志 + 未进 git |
| 不可逆操作 | 数据库删除、文件覆盖、git 强制操作 | 必须用户明确确认 + 备份 + 二次确认 |
| 真源冲突 | AGENTS.md / 后续任务序列 / 当前代码 / 设计文档互相矛盾 | 必须停止 + 报告冲突 + 等用户裁决 |
| 连续失败 | 同一问题 3 次修复仍未解决（见三修失败即止损） | 必须停止局部补丁 + 重新审计架构/owner/真源 |
| 生产发布 | 任何影响 release 包的改动 | 必须全量测试 + TypeScript 0 错误 + ESLint 0 错误 + 实机验收 |
| 跨 owner 改动 | 同时改 services + db/dao + store + components | 必须先列出影响面 + 推理闸全过 + 扩大验收面 |

普通任务走窄流程（推理闸 + 改动 + 针对性验收），强化治理任务必须扩大设计、真源、负向验证与回滚门禁。

---

## 防假完成

**没有新鲜验证不宣布完成。**

不得声称 done / safe / ready / release-ready，除非有当前证据：
- 代码改动 → TypeScript 检查通过 + 相关单元测试通过
- UI 改动 → 组件测试通过 + （必要时）实机截图
- 数据库改动 → 迁移测试 + 数据完整性验证
- 安全改动 → 安全规则检查 + 敏感信息泄露检测

如果无法运行某项关键验收，必须说明原因、影响范围和可替代证据，不能隐瞒。

---

## 验收规则

验收必须匹配改动风险，不能只跑最轻命令就宣布完成。

声称"完成""修好""通过"前，必须提供本轮实际运行过的命令、测试、日志或构建证据。

发现失败时，先复现、收集证据、建立可证伪假设，再修改。禁止无复现地猜测原因。

UI/前端改动必须检查真实渲染、交互、加载态、错误态和移动端约束；不得只看代码。

性能、安全、数据、权限、并发、迁移、发布相关改动必须扩大验收面。

warning、lint warning、类型告警、格式漂移、生成物漂移都按缺陷处理；除非明确记录为非本轮债务，否则不能带着它们声称完成。

---

## 测试策略

测试策略必须匹配风险面：
- 核心 service / 工具函数 → 单元测试
- 组件 / 页面 → 组件测试（Testing Library）
- 跨模块行为 → 集成测试
- 关键用户路径 → Maestro E2E 测试
- 性能 → perf 埋点 + 开发环境告警

禁止测 mock 自己、覆盖率表演和为了 GREEN 改弱断言。

新测试代码有条件：只有稳定、确定、可自动化的行为改动才强制严格 RED → GREEN。

---

## Git 规则

提交或发布前确认 git root、git status、ignored 文件和嵌套仓库边界。

禁止 `git add .`。只 stage 与本任务相关的文件。

禁止 force-add ignored 文件，除非用户明确点名路径并要求。

dirty worktree 中不得回滚、覆盖或吸入用户未授权的改动。

不使用破坏性 git 命令，除非用户明确要求并确认风险。

---

## 交接规则

当上下文过大、需要换窗口、需要交给另一个 agent，或任务尚未闭合时，必须产出可直接复制的交接文本，包含：

1. 当前目标和已确认的产品/架构边界
2. 当前 git 状态、已改文件、未提交文件
3. 已完成工作、实际验收命令和结果
4. 未闭合风险、漂移警告和禁止触碰的用户改动
5. 下一步最安全命令和停止条件

---

## 必须停止并询问的情况

遇到以下情况必须停止，向用户说明冲突和选项，等确认后再继续：

- 用户需求、当前代码、宪法、真源文档或验收结果互相冲突
- 需要无意义兼容、保留旧产品残影或同时支持互斥路线
- 需要创建、改写或废弃宪法、真源索引、公开文档、核心 API、schema 或部署流程
- 需要删除旧 API、字段、路由、配置或迁移历史
- 当前证据表明用户的目标会损害架构、数据、安全、用户体验或长期可维护性
- 上下文不足以判断 owner 边界，并且猜测会造成不可逆或大范围影响

停止时不要只说"无法继续"。必须给出：冲突证据、可选处理方向、推荐方向、需要用户确认的问题。

---

## 相关文档（真源层级）

AGENTS.md 是项目宪法，只承载最高层约束。工程细则请见：

- **[后续任务序列-V1.md](file:///d:/teacher/yuesheng-android/后续任务序列-V1.md)**：项目任务序列与阶段规划
- **[架构实施真源文档.md](file:///d:/teacher/yuesheng-android/架构实施真源文档.md)**：工程细则（风险分级工作流、框架复用边界、数据库安全增强、运行证据包模板、文档维护规则、P2 已知债务）
- **[代码体检测试流程.md](file:///d:/teacher/yuesheng-android/代码体检测试流程.md)**：6 维度 30 条规则、8 道闸操作手册、评分等级表

### 引用关系

- AGENTS.md（本文件）= 原则层，约束所有 AI agent 行为
- 架构实施真源文档.md = 实施层，承载可落地的工程规则
- 后续任务序列-V1.md = 规划层，承载任务排序与里程碑

冲突处理：原则层 > 实施层 > 规划层。下层不得违反上层。

### 实施真源文档的引用条目

新增或修改功能前，必须先确认架构实施真源文档中的以下规则：
- 任务风险分级（light / regular / standard / high-risk）及对应工作流
- 框架复用边界（Expo/RN 能力 vs 项目自定义封装）
- 数据库安全增强（软删除优先、多表事务、数据归属校验、直接 ID 修改防御）
- 运行证据包模板（启动证据 / 配置证据 / 数据库证据 / 日志证据）

任何目录调整、规则变更、框架更换或新增关键依赖，都必须先说明原因，并同步更新架构实施真源文档。

# 月笙写作教练 - 项目宪法

任何时候使用中文，除非用户明确要求英文输出。本文件约束所有参与本项目开发的 AI agent 的工作方式。

---

## 适配标识

- **@@PROJECT:月笙写作教练@@**：移动端 AI 写作教练 App，基于 Expo + React Native
- **@@TRUTH:后续任务序列-V1.md@@**：项目任务序列与阶段规划真源入口
- **@@STACK:Expo SDK 57 + React Native 0.86 + React 19 + TypeScript ~6.0 + expo-sqlite + expo-secure-store@@**
- **@@OWNER:diagnosis=diagnosis-service / growth=growth-service / chat=chat-service+chat-store@@**
- **@@BOUNDARY:纯前端本地App@@**：无后端、无账号、API Key 本地存储、数据存本地 SQLite

---

## 核心原则

架构优先、设计优先、真源优先、严格验收。开始编码前必须先想清楚：为什么这样做、是否正确、是否有更简单且更符合当前系统的做法。

- 禁止补丁式开发（散落 if、临时兼容分支、硬编码、sleep、全局 flag、mock 绕过架构问题）
- 禁止无意义向后兼容：旧字段/旧接口若污染当前合同，必须先向用户说明取舍
- 禁止选项剧场：给一个推荐主线，备选只用于解释为什么不选
- 用户明确否定的概念必须从代码、文档、计划和命名中删除
- 当用户说"先看""不动代码""先给判断"时，必须保持只读审查，直到用户明确要求执行

---

## 真源优先级

事实冲突时按以下顺序处理：

1. 当前源码、测试、脚本、schema、运行日志、实机证据、当前 git 状态
2. 项目根目录的 AGENTS.md（本文件）
3. 后续任务序列-V1.md（任务序列与阶段规划）
4. 当前仍确认有效的设计文档、PRD、技术方案
5. 当前代码或用户仍确认有效的 docs/、README
6. 历史会话、旧记忆——只能作为模式证据，不能覆盖当前项目事实

真源缺失、互相矛盾或技术上明显错误时，先报告冲突、证据和推荐处理方式，再等用户确认。

---

## 技术栈约束（@@STACK@@）

- 框架：Expo SDK 57（禁止私自降级或升级到不兼容版本）
- UI：React Native 0.86 + React 19
- 语言：TypeScript ~6.0
- 状态管理：Zustand（禁止 Redux/MobX）
- 路由：Expo Router（禁止直接用 React Navigation）
- 数据库：expo-sqlite，必须开启 WAL 模式和 foreign_keys=ON
- 敏感数据：expo-secure-store，**禁止 AsyncStorage**
- HTTP：XMLHttpRequest（流式）+ fetch（非流式）
- LLM：用户自定义 API Key + Base URL + Model，不内置默认密钥
- 网络：@react-native-community/netinfo
- 测试：Jest + Jest Expo preset + Testing Library + Maestro E2E
- 代码检查：ESLint + Prettier；构建：Metro

---

## 产品边界（@@BOUNDARY@@）

**做什么**：AI 对话式写作指导、作品/章节管理、渐进式诊断（writing syndrome 识别与教学闭环）、成长数据可视化、本地数据存储。

**不做什么**：后端服务器、用户账号、云同步、社区/社交、支付/订阅。

**已否定方向**：Web 版为主（移动端优先，Web 是适配层）、Markdown 编辑器（纯文本写作）。实现不得把项目带回已否定方向。

---

## 安全红线

1. API Key 必须存储在 expo-secure-store，禁止 AsyncStorage / SQLite 明文 / console.log / 日志文件
2. 禁止硬编码任何密钥、token、密码到源码
3. 数据库必须开启 foreign_keys=ON，级联删除依赖它
4. 用户作文内容属于敏感数据，日志中不得输出完整作文
5. 网络请求必须 HTTPS（用户配置的 Base URL 除外，但应提示安全风险）
6. expo-secure-store 的 FaceID 权限文案必须清晰说明用途

依赖变更必须运行 `npm audit` 并附在验收证据里。新增依赖前必须问：能否用 Expo/RN 内置能力替代？是否与现有 owner 冲突？是否引入不必要的传递依赖？

---

## 单一 Owner 原则（@@OWNER@@）

每个概念只能有一个 owner。共享语义必须进入核心 owner，UI/组件/store 只做薄适配。

| 概念 | Owner 文件 |
|---|---|
| 对话消息 | src/services/chat-service.ts |
| 对话状态 | src/store/chat-store.ts |
| 成长数据 | src/services/growth-service.ts |
| 作品/章节 | src/db/dao/basic-dao.ts |
| 诊断状态 | src/services/diagnosis-service.ts |
| 症状追踪 | src/services/syndrome-tracker.service.ts |
| 渐进诊断流程 | src/services/progressive-diagnosis.ts |

诊断状态 resolved_at 写入统一走 `diagnosis-dao.resolveSyndromesBatch`。诊断锁逻辑已并入 diagnosis-service，原 diagnosis-lock.ts 已退场。

---

## 目录责任表

每个目录只能有一个主要责任。新增代码必须按下表归类；归类不清时停止并向用户报告。新增目录必须先更新本表。

| 目录 | 主要责任 | 禁止放什么 |
|---|---|---|
| `src/app/` | Expo Router 文件路由 | 业务逻辑、数据访问、复杂状态计算 |
| `src/assets/skills/` | LLM Prompt 资产 | 运行时逻辑、状态、副作用 |
| `src/components/` | UI 组件 | 直接调用 DAO、直接写 DB、跨页面状态 |
| `src/components/<domain>/` | 按 domain 分组（chat/diagnosis/manuscript/profile/reference） | 跨 domain 强耦合 |
| `src/components/shared/` | 跨 domain 共享基础组件 | 领域专属逻辑 |
| `src/config/` | 配置常量 | 运行时状态、可变数据 |
| `src/db/` | 数据库基础设施（schema/migrations/getDb） | 业务规则、UI 逻辑 |
| `src/db/dao/` | 数据访问对象（表级 CRUD、SQL） | 业务编排、跨 DAO 事务 |
| `src/hooks/` | 自定义 Hook（React 与 service/store 适配） | 直接 SQL、直接 LLM 调用 |
| `src/services/` | 业务服务层（编排、owner、LLM 调用） | UI 渲染、React 状态、组件导入 |
| `src/store/` | Zustand 状态管理 | 业务规则、直接 SQL |
| `src/types/` | TypeScript 类型定义 | 运行时逻辑、常量值 |
| `src/utils/` | 纯工具函数（无副作用） | 业务编排、有副作用 IO |

---

## 工程纪律

- **四闸门禁**：git commit 自动触发 tsc(0 错) + ESLint(0 problems) + Jest(受影响测试全绿) + 文档同步一致性(0 冲突)。任一闸失败阻止提交。紧急情况可 `git commit --no-verify` 绕过。
- **三修止损**：同一问题连续修复三次未解决，必须停止局部打补丁，重新审计架构/owner/真源。
- **防假完成**：没有新鲜验证不宣布完成。声称 done/safe/ready 必须有当前证据（命令、测试、日志、构建）。无法运行关键验收时必须说明原因和影响范围，不能隐瞒。
- **真源冲突停止**：需求/代码/宪法/真源文档/验收结果互相冲突时，停止并向用户说明冲突证据、可选方向、推荐方向。
- **半路接管**：禁止把已有项目当空项目重写，必须先做只读接管审计。
- **推理闸**：编码前至少回答——实际要解决什么问题？谁创建/调用/消费？当前真源在哪？唯一 owner 是谁？是否跨入口（跨入口语义必须进共享合同）？更简单保守的设计是什么？最大回归风险用什么测试阻断？

---

## 相关文档（真源层级）

AGENTS.md 是项目宪法，只承载最高层约束。工程细则请见：

- **[后续任务序列-V1.md](file:///d:/teacher/yuesheng-android/后续任务序列-V1.md)**：项目任务序列与阶段规划
- **[架构实施真源文档.md](file:///d:/teacher/yuesheng-android/架构实施真源文档.md)**：工程细则（风险分级工作流、框架复用边界、数据库安全增强、运行证据包模板、文档维护规则、P2 已知债务）
- **[代码体检测试流程.md](file:///d:/teacher/yuesheng-android/代码体检测试流程.md)**：6 维度 30 条规则、8 道闸操作手册、评分等级表
- **[工作流改造方案.md](file:///d:/teacher/yuesheng-android/工作流改造方案.md)**：四闸门禁 + pre-commit hook + Maestro E2E 完整方案

冲突处理：原则层（AGENTS.md）> 实施层（架构实施真源文档）> 规划层（后续任务序列）。下层不得违反上层。

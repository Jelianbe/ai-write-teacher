# 主对话交接文档 — 2026-07-25

> 📅 生成时间：2026-07-25 11:01 (GMT+8)
> 📌 基线 commit：`9ebeded` R9-R12: 低优先级修复合并（共享判决词黑名单 + 边界注释）
> 📊 四闸状态：tsc 0 errors / ESLint 0 problems / Jest 70 suites 1561 tests passed
> 🌿 工作树：clean（nothing to commit）
> 📍 文档定位：项目整体状态交接，供后续对话（执行对话或新会话）接续使用

---

## 一、项目当前快照

### 1.1 健康度

| 维度 | 状态 | 证据 |
|---|---|---|
| TypeScript | ✅ 0 errors | `npx tsc --noEmit` exit 0 |
| ESLint | ✅ 0 problems | 仅 boundaries 插件 legacy selector 配置告警（非文件问题） |
| Jest 全量 | ✅ 1561/1561 | 70 suites 全通过，零回归 |
| Git 工作区 | ✅ clean | `git status` nothing to commit |
| Pre-commit hook | ✅ 四闸强制门禁 | tsc + ESLint + Jest + 文档同步 |
| 双对话机制 | ✅ 已落地 | R1-R12 均经执行+验收两对话确认 |

### 1.2 最近 6 个提交（R1-R12 风险点修复线）

| Commit | 任务 | 内容摘要 |
|---|---|---|
| 255654c | R1 | Editor observation 持久化（补齐 Teacher 触发审计能力） |
| 86bf8f9 | R3 | teacher-suggestion-dao FIFO 淘汰用事务包裹 |
| c7d3236 | R7+R8 | 收紧症候 ID 正则 + teacher-suggestion-store warn 包裹 __DEV__ |
| 9901816 | R2 | schema/migrations 重复定义修正（teacher_suggestion + editor_observation 从 SCHEMA_V1 移除） |
| 0c656ed | R4+R5+R6 | chat-gates 抽取（Teacher 触发条件 + suggestion 写入去重，chat-service 863→778 行） |
| 9ebeded | R9-R12 | 共享判决词黑名单 + 边界注释（editor/teacher validator 共享 VERDICT_DANGEROUS_WORDS） |

---

## 二、已完成主线任务

### 2.1 整改清单完成情况

| 优先级 | 总数 | 完成 | 说明 |
|---|---|---|---|
| P0-致命 | 4 | 4 | T-001~T-004 全部完成 |
| P1-战略砍减 | 5 | 5 | T-010~T-014 全部完成 |
| P2-产品定位 | 2 | 2 | T-020/T-021 决策完成 |
| P3-UI 系统性重构 | 10 | 10 | T-030~T-039 全部完成（含暗色模式批 1-4b） |
| P4-教学设计优化 | 8 核心 + 5 外围 | 8 核心 | P4-001~P4-008 完成；T-050~T-054 未做 |
| P5-治理文档清理 | 2 | 1 | T-061/T-062 完成；T-060 未做 |
| R1-R12 风险点 | 12 | 12 | 全部完成并验收 |

### 2.2 Wave 7 完成情况

| 任务 | 状态 | 说明 |
|---|---|---|
| T-70 临时文件清理 | ✅ 基本完成 | 根目录仅残留 1 个 `build_bg.log` |
| T-71 45 个未跟踪源文件入库 | ✅ 完成 | src/ 下无未跟踪文件 |
| T-72 maestro/scripts 资产入库 | ✅ 完成 | |
| T-73 Phase 2 实机功能回归 | ⚠️ 未见执行记录 | 发布阶段任务 |
| T-74/T-75 债务清偿 | ⚠️ 未见执行记录 | 规则文档完善 |
| T-76 Release APK 构建 | ⚠️ 未见执行记录 | 发布阶段任务 |
| T-77 商店发布资质 | ⚠️ 未见执行记录 | 发布阶段任务 |

### 2.3 核心架构成就

- **Reviewer + Editor + Teacher 三层 Agent 架构完整接入**（P4-007 + P4-008）
  - Reviewer 门控：PASS + needs_editor=true → Editor；FAIL → Diagnosis
  - Editor 分支：observation 持久化 + 条件触发 Teacher
  - Diagnosis 分支：L2+ 严重度或症候数 ≥ 3 触发 Teacher
  - Teacher suggestion 持久化（FIFO 淘汰，同 session active ≥ 3 淘汰最旧）
  - 展示层接入（TaskPanel 教学建议区域 + chat.tsx 加载/刷新）
  - feature flag：REVIEWER_GATE.ENABLED / TEACHER_GATE.ENABLED 默认 false（零回归）

- **R1-R12 风险点全部修复**：Editor observation 持久化、DAO 事务包裹、正则收紧、chat-gates 抽取、共享判决词黑名单等

---

## 三、未完成任务清单（按优先级）

### 3.1 低优先级 — 顺手收尾

| 任务 | 说明 | 工作量 |
|---|---|---|
| R9-R12 文档 checkbox 同步 | `dev-docs/handover/R9-R12-low-priority-fixes.md` 验收 checkbox 还是 `[ ]`，任务已完成需勾选 | 5 分钟 |
| 清理 `build_bg.log` | 根目录残留的构建日志，应删除或加入 .gitignore | 1 分钟 |
| T-060 AGENTS.md 技术栈约束修正 | 文档说 Expo 57，实际是 52。**需用户决策**：升级到 57 还是改文档为 52 | 需决策 |

### 3.2 中优先级 — 教学设计深度优化

| 任务 | 说明 | 依赖 |
|---|---|---|
| T-052 校验机制从装饰品变成真拦截 | V-01/V-02/V-04 违规应让 valid=false；扩充 SUGARY_WORDS 列表 | 无 |
| T-054 理清 P2_PRACTICE_LOOP 和 P3_TRAINING 边界 | 阶段命名混乱，需合并或明确区分标准 | 无 |
| N-001 编辑器 ping-pong 链路缩短 | P3 已完成，可评估在编辑器底部增加"最近诊断" mini 视图 | P3 已完成，可启动 |

### 3.3 高优先级（需用户决策）

| 任务 | 说明 | 决策点 |
|---|---|---|
| T-050 "症候"重命名为"写作问题" | 涉及 21 个 ID 命名 + 用户可见文案 | 是否执行重命名？影响范围大 |
| T-051 FSRS 适用性评估 | 砍掉还是保留需要论证 | 砍掉用"最近 N 次诊断历史"替代？还是保留？ |
| T-053 建立黄金集 | 人工标注 50-100 段写作文本的症候 | 是否启动？工作量较大 |

### 3.4 归入 P4 的增强任务

| 任务 | 说明 |
|---|---|
| N-002 技法和教学动作的前端可视化 | 技法卡片页 + 聊天回复标注"本次使用了 XX 技法" |
| N-003 诊断仪表盘（症候雷达图） | 成长页增加症候雷达图 |
| N-005 教学阶段目标定义 | phase-constants.ts 为每个阶段增加 goal 字段 |

### 3.5 发布准备（Wave 7 后半段）

| 任务 | 说明 | 工作流 |
|---|---|---|
| T-73 Phase 2 实机功能回归 | 按模拟器测试方案执行 6 条关键路径 | regular |
| T-76 Release APK 构建 + 冒烟 | 真机安装并冒烟测试 5 条路径 | standard |
| T-77 应用商店发布资质 | 签名验证 + 资质清单 + 用户确认 | high-risk |

### 3.6 已拒绝/暂缓

- N-006 advanced skill 文件削枝 — **已拒绝**（保留智力资产，与 T-010 教训冲突）
- N-007 品牌视觉探索 — **暂不执行**（无真实用户反馈前做视觉重构是过早优化）

---

## 四、当前风险点

### 4.1 文档同步滞后

- R9-R12 交接文档验收 checkbox 未勾选（任务已完成，文档未同步）
- AGENTS.md 技术栈约束与实际版本不符（T-060 未做）

### 4.2 工程卫生残留

- 根目录 `build_bg.log` 未清理（应加入 .gitignore 或删除）

### 4.3 Feature flag 未开启

- REVIEWER_GATE.ENABLED = false（Reviewer 三层架构未在生产路径激活）
- TEACHER_GATE.ENABLED = false（Teacher 三层架构未在生产路径激活）
- **风险**：三层架构代码已就位但未经真实用户路径验证

### 4.4 教学设计深度不足

- T-050~T-054 均未启动，教学引擎的"诊断准不准"无机制验证（黄金集不存在）
- 校验机制是装饰品（V-01/V-02/V-04 不拦截）

---

## 五、关键约束提醒（铁律）

执行任何任务前必须遵守：

1. **四闸全绿才能提交**：tsc 0 errors / ESLint 0 problems / Jest 全通过 / 文档同步
2. **双对话机制**：关键任务执行对话实现 + 主对话验收，不能同对话完成
3. **真源优先级**：schema.ts + migrations.ts 是数据模型真源，PRD 向真源对齐，不动代码
4. **保守清理**：不确定内容价值时保留而非删除（few-shot 锚点、症候描述是核心资产）
5. **防假完成**：没有新鲜验证证据不宣布完成
6. **三修止损**：连续三次修复失败必须停止，转架构审计
7. **精确 commit**：用精确文件添加而非 `git add .` / `git add -A`
8. **任务 ID 标识**：commit message 必须明确标识任务 ID
9. **不修改测试文件**：除非 mock 路径变化导致失败
10. **敏感数据**：expo-secure-store，AsyncStorage 禁用；SQLite 必须 foreign_keys=ON

---

## 六、候选下一步方向（供用户选择）

### 方向 A：顺手收尾（低风险，快速清账）

- 勾选 R9-R12 文档 checkbox
- 清理 `build_bg.log`
- 修正 T-060（需先决策 Expo 版本）
- **适合**：希望工作树和文档完全干净再推进新任务

### 方向 B：教学设计深度优化（中风险，提升诊断质量）

- T-052 校验机制真拦截
- T-054 阶段边界理清
- N-001 编辑器 ping-pong 链路缩短
- **适合**：希望提升教学引擎实际效果

### 方向 C：发布准备（高风险，走向上线）

- T-73 实机回归
- T-76 Release APK 构建
- T-77 商店资质
- **适合**：希望尽快让真实用户使用

### 方向 D：FSRS 决策（需论证）

- T-051 评估 FSRS 适用性
- **适合**：希望清理过度工程或论证保留理由

### 方向 E：黄金集建设（大工作量）

- T-053 启动人工标注
- **适合**：希望从根本上校准诊断质量

---

## 七、交接给执行对话的通用指引

若用户选择某个方向后启动执行对话，执行对话需要：

1. **读取本交接文档**了解项目整体状态
2. **读取对应任务的交接文档**（如 R9-R12-low-priority-fixes.md）了解任务细节
3. **严格限制在文件清单范围内**，不做方案外"顺手优化"
4. **实现完成后生成完成报告**，包含：文件清单、四闸新鲜证据、验收标准逐项核对、不变量验证、偏差说明
5. **不修改 constraint-listed 文件**（DAO/schema/migrations/chat-gates/teacher-service 等，除非任务明确要求）
6. **遇到不确定情况停止并询问**，不自行决策

---

## 八、关键文件索引

### 8.1 项目治理真源

- `AGENTS.md` — 项目宪法（99 行）
- `架构实施真源文档.md` — 架构规则
- `PRD-V2.1-数据模型规格.md` — 数据模型规格
- `系统锐评与整改清单.md` — 整改清单（任务总账）
- `后续任务序列-Wave7.md` — Wave 7 任务序列

### 8.2 三层架构核心文件

- `src/services/chat-service.ts` — 主服务（778 行）
- `src/services/chat-gates.ts` — Teacher 触发条件 + suggestion 写入
- `src/services/reviewer-service.ts` / `editor-service.ts` / `teacher-service.ts`
- `src/services/reviewer-validator.ts` / `editor-validator.ts` / `teacher-validator.ts`
- `src/assets/skills/reviewer.ts` / `editor-observation.ts` / `teacher.ts`
- `src/config/shared-constants.ts` — REVIEWER_GATE / TEACHER_GATE / VERDICT_DANGEROUS_WORDS

### 8.3 数据持久化

- `src/db/schema.ts` — SCHEMA_V1（11 张表）
- `src/db/migrations.ts` — v1~v9 迁移（含 teacher_suggestion v8 + editor_observation v9）
- `src/db/dao/teacher-suggestion-dao.ts` — FIFO 淘汰用事务包裹
- `src/db/dao/editor-observation-dao.ts` — Editor observation 持久化

### 8.4 展示层

- `src/components/chat/TaskPanel.tsx` — 教学建议展示
- `src/store/teacher-suggestion-store.ts` — 教学建议状态管理

### 8.5 交接文档目录

- `dev-docs/handover/` — 所有任务级交接文档
- `dev-docs/handoff/tasks/` — P4-001~008 + T-030~T-039 任务交接
- `dev-docs/research/` — teacher-agent-design.md / editor-agent-design.md

---

## 九、会话续接检查清单

新对话接手时，建议按以下顺序确认状态：

1. `git status` — 确认工作树干净
2. `git log --oneline -10` — 确认最近提交与本文档一致
3. `npx tsc --noEmit` — 确认 tsc 0 errors
4. `npx jest --silent` — 确认 1561 tests 全通过
5. 读取 `系统锐评与整改清单.md` — 确认任务总账状态
6. 读取本交接文档 — 确认项目整体状态

若以上任一项不符，应先排查原因再推进新任务。

---

*本交接文档由主对话于 2026-07-25 11:01 生成，作为项目状态快照供后续对话接续。*

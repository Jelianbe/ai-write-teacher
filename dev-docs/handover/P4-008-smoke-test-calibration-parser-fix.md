# P4-008 Teacher Agent 进展与后续任务

> 类型：汇总交接文档（用于新主对话继续推进）
> 当前阶段：P4-008 批 4~6b 完成 + 四层 smoke test 校准完成 + parser 中文引号容错修复完成
> 创建时间：2026-07-24

---

## 一、项目概况

月笙写作教练系统（React Native / Expo / TypeScript / SQLite）的三层 Agent 架构：
- **Reviewer**（审稿门控）：判 PASS/FAIL，输出 `[YS_REVIEW]`
- **Editor**（叙事层观察）：PASS 时输出 `[YS_EDITOR]`，9 个观察维度
- **Diagnosis**（技术层诊断）：FAIL 时输出 `[YS_DIAGNOSIS]`，症候 ID 映射
- **Teacher**（教学决策）：第三层入口，条件触发，输出 `[YS_TEACHER]`

当前项目根目录：`d:\teacher\yuesheng-android`

---

## 二、已完成工作

### 2.1 Teacher Agent 核心工程（批 4~6b）

| 批次 | 内容 | 关键文件 | 状态 |
|---|---|---|---|
| 批 4 | Teacher 核心服务 | `teacher-service.ts`, `teacher-parser.ts`, `teacher-validator.ts` | ✅ 完成 |
| 批 5 | 接入 chat-service.ts 主流程 | `chat-service.ts`（Teacher 调用路由） | ✅ 完成 |
| 批 6a | teacher_suggestion 持久化 | `schema.ts`（v8 migration）, `teacher-suggestion-dao.ts` | ✅ 完成 |
| 批 6b | 展示层接入 | `teacher-suggestion-store.ts`, `TaskPanel.tsx`, `chat.tsx` | ✅ 完成 |

### 2.2 四层联动 Smoke Test 校准

- 脚本：`scripts/smoke-test-four-layer.mjs`
- 结果文件：`scripts/smoke-test-four-layer-result.json`
- 触发阈值验证结果：

| 分支 | 当前阈值 | 测试文本 | 结果 |
|---|---|---|---|
| Editor | pronounced>=1 **或** against>=2 | 文本2（pronounced=1/against=1）→ guide ✓ | **无需调整** |
| Editor | 同上 | 文本3（pronounced=1/against=2）→ guide ✓ | **无需调整** |
| Diagnosis | L2+ **或** 症候>=3 | 文本4（L2+/症候=5）→ train ✓ | **无需调整** |

- Teacher 硬限制验证：3 次决策全部 0 违规（判决词/症候泄漏/决策一致性）
- **阈值校准结论**：当前阈值合理，无需调整

### 2.3 Parser 中文引号容错修复

- **发现**：DeepSeek 偶发输出中文引号（U+201C/U+201D），导致 Diagnosis/Teacher 等 parser 的 `JSON.parse` 失败，触发全链路降级
- **方案**：新建共享工具 `parseJsonLenient`，零开销路径（标准 JSON 直接通过）+ 容错路径（替换中文引号后重试）
- **涉及文件（10 个）**：

| 文件 | 改动类型 |
|---|---|
| `src/services/json-parser-utils.ts` | **新建** — 共享容错工具 |
| `src/services/json-parser-utils.test.ts` | **新建** — 16 个单元测试 |
| `src/services/reviewer-parser.ts` | 修改 — `JSON.parse` → `parseJsonLenient` |
| `src/services/editor-parser.ts` | 修改 — 同上 |
| `src/services/diagnosis-parser.ts` | 修改 — 同上 |
| `src/services/teacher-parser.ts` | 修改 — 同上 |
| `src/services/reviewer-parser.test.ts` | 修改 — 加中文引号集成测试 |
| `src/services/editor-parser.test.ts` | 修改 — 同上 |
| `src/services/diagnosis-parser.test.ts` | 修改 — 同上 |
| `src/services/teacher-parser.test.ts` | 修改 — 同上 |

### 2.4 四闸验证状态

| 闸 | 状态 | 说明 |
|---|---|---|
| 闸1 tsc | ✓ 通过 | `npx tsc --noEmit` 0 错误 |
| 闸2 ESLint | ✓ 通过 | 0 errors（仅 boundaries 既有 warning） |
| 闸3 Jest | ✓ 通过 | 5 套件 107 测试全部通过 |
| 闸4 文档同步 | ✗ 失败 | **批 6a 遗留问题**：PRD 标称 12 张表，实际 13 张（含 teacher_suggestion）。走 T-061 单独处理 |

---

## 三、剩余任务

### 3.1 必须在主对话重新推进的任务

**优先级排序（建议按顺序执行）：**

#### 3.1.1 T-061 PRD 与 Schema 同步（闸4 修复）

- **任务文件**：`dev-docs/handoff/tasks/T-061-prd-schema-sync.md`
- **目的**：让闸4 文档同步检查通过（PRD 表数 12→13），解锁 git commit
- **改动范围**：仅文档（`PRD-V2.1-数据模型规格.md`），无代码改动
- **风险**：light（仅文档改动）
- **建议**：可作为下一个任务，耗时约 15 分钟

#### 3.1.2 上级 AI 评审（当上级 AI 恢复后）

- **剩余评审项**（来自上一次会议上缓存的上级 AI 评审中断）：
  - `coaching-actions.ts` 动作选择策略优化
  - `training-loop.ts` 与现有训练流程的整合一致性
  - 横向对比：Teacher 输出 vs 原有 30+ 教学 skills 的互补关系
- **前提**：上级 AI 恢复可用

#### 3.1.3 批 7：Skills 检索升级

- **背景**：Teacher Agent 需要根据输入（syndrome_id/observation dimension）选择性注入相关教学 skills
- **范围**：`skill-dispatcher.ts` 路由增强 + 上下文注入策略调整
- **前置**：需要 T-061 通过（闸4 修复后才有干净的 commit base）

#### 3.1.4 Coaching-Actions 优化

- **背景**：coaching-actions.ts 的"动作选择策略"仍倾向于把映射表当强制规则
- **参考**：`dev-docs/handoff/tasks/P4-004-批4-铁三角顺序+解除强制映射.md` 的模式（纯 prompt 修改）
- **风险**：light（纯 skill 文本修改）

---

## 四、关键执行方法总结

### 4.1 工作流约定

1. **双对话机制**：主对话制定方案 → 执行对话实现 + 自验 → 主对话二次验收
2. **四闸门禁**：tsc / ESLint / Jest / 文档同步，四闸全绿才能 commit
3. **保守策略**：不确定内容价值时保留而非删除，不做"顺手优化"
4. **防假完成**：任何任务不能仅凭口头声明完成，必须有四闸输出证据 + 二次验收确认

### 4.2 常用命令

```powershell
cd d:\teacher\yuesheng-android

# 四闸
npx.cmd tsc --noEmit
npx.cmd eslint src/ --ext .ts,.tsx
npx.cmd jest <相关测试>
node scripts/check-doc-sync.js

# Smoke test
$env:DEEPSEEK_API_KEY="sk-xxx"; npx.cmd scripts/smoke-test-four-layer.mjs

# Git
git add <精确文件>   # 不用 git add -A
```

### 4.3 重要约束

- 禁止把已有项目当空项目重写，必须先做只读接管审计
- 敏感数据须用 expo-secure-store，禁止 AsyncStorage
- SQLite 须启用 foreign_keys
- 三次连续修复失败 → 停止并做架构审计

---

## 五、重要参考位置

| 内容 | 路径 |
|---|---|
| Teacher Agent 设计规范 | `dev-docs/research/teacher-agent-design.md` |
| 批 6b 交接文档 | `dev-docs/handover/P4-008-batch6b-teacher-display.md` |
| T-061 任务文档 | `dev-docs/handoff/tasks/T-061-prd-schema-sync.md` |
| 四层 smoke test 脚本 | `scripts/smoke-test-four-layer.mjs` |
| 四层 smoke test 结果 | `scripts/smoke-test-four-layer-result.json` |
| teacher.ts skill | `src/assets/skills/teacher.ts` |
| training-loop.ts skill | `src/assets/skills/training-loop.ts` |
| teacher-service.ts | `src/services/teacher-service.ts` |
| teacher-suggestion-store.ts | `src/store/teacher-suggestion-store.ts` |
| 共享 JSON 容错工具 | `src/services/json-parser-utils.ts` |
| 项目宪法 | `AGENTS.md` |
| 任务模板 | `dev-docs/handoff/templates/` |

---

## 六、需注意的已知问题

1. **闸4 阻塞**：PRD 表数不同步（12 vs 13），commit 前须修 T-061
2. **Parser 容错覆盖**：`parseJsonLenient` 只处理中文引号（U+201C/U+201D）。如果 LLM 输出其他非标点符号（如中文冒号：），当前不处理——需验证是否需要扩展
3. **smoke test 文本1 仍解析失败**：中文引号容错修复尚未在 smoke test 中回测（需重新跑脚本验证修复效果）
4. **Teacher 触发率**：Editor 分支 pronounced>=1 门槛低，当前 2 文本都触发且都合理，但需更多样本确认无过度教学

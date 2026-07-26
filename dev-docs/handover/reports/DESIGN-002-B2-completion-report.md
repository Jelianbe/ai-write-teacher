# DESIGN-002 B2 完成报告

> **任务 ID**：DESIGN-002-B2
> **任务名称**：在 beginner-path.ts 中细化 N0-N4 推进信号，让 AI 能正确判断何时输出 `suggested_beginner_level`
> **执行日期**：2026-07-26
> **执行模式**：双对话机制（执行对话 + 主对话验收）
> **基于**：DESIGN-002 B1 已完成（commit `6607dab`）—— 写入链路已接通，但 AI 尚未"知道"何时该输出 `suggested_beginner_level`
> **状态**：已完成（待主对话验收）

---

## 一、任务执行摘要

DESIGN-002 B1 接通了 `suggested_beginner_level` 字段的写入链路（types/db.ts / diagnosis-validator.ts / diagnosis-parser.ts / chat-service.ts / teaching-strategy.ts），但 `teaching-strategy.ts:241` 只描述了字段格式，没有描述 AI 何时该输出该字段。`beginner-path.ts` skill 中虽然定义了 N0-N4 各单元的"完成标志"，但都是定性描述，AI 无法基于这些描述精确判断推进时机。

本批次（批次 2）目标：在 `beginner-path.ts` 中补充"AI 推进信号判定"段，明确告诉 AI 何时该在 `suggested_beginner_level` 字段中输出下一阶段值。

- **修改文件数**：1 个代码文件 + 1 个完成报告（与交接文档一致）
- **新增测试用例**：0 个（本批次仅修改 skill prompt 文本，不涉及代码逻辑）
- **四闸验证**：tsc / eslint / jest 全部通过
- **铁律遵守**：未修改 teaching-strategy.ts、未修改 phase-mapper.ts、未修改 schema/migrations/DAO/parser/validator/chat-service、未实现迁移合法性校验（属批次 3）、未修改"## 检测与切换规则"段、未修改 N0/N1/N2 各单元已有内容

---

## 二、修改文件清单

| # | 文件路径 | 变更类型 | 说明 |
|---|---|---|---|
| 1 | `src/assets/skills/beginner-path.ts` | 修改 | 在"## 检测与切换规则"段之前插入"## AI 推进信号判定（suggested_beginner_level 输出策略）"段 |
| 2 | `dev-docs/handover/reports/DESIGN-002-B2-completion-report.md` | 新增 | 本完成报告 |

**代码文件总数**：1 个（严格符合交接文档"精确 1 个修改点"要求）

---

## 三、修改详情

### 3.1 beginner-path.ts — 新增"AI 推进信号判定"段

**修改位置**：在 `## 备用工具：降级生成式练习` 段的 `---` 分隔符之后、`## 检测与切换规则` 段之前（即原 line 186-188 之间）。

**插入内容**（line 188-253）：

```markdown
## AI 推进信号判定（suggested_beginner_level 输出策略）

> 本段指导 AI 何时在诊断块的 \`suggested_beginner_level\` 字段中输出值。
> 字段格式见 teaching-strategy.ts。本段只描述"何时输出"和"输出什么值"。

### 核心原则

1. **只在 N0-N2 阶段输出**：N3/N4 阶段不填此字段（由 \`suggested_phase\` 驱动 P 系迁移）
2. **只在检测到推进信号时输出**：日常对话不填，避免频繁切换
3. **推进是单向的**：N0→N1→N2→N3，不允许跳跃（如 N0 直接跳 N2）
4. **降级是允许的**：N3 训练失败 ≥ 3 次可降级回 N2（但本字段不处理降级，降级由代码侧检测）

### N0 → N1 推进信号
...（含 \`suggested_beginner_level: "N1_ELEMENTS"\` 输出指引）

### N1 → N2 推进信号
...（含 \`suggested_beginner_level: "N2_SCENE"\` 输出指引）

### N2 → N3 推进信号（关键过渡点）
...（含 \`suggested_beginner_level: "N3_DIAGNOSE"\` 输出指引 + 过渡话术触发说明）

### 首次激活 N0
...（含 \`suggested_beginner_level: "N0_ENGAGE"\` 输出指引）

### 输出频率控制
...（防止 AI 频繁切换的三条规则）
```

**设计说明**：
- **插入位置选择**：交接文档 §3.1 建议"放在'## 检测与切换规则'段之前"。该位置符合文件结构逻辑：N0-N2 单元定义 → AI 推进信号判定（衔接 prompt 与代码）→ 检测与切换规则（代码侧逻辑）→ N5/体裁/完本等扩展路径。
- **模板字符串转义**：`beginner-path.ts` 是 TypeScript 文件（`export const content = \`...\``），段落内的反引号（如 `` `suggested_beginner_level` ``）必须转义为 `` \` ``，避免与模板字符串定界符冲突。所有 `${}` 序列已检查（无）。
- **"见上文"调整**：交接文档 §3.1 原文为"见下文'过渡话术'段"，但实际 N2→N3 过渡话术位于 line 159-162（在新插入段之前），故调整为"见上文'N2 → N3 过渡话术'"，方向准确。
- **核心语义保持**：N0→N1 / N1→N2 / N2→N3 / 首次激活 N0 / 输出频率控制五个子段的核心语义与交接文档 §3.1 完全一致，仅微调措辞以贴合文件风格（如统一使用"**当学员出现以下信号时，输出 ...**"句式）。
- **不修改"## 检测与切换规则"段**：该段是代码侧逻辑描述，本批次只新增 AI 输出策略段，严格符合交接文档 §3.2 约束。
- **不修改 N0/N1/N2 各单元已有内容**：仅在文件末尾"备用工具"段后新增独立段，不动任何已有单元的"完成标志"。

### 3.2 不修改的部分（铁律自查）

- ❌ 未修改 `teaching-strategy.ts`（B1 已完成字段格式说明）
- ❌ 未修改 `phase-mapper.ts`（决策矩阵代码侧落地属批次 3）
- ❌ 未修改 schema / migrations / DAO / parser / validator / chat-service
- ❌ 未修改 N0/N1/N2 各单元内容（仅新增"AI 推进信号判定"段）
- ❌ 未修改"## 检测与切换规则"段（仅在它之前插入新段）
- ❌ 未实现迁移合法性校验（属批次 3）
- ❌ 未"顺手优化"其他 skill 文本

---

## 四、四闸验证结果

| 闸 | 标准 | 命令 | 结果 |
|---|---|---|---|
| TypeScript | 0 errors | `npx tsc --noEmit` | ✅ 通过（exit 0，无输出） |
| ESLint | 0 problems | `npx eslint src/ --max-warnings 0` | ✅ 通过（exit 0） |
| Jest | 全部通过 | `npx jest` | ✅ 通过（73 suites, 1478 tests） |
| 文档同步 | 完成报告已生成 | 人工检查 | ✅ 本报告 |

### 4.1 TypeScript 闸证据

```
$ npx tsc --noEmit
（无输出，exit code 0）
```

### 4.2 ESLint 闸证据

```
$ npx eslint src/ --max-warnings 0
exit code 0
```

**ESLint 说明**：输出中的 `[boundaries][warning]: Detected legacy selector syntax in 20 rule(s)` 是 eslint-plugin-boundaries 插件自身的配置层迁移提示（v5→v6），非源代码 warning/error，不影响 `--max-warnings 0` 闸门（exit code 0 确认通过）。与 B1 报告 §四注解一致。

### 4.3 Jest 闸证据

**执行前基线**：
```
$ npx jest 2>&1 | Select-Object -Last 5
Test Suites: 73 passed, 73 total
Tests:       1478 passed, 1478 total
Snapshots:   0 total
Time:        5.485 s
Ran all test suites.
```

**执行后**：
```
$ npx jest 2>&1 | Select-Object -Last 5
Test Suites: 73 passed, 73 total
Tests:       1478 passed, 1478 total
Snapshots:   0 total
Time:        6.066 s
Ran all test suites.
```

**Jest 测试数量变化**：
- 基线（B2 前）：73 suites / 1478 tests
- B2 后：73 suites / 1478 tests
- 变化：0（本批次仅修改 skill prompt 文本，不涉及代码逻辑，符合交接文档 §4.2 预期）

---

## 五、验收标准核对

### 5.1 功能验收（交接文档 §4.1）

| # | 验收项 | 真源验证结果 |
|---|---|---|
| 1 | `beginner-path.ts` 含"AI 推进信号判定"段 | ✅ line 188 命中：`## AI 推进信号判定（suggested_beginner_level 输出策略）` |
| 2 | 含 N0→N1 推进信号描述 | ✅ line 202 命中：`suggested_beginner_level: "N1_ELEMENTS"` |
| 3 | 含 N1→N2 推进信号描述 | ✅ line 214 命中：`suggested_beginner_level: "N2_SCENE"` |
| 4 | 含 N2→N3 推进信号描述 | ✅ line 226 命中：`suggested_beginner_level: "N3_DIAGNOSE"` |
| 5 | 含"首次激活 N0"描述 | ✅ line 240 命中：`suggested_beginner_level: "N0_ENGAGE"` |
| 6 | 含"输出频率控制"描述 | ✅ line 249 命中：`### 输出频率控制` |

### 5.2 真源对照表

| 真源项 | 期望 | 实际 |
|---|---|---|
| 段标题 | `## AI 推进信号判定（suggested_beginner_level 输出策略）` | ✅ line 188 完全匹配 |
| 推进方向覆盖 | N0→N1 / N1→N2 / N2→N3 / 首次激活 N0 四种场景 | ✅ 四个子段全部存在（line 200/212/224/238） |
| 字面量 `N1_ELEMENTS` | 在 N0→N1 推进信号段中 | ✅ line 202 |
| 字面量 `N2_SCENE` | 在 N1→N2 推进信号段中 | ✅ line 214 |
| 字面量 `N3_DIAGNOSE` | 在 N2→N3 推进信号段中 | ✅ line 226, 231 |
| 字面量 `N0_ENGAGE` | 在首次激活 N0 段中 | ✅ line 240 |
| "输出频率控制"子段 | 存在 | ✅ line 249 |
| 插入位置 | "## 检测与切换规则"段之前 | ✅ line 257 为 `## 检测与切换规则`，新段位于 line 188-253 |
| "## 检测与切换规则"段未修改 | 内容不变 | ✅ line 257 起的该段内容与原文一致 |

### 5.3 禁止事项自查表

- ✅ 未修改 `teaching-strategy.ts`（B1 已完成字段格式说明）
- ✅ 未修改任何代码文件（仅修改 skill prompt 文本 + 完成报告）
- ✅ 未修改 schema / migrations / DAO / parser / validator / chat-service
- ✅ 未实现迁移合法性校验（属批次 3）
- ✅ 未修改 `phase-mapper.ts`（决策矩阵代码侧落地属批次 3）
- ✅ 未"顺手优化"其他 skill 文本
- ✅ 未修改 P2-v3 / SKILL-FIX-001 / DB-FIX-001 / CLEANUP-001/002/003 / DESIGN-002 B1 已完成文件
- ✅ 未用 `// @ts-ignore` 或 `as any` 绕过 tsc 错误
- ✅ 未修改 N0/N1/N2 各单元已有内容
- ✅ 未修改"## 检测与切换规则"段本身

---

## 六、设计决策说明

### 6.1 释放 AI 自主判断能力（非硬编码规则）

按 project_memory 中用户偏好：
- "AI system design: prefers releasing AI's autonomous judgment ability over rigid rule-based teaching"
- "Engineering Conventions: Prompt design should prioritize AI's autonomous judgment over rigid rule-based systems"

推进信号段采用"**当学员出现以下信号时，输出 X**" + "**不要推进的情况**"的双向描述模式，给 AI 足够的上下文（学员状态、完成标志的语义），让 AI 自主判断是否推进，而非硬编码"必须满足 X 条件才能推进"。

### 6.2 "输出频率控制"段防止频繁切换

按 project_memory 教训："AI 频繁切换焦点的问题会导致用户缺乏成长连续性，需增加切换频率检测机制"。

新增"输出频率控制"子段，明确：
- 同一阶段内不输出
- 连续两轮诊断不输出不同值
- 连续 3 轮切换触发代码侧降级检测

这与 B1 的代码侧落库（独立 try/catch、`__DEV__` warn）形成"prompt 层 + 代码层"双保险。

### 6.3 不修改"## 检测与切换规则"段

该段是代码侧逻辑描述（首次激活、N0→N1→N2 推进、N2→N3 切换、降级规则等），属代码层语义。本批次只在它之前新增 AI 输出策略段（prompt 层语义），两层职责分离，符合"单一 Owner 原则"和交接文档 §3.2 约束。

### 6.4 措辞微调说明

交接文档 §3.1 原文"见下文'过渡话术'段"调整为"见上文'N2 → N3 过渡话术'"，因为 N2→N3 过渡话术（line 159-162）位于新插入段之前。其余核心语义保持与交接文档 §3.1 完全一致。

---

## 七、待主对话确认事项

1. **批次 3 启动时机**：本批次完成了 prompt 层推进信号描述，但代码侧的迁移合法性校验（N0→N1→N2→N3 单向递进、N 系/P 系互斥）尚未实现。批次 3 应实现 phase-mapper-resolver，在 `updatePhase` / `updateBeginnerLevel` 调用前加合法性校验。

2. **端到端验证**：本批次仅修改 skill prompt 文本，未做端到端测试。建议主对话在真机或集成测试环境中端到端验证：
   - 学员说"我从来没写过" → AI 输出含 `suggested_beginner_level: "N0_ENGAGE"` 的诊断 → `teaching_state.beginner_level` 列被写入 'N0_ENGAGE'
   - 学员完成 N0 三句话练习 → AI 输出 `suggested_beginner_level: "N1_ELEMENTS"` → 落库
   - 学员完成 N1 单元5段落形成 → AI 输出 `suggested_beginner_level: "N2_SCENE"` → 落库
   - 学员完成 N2 单元10完整小场景 → AI 先输出过渡话术，下一轮输出 `suggested_beginner_level: "N3_DIAGNOSE"` → 落库

3. **推进信号段措辞微调**：本批次按交接文档 §3.1 建议内容执行，仅微调"见上文"方向措辞。如主对话认为某段描述需进一步调整（如"不要推进的情况"是否过于严格），可在此基础上修订。

---

## 八、提交信息

- **commit message**：`DESIGN-002-B2: add N0-N4 progression signal guidance to beginner-path skill`
- **添加方式**：精确 `git add src/assets/skills/beginner-path.ts dev-docs/handover/reports/DESIGN-002-B2-completion-report.md`（未使用 `git add .` 或 `git add -A`）
- **添加文件**：
  - `src/assets/skills/beginner-path.ts`
  - `dev-docs/handover/reports/DESIGN-002-B2-completion-report.md`
- **commit hash**：（commit 后由 `git log -1 --format=%H` 获取，见主对话返回）

---

任务 ID：**DESIGN-002-B2**
执行状态：**已完成（待主对话验收）**

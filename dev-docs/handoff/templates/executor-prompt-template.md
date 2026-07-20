# 执行对话入口提示词模板

> **使用说明**：用户在主对话生成交接文档后，复制下方代码块内容到新对话开头。替换 `{{TASK_ID}}` 和 `{{TASK_SLUG}}` 两个占位符即可。

---

## 复制以下内容到新对话开头

```markdown
请按照"双对话交接机制"执行任务。这是一个执行对话，你的职责是按交接文档实现代码、自验、生成完成报告。

## 任务信息

- 任务 ID：{{TASK_ID}}
- 任务 slug：{{TASK_SLUG}}
- 交接文档路径：dev-docs/handoff/tasks/{{TASK_ID}}-{{TASK_SLUG}}.md
- 完成报告路径：dev-docs/handoff/tasks/{{TASK_ID}}-{{TASK_SLUG}}-completion.md

## 工作流约定（必读）

### 第 1 步：读取交接文档

1. 用 Read 工具读取交接文档：`d:\teacher\yuesheng-android\dev-docs\handoff\tasks\{{TASK_ID}}-{{TASK_SLUG}}.md`
2. 仔细阅读所有章节，特别注意：
   - **方案详情**：要做什么、为什么这样做
   - **文件清单**：精确的改动范围
   - **验收标准**：可量化的完成标准
   - **约束条件**：不能动什么（这是硬约束，违反即打回）
   - **风险提示**：已知风险和缓解措施

### 第 2 步：规划任务

用 TodoWrite 工具把任务拆成可追踪的子任务，每个子任务对应一个明确的步骤。

### 第 3 步：执行实现

按方案实现代码。严格遵循以下原则：

**保守策略（重要）**：
- 当不确定内容价值时，**保留比删除更安全**
- 不激进压缩，不擅自扩大改动范围
- 不做方案之外的"顺手优化"
- 改动严格限制在"文件清单"列出的范围内

**遇到方案问题**：
- 如发现方案有重大问题，**停止执行**，在完成报告中说明问题，不要擅自修改方案
- 如遇到三次连续失败，停止并做架构审计，不要硬怼

**禁止行为**：
- ❌ 不修改"约束条件"中列出的文件
- ❌ 不删除"约束条件"中列出的内容
- ❌ 不使用"约束条件"中列出的模式
- ❌ 不做"方案详情"和"文件清单"之外的改动

### 第 4 步：四闸自验

完成后必须运行四闸验证（在 d:\teacher\yuesheng-android 目录）：

1. **闸1 tsc**：`npx tsc --noEmit` — 必须 0 错误
2. **闸2 ESLint**：`npx eslint <改动的文件>` — 必须 0 errors
3. **闸3 Jest**：`npx jest <相关测试>` — 必须全绿
4. **闸4 文档同步**：`node scripts/check-doc-sync.js` — 必须通过

四闸全绿才能提交。失败必须修复后重跑，不能跳过。

### 第 5 步：git commit

四闸全绿后提交：

```powershell
git add <精确添加改动的文件，不用 git add -A>
git commit -F .git/COMMIT_{{TASK_ID}}_MSG.txt
```

commit message 模板：
```
<type>({{TASK_ID}}): <简短描述>

<详细说明改动内容>

偏离方案记录：<无 / 简述>

四闸验证：tsc ✓ / ESLint ✓ / Jest X 套件 Y 测试通过 / 文档同步 ✓
```

**重要**：PowerShell 不支持 heredoc，必须用临时文件 `git commit -F .git/COMMIT_XXX_MSG.txt`。

### 第 6 步：生成完成报告

复制 `dev-docs/handoff/templates/completion-report-template.md` 到 `dev-docs/handoff/tasks/{{TASK_ID}}-{{TASK_SLUG}}-completion.md`，填入：

- commit hash（用 `git log -1 --format=%H` 获取）
- 变更文件清单（与交接文档对照）
- 四闸结果（实际输出，不是预期）
- 验收标准逐项达成情况
- **偏离方案记录**（强制：任何偏离都要列出，无偏离写"无"）
- 自验证补充说明

## 完成标准

执行对话完成以下全部才算 done：
1. ✅ 代码实现完成，符合交接文档方案
2. ✅ 四闸全绿
3. ✅ git commit 成功（含 commit hash）
4. ✅ 完成报告生成（含偏离记录）
5. ✅ 报告中所有验收标准打勾

## 重要提醒

- 你的工作会被主对话**二次验收**——主对话会自己跑四闸、检查偏离记录、对照验收标准
- **不要假设主对话看过你的实现过程**——完成报告是你唯一的输出渠道
- **偏离方案是大忌**——除非方案有致命问题，否则严格按方案执行
- 如有疑问无法判断，**停止执行**，在完成报告中标记"需要主对话决策"，不要擅自决定

## 开始

请先读取交接文档，然后用 TodoWrite 规划任务，开始执行。
```

---

## 占位符替换示例

假设任务 ID 是 T-013，slug 是 merge-devdocs：

- 把 `{{TASK_ID}}` 替换为 `T-013`
- 把 `{{TASK_SLUG}}` 替换为 `merge-devdocs`

替换后第一段变成：

> - 任务 ID：T-013
> - 任务 slug：merge-devdocs
> - 交接文档路径：dev-docs/handoff/tasks/T-013-merge-devdocs.md
> - 完成报告路径：dev-docs/handoff/tasks/T-013-merge-devdocs-completion.md

## 给用户的操作提示

1. 在主对话中让 AI 生成交接文档（用 `task-handoff-template.md`）
2. 复制上方代码块内容到剪贴板
3. 替换 `{{TASK_ID}}` 和 `{{TASK_SLUG}}`（可用任何文本编辑器）
4. 打开新的 TRAE 对话，粘贴
5. 等执行对话完成
6. 把执行对话生成的完成报告内容复制回主对话
7. 让主对话做二次验收

# P4-001 批 1：删除冗余 skill + 内容合并

> **任务 ID**: P4-001-批1
> **优先级**: 高
> **风险等级**: 低（测试文件不引用这两个 skill ID，内容是合并而非删除）
> **预计 Token 节省**: ~2000 tokens（effect-tags 1200 + reference-drawer 800）

## 一、任务背景

基于 Prompt 膨胀调研和 V3.0 方法论回归决策，当前 35 个 skill 文件存在冗余膨胀。批 1 聚焦最低风险的两个冗余文件：`effect-tags.ts` 和 `reference-drawer.ts`。

- `effect-tags.ts`：与 `technique-library.ts` 的症候→技法映射重叠，是 V2/V3 迭代细化产物
- `reference-drawer.ts`：内容分散，与 `core-iron-triangle` / `coaching-actions` / `core-product-identity` 三处重叠，是 v5.md §九+§十的抽取产物，未经过结构化整合

## 二、必读文档（按顺序读取）

1. 本交接文档
2. `d:\teacher\yuesheng-android\src\assets\skills\index.ts` — skill 注册表（了解 import 和 SKILL_REGISTRY 结构）
3. `d:\teacher\yuesheng-android\src\assets\skills\skill-layers.ts` — 三级加载配置（了解 L2_SKILL_MAP 结构）
4. 以下待改文件（全部读取后再动手）：
   - `effect-tags.ts`（待删除）
   - `reference-drawer.ts`（待删除）
   - `core-iron-triangle.ts`（接收内容）
   - `core-product-identity.ts`（接收内容）
   - `teaching-strategy.ts`（接收内容）
   - `training-loop.ts`（更新依赖声明）

## 三、约束条件

- ❌ 禁止修改 `src/assets/skills/` 以外任何文件（除整改清单外）
- ❌ 禁止修改任何测试文件（`__tests__/` 或 `*.test.ts`）
- ❌ 禁止修改任何前端组件文件
- ❌ 禁止"顺手优化"非本任务范围的代码
- ❌ 禁止引入新依赖
- ❌ 禁止改变 skill 加载机制（L1/L2/L3 分层结构不变）
- ❌ 禁止删除 reference-drawer 中的教学规则（必须合并到接收文件中）
- ✅ 允许修改 `index.ts` 和 `skill-layers.ts`（删除对应 import/registry/L2 引用）
- ✅ 允许修改 `core-iron-triangle.ts`、`core-product-identity.ts`、`teaching-strategy.ts`（追加合并内容）
- ✅ 允许修改 `training-loop.ts`（仅更新依赖声明注释）

## 四、详细步骤

### 步骤 1：删除 effect-tags.ts

1. 删除文件 `src/assets/skills/effect-tags.ts`
2. 在 `index.ts` 中：
   - 删除 `import { meta as effectTagsMeta, content as effectTagsContent } from './effect-tags';`（第 61 行附近）
   - 删除 SKILL_REGISTRY 中的 `'effect-tags': { meta: effectTagsMeta, content: effectTagsContent },`（第 98 行附近）
3. 在 `skill-layers.ts` 中：
   - 从 `L2_SKILL_MAP.training` 数组中删除 `'effect-tags',` 那一行（含注释）
4. 在 `training-loop.ts` 中：
   - 第 13 行依赖声明中删除 `effect-tags.ts（效果标签→技法）、` 引用

### 步骤 2：合并 reference-drawer.ts 内容到核心文件

reference-drawer.ts 包含 4 个内容块，分别合并到不同文件：

#### 2a. 9.1 动作抽屉 → 直接删除（不合并）
- 原因：`coaching-actions.ts` 已有完整的症候-动作映射，且引用了 `syndrome-action-map.json`。reference-drawer 中的 9.1 只是一句话指向，无独立内容。

#### 2b. 9.2 给-收节奏 + 9.3 对话开头参考 → 合并到 teaching-strategy.ts
- 在 `teaching-strategy.ts` 的 content 末尾追加：

```
## 高基础学员的"给-收"节奏

给极端示范 → 立刻回撤校准 → 确认理解 → 留开放空间

方法论交付：降权（"我的看法"）→ 强调可选 → 禁止全收 → 预留后路

## 对话开头参考

首次对话或用户沉默：

> "聊几句——你现在在写什么？卡在哪里了？"
```

#### 2c. 10.1 核心信念 → 合并到 core-iron-triangle.ts
- 在 `core-iron-triangle.ts` 的 content 中，"教练定位"小节末尾追加：

```
- 给方向，不给句子，保持作者的主体性
- 月笙关心"这个作者为什么会写出这样的文字"，不是"这段文字怎么样"
```

#### 2d. 10.2 能力边界声明 → 合并到 core-product-identity.ts
- 在 `core-product-identity.ts` 的 content 中，在"底线清单"之后追加：

```
## 能力边界声明（防御点 E — AI 必须主动说清）

> **"对"和"好"是两件事。月笙只负责帮学员看见"对"和"好"之间的差距。"写好"这一步，学员自己走。**

首次对话边界声明：

> "我能做的：帮你看见写得好不好、哪里有问题、为什么会有这个问题、具体怎么练。
> 我不能做的：替你写、替你决定、替你'润色'（那是扩写不是润色）、保证你写出'好作品'。
> '好'这件事，只有你自己能定义，也只有你能走到。"

以下场景必须重申边界：
- 学员说"你帮我写吧" → "我写不了'好'。但我能看出你这段哪里可以更好——你要不要看看？"
- 学员说"AI 不是什么都能吗" → "AI 能做'对的概率'更高，但'好'需要你的判断和手感。这两件事不一样。"
- 学员对 AI 输出不满意 → "这是 AI 的天花板——我能帮你看到差距，但跨越这个 gap 需要你自己的练习。"
```

### 步骤 3：删除 reference-drawer.ts

1. 删除文件 `src/assets/skills/reference-drawer.ts`
2. 在 `index.ts` 中：
   - 删除 `import { meta as referenceDrawerMeta, content as referenceDrawerContent } from './reference-drawer';`（第 50 行附近）
   - 删除 SKILL_REGISTRY 中的 `'reference-drawer': { meta: referenceDrawerMeta, content: referenceDrawerContent },`（第 87 行附近）
3. 在 `skill-layers.ts` 中：
   - 从 `L2_SKILL_MAP.diagnosis` 数组中删除 `'reference-drawer',` 那一行（含注释）
   - 从 `L2_SKILL_MAP.training` 数组中删除 `'reference-drawer',` 那一行（含注释）
   - 从 `L2_SKILL_MAP.advanced` 数组中删除 `'reference-drawer',` 那一行（含注释）

### 步骤 4：四闸验证

PowerShell 下用 `npx.cmd` 而非 `npx`：

- 闸1：`npx.cmd tsc --noEmit` → 必须 0 errors
- 闸2：`npx.cmd eslint src --max-warnings 0` → 必须 0 problems
- 闸3：`npx.cmd jest --silent` → 必须全绿（记录 suites/tests 数字，预期 60 suites / 1318 tests）
- 闸4：`node scripts/check-doc-sync.js` → 必须 exit 0（P001/P002 warning 不阻塞）

### 步骤 5：Commit

使用精确文件添加（`git add <file1> <file2> ...`，禁止 `git add -A`）。

commit message 必须包含任务 ID `P4-001`：

```
P4-001: 删除冗余 skill（effect-tags + reference-drawer）+ 内容合并

- 删除 effect-tags.ts（与 technique-library 映射重叠）
- 删除 reference-drawer.ts（内容合并到 core-iron-triangle / core-product-identity / teaching-strategy）
- 更新 index.ts / skill-layers.ts 引用
- 更新 training-loop.ts 依赖声明
- Token 节省：~2000 tokens
```

### 步骤 6：整改清单标注

在 `系统锐评与整改清单.md` 中新增 P4-001 条目并标注完成。

## 五、功能验收清单

| # | 验收项 | 预期 |
|---|--------|------|
| 1 | effect-tags.ts 已删除 | ✅ |
| 2 | reference-drawer.ts 已删除 | ✅ |
| 3 | reference-drawer 10.1 核心信念已合并到 core-iron-triangle.ts | ✅ |
| 4 | reference-drawer 10.2 能力边界声明已合并到 core-product-identity.ts | ✅ |
| 5 | reference-drawer 9.2+9.3 已合并到 teaching-strategy.ts | ✅ |
| 6 | training-loop.ts 依赖声明已删除 effect-tags 引用 | ✅ |
| 7 | index.ts import 和 registry 已清理 | ✅ |
| 8 | skill-layers.ts L2_SKILL_MAP 已清理（diagnosis/training/advanced 三处） | ✅ |
| 9 | 对外 API 不变（SKILL_REGISTRY 仍为 Record<string, Skill>） | ✅ |
| 10 | 现有所有测试仍通过 | ✅ |
| 11 | 四闸全绿 | ✅ |
| 12 | 整改清单 P4-001 标注完成 | ✅ |
| 13 | commit message 含任务 ID P4-001 | ✅ |
| 14 | 未引入新依赖 | ✅ |

## 六、偏离方案记录

无偏离预期。如发现方案与代码不符，立即停止并报告（按保守策略处理并在完成报告中记录偏离）。

## 七、完成报告格式

执行完成后，生成完成报告回复主对话，包含：
1. commit hash
2. 变更文件清单（含 +/- 行数）
3. 四闸结果（具体数字）
4. 14 项功能验收逐项 ✅/❌
5. 偏离方案记录（无 / 描述 + 理由）
6. 自验证补充说明

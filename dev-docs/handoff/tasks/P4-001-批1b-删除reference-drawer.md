# P4-001 批 1b：删除冗余 skill reference-drawer + 内容合并 + 测试更新

> **任务 ID**: P4-001b
> **优先级**: 高
> **风险等级**: 中（需修改测试文件，但修改是正当的——skill 确实被删了）
> **预计 Token 节省**: ~800 tokens

## 一、任务背景

批 1a 已完成（effect-tags 已删除，commit e7e6d80）。批 1b 处理 reference-drawer：

- `reference-drawer.ts` 内容分散，与 core-iron-triangle / coaching-actions / core-product-identity 三处重叠
- 测试文件 `verify-skill-load.test.ts:35` 通过中文标题"参考抽屉"引用了该 skill
- 验证脚本 `verify-skill-load.ts` 的 EXPECTED 数组硬编码了 reference-drawer（P2/P3/P4 共 9 处）

## 二、必读文档（按顺序读取）

1. 本交接文档
2. `d:\teacher\yuesheng-android\src\assets\skills\index.ts`
3. `d:\teacher\yuesheng-android\src\assets\skills\skill-layers.ts`
4. 以下待改文件（全部读取后再动手）：
   - `reference-drawer.ts`（待删除）
   - `core-iron-triangle.ts`（接收内容）
   - `core-product-identity.ts`（接收内容）
   - `teaching-strategy.ts`（接收内容）
   - `scripts/verify-skill-load.test.ts`（更新测试断言）
   - `scripts/verify-skill-load.ts`（更新 EXPECTED 数组）

## 三、约束条件

- ❌ 禁止修改 `src/assets/skills/` 或 `scripts/` 以外任何文件（除整改清单外）
- ❌ 禁止修改任何前端组件文件
- ❌ 禁止"顺手优化"非本任务范围的代码
- ❌ 禁止引入新依赖
- ❌ 禁止改变 skill 加载机制（L1/L2/L3 分层结构不变）
- ❌ 禁止删除 reference-drawer 中的教学规则（必须合并到接收文件中）
- ✅ **授权修改** `scripts/verify-skill-load.test.ts`（删除"参考抽屉"断言）
- ✅ **授权修改** `scripts/verify-skill-load.ts`（删除 EXPECTED 数组中的 reference-drawer）
- ✅ 允许修改 `index.ts` 和 `skill-layers.ts`
- ✅ 允许修改 `core-iron-triangle.ts`、`core-product-identity.ts`、`teaching-strategy.ts`

## 四、详细步骤

### 步骤 1：合并 reference-drawer.ts 内容到核心文件

#### 1a. 9.1 动作抽屉 → 直接删除（不合并）
原因：coaching-actions.ts 已有完整的症候-动作映射。reference-drawer 中的 9.1 只是一句话指向，无独立内容。

#### 1b. 9.2 给-收节奏 + 9.3 对话开头参考 → 合并到 teaching-strategy.ts
在 `teaching-strategy.ts` 的 content 末尾追加：

```

## 高基础学员的"给-收"节奏

给极端示范 → 立刻回撤校准 → 确认理解 → 留开放空间

方法论交付：降权（"我的看法"）→ 强调可选 → 禁止全收 → 预留后路

## 对话开头参考

首次对话或用户沉默：

> "聊几句——你现在在写什么？卡在哪里了？"
```

#### 1c. 10.1 核心信念 → 合并到 core-iron-triangle.ts
在 `core-iron-triangle.ts` 的 content 中，"教练定位"小节的 `- 帮用户看清问题，让用户自己解决` 之后追加：

```
- 给方向，不给句子，保持作者的主体性
- 月笙关心"这个作者为什么会写出这样的文字"，不是"这段文字怎么样"
```

#### 1d. 10.2 能力边界声明 → 合并到 core-product-identity.ts
在 `core-product-identity.ts` 的 content 中，在"底线清单"之后追加：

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

### 步骤 2：删除 reference-drawer.ts + 清理引用

1. 删除文件 `src/assets/skills/reference-drawer.ts`
2. 在 `index.ts` 中：
   - 删除 `import { meta as referenceDrawerMeta, content as referenceDrawerContent } from './reference-drawer';`
   - 删除 SKILL_REGISTRY 中的 `'reference-drawer': { meta: referenceDrawerMeta, content: referenceDrawerContent },`
3. 在 `skill-layers.ts` 中：
   - 从 `L2_SKILL_MAP.diagnosis` 数组中删除 `'reference-drawer',` 那一行（含注释 `// ~800 tokens`）
   - 从 `L2_SKILL_MAP.training` 数组中删除 `'reference-drawer',` 那一行（含注释 `// ~800 tokens`）
   - 从 `L2_SKILL_MAP.advanced` 数组中删除 `'reference-drawer',` 那一行（含注释 `// ~800 tokens`）

### 步骤 3：更新测试文件

#### 3a. `scripts/verify-skill-load.test.ts`
删除第 35 行：
```typescript
      expect(prompt).toMatch(/# SKILL: 参考抽屉/i);
```

#### 3b. `scripts/verify-skill-load.ts`
在 EXPECTED 数组中，从 P2_PRACTICE_LOOP、P3_TRAINING、P4_REVIEW 的每个态度数组中删除 `'reference-drawer'`。共 9 处（3 阶段 × 3 态度）。

具体位置（删除每个数组中的 `'reference-drawer',`）：
- 第 66 行：P2 doubao 数组
- 第 67 行：P2 yuesheng 数组
- 第 68 行：P2 sensei 数组
- 第 71 行：P3 doubao 数组
- 第 72 行：P3 yuesheng 数组
- 第 73 行：P3 sensei 数组
- 第 76 行：P4 doubao 数组
- 第 77 行：P4 yuesheng 数组
- 第 78 行：P4 sensei 数组

### 步骤 4：四闸验证

PowerShell 下用 `npx.cmd`：
- 闸1：`npx.cmd tsc --noEmit` → 必须 0 errors
- 闸2：`npx.cmd eslint src --max-warnings 0` → 必须 0 problems
- 闸3：`npx.cmd jest --silent` → 必须全绿（预期 60 suites / 1318 tests）
- 闸4：`node scripts/check-doc-sync.js` → 必须 exit 0

### 步骤 5：Commit

使用精确文件添加。commit message 含 `P4-001b`：

```
P4-001b: 删除冗余 skill reference-drawer + 内容合并 + 测试更新

- 删除 reference-drawer.ts（内容合并到 core-iron-triangle / core-product-identity / teaching-strategy）
- 更新 index.ts / skill-layers.ts 引用
- 更新 verify-skill-load.test.ts（删除"参考抽屉"断言）
- 更新 verify-skill-load.ts（删除 EXPECTED 数组中 9 处 reference-drawer）
- Token 节省：~800 tokens
```

### 步骤 6：整改清单标注

在 `系统锐评与整改清单.md` 中将 P4-001b 标注为完成。

## 五、功能验收清单

| # | 验收项 | 预期 |
|---|--------|------|
| 1 | reference-drawer.ts 已删除 | ✅ |
| 2 | 10.1 核心信念已合并到 core-iron-triangle.ts | ✅ |
| 3 | 10.2 能力边界声明已合并到 core-product-identity.ts | ✅ |
| 4 | 9.2+9.3 已合并到 teaching-strategy.ts | ✅ |
| 5 | index.ts import 和 registry 已清理 | ✅ |
| 6 | skill-layers.ts L2_SKILL_MAP 已清理（diagnosis/training/advanced 三处） | ✅ |
| 7 | verify-skill-load.test.ts 第 35 行断言已删除 | ✅ |
| 8 | verify-skill-load.ts EXPECTED 数组 9 处 reference-drawer 已删除 | ✅ |
| 9 | 对外 API 不变（SKILL_REGISTRY 仍为 Record<string, Skill>） | ✅ |
| 10 | 现有所有测试仍通过 | ✅ |
| 11 | 四闸全绿 | ✅ |
| 12 | 整改清单 P4-001b 标注完成 | ✅ |
| 13 | commit message 含任务 ID P4-001b | ✅ |
| 14 | 未引入新依赖 | ✅ |

## 六、偏离方案记录

无偏离预期。如发现方案与代码不符，立即停止并报告。

## 七、完成报告格式

执行完成后，生成完成报告回复主对话，包含：
1. commit hash
2. 变更文件清单（含 +/- 行数）
3. 四闸结果（具体数字）
4. 14 项功能验收逐项 ✅/❌
5. 偏离方案记录（无 / 描述 + 理由）
6. 自验证补充说明

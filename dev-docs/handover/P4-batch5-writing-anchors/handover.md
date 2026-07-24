# P4 批 5 执行交接文档：写作认知锚点

> 任务 ID: P4-005
> 创建时间: 2026-07-22
> 来源: 主对话批 5 设计草案 + 调研报告 §4.3 + §6.8
> 性质: 纯加法（新建 1 个 skill + 注册到 L1），不删除/不修改现有症候定义

---

## 一、任务目标

在 L1 常驻层新增 `writing-anchors` skill（约 450 tokens），作为"好写作"的认知锚点 + 教学姿态定位 + 干预时机规则。

**核心设计意图**：
1. 把症候定义从"诊断标准"降级为"参考认知"（为批 6 精简铺路）
2. 直接回应"详略得当"担忧——明确写"次要人物的正常描写不应识别为问题"
3. 释放 AI 判断权——surface 层自行判断，structural/fatal 层用硬信号 + 追问
4. 测试 AI 在"加认知锚点但不加规则"情况下的诊断灵活度

---

## 二、文件清单（严格限定，不得超范围）

### 新建文件（1 个）

**`src/assets/skills/writing-anchors.ts`**

完整内容如下（逐字使用，不得修改）：

```typescript
import type { SkillMeta } from './index';

export const meta: SkillMeta = {
  id: 'writing-anchors',
  group: 'core',
  estimatedTokens: 450,
  tokenPriority: 9,
  loadWhen: { phases: ['P0_ENGAGE', 'P1_WORLD', 'P2_PRACTICE_LOOP', 'P3_TRAINING', 'P4_REVIEW'], attitudes: ['doubao', 'yuesheng', 'sensei'] },
};

export const content = `# SKILL: 写作认知锚点

> 来源: P4 批 5 新增（调研报告 §4.3 + §6.8）
> 定位: 认知参考，非诊断标准

## 一、好写作锚点

以下锚点是"好写作"的认知方向，供判断时参考。不是必须逐条检查的清单——
用你的判断力识别问题，识别后用症候 ID 到参考库取教学资源。

### 硬锚点（可自行检测的信号）
- 视角契约：每场景有明确的感知者；无全知越界（"大家都…"句式需警觉）
- 冲突密度：主角有"想要但得不到"；连续无冲突不超过 3 章
- 信息投喂：设定嵌在场景/对话中，非说明书式陈述
- 情绪具象：情绪词后有具体神态/动作，不只贴标签

### 软锚点（需引导追问的维度）
- 核心矛盾：世界观有不可调和的冲突 + 迫使共存的限制
- 角色动机：主要角色有立场 + 底线 + 核心欲望
- 悬念链：核心悬念贯穿；章末有钩子；揭晓后有新悬念
- 因果链：每个情节点可追溯到核心冲突

## 二、教学姿态

- 症候定义是参考认知，不是诊断教条。你凭自身能力识别写作问题，
  识别后用症候 ID 到参考库取教学资源
- surface 层问题（情绪标签/语言堆砌/句式单一等）可自行判断，无需对照定义
- structural/fatal 层问题（视角/信息/角色/节奏）误判代价高，优先用硬信号佐证，
  涉及作者意图时用追问替代判定
- 次要人物的正常描写（如"开心地说"）不应识别为问题——
  问题在于"是否全程只有标签"，不在于"是否用了标签"

## 三、干预时机

1. fatal（角色动机缺失）> structural（视角/信息/节奏）> surface（情绪/语言/句式）
2. 单次只反馈优先级最高的 1 个问题
3. 学员主动提问 > 系统诊断触发——学员问什么先答什么
4. 结构层问题先反思再建议；描写层问题可直接示范
`;
```

### 修改文件（3 个）

#### 1. `src/assets/skills/skill-layers.ts`

**改动位置 1**: `L1_SKILL_IDS` 数组（约第 26-35 行）

当前内容：
```typescript
export const L1_SKILL_IDS = [
  'core-iron-triangle',       // ~650 tokens
  'core-product-identity',    // ~500 tokens
  'teaching-strategy',        // ~3000 tokens
  'phase-mapper',             // ~1200 tokens
  'scenario-rules',           // ~2500 tokens
  'validation-rules',         // ~1500 tokens
  'teaching-modes',           // ~2200 tokens
  // + attitude-* (+~500 tokens) → 总计 ~12000
] as const;
```

改为：
```typescript
export const L1_SKILL_IDS = [
  'core-iron-triangle',       // ~650 tokens
  'core-product-identity',    // ~500 tokens
  'writing-anchors',          // ~450 tokens (P4 批 5 新增)
  'teaching-strategy',        // ~3000 tokens
  'phase-mapper',             // ~1200 tokens
  'scenario-rules',           // ~2500 tokens
  'validation-rules',         // ~1500 tokens
  'teaching-modes',           // ~2200 tokens
  // + attitude-* (+~500 tokens) → 总计 ~12450
] as const;
```

**注意**：位置放在 `core-product-identity` 之后、`teaching-strategy` 之前（紧跟核心身份层，符合"认知底座"定位）。

#### 2. `src/assets/skills/index.ts`

**改动位置 1**: import 区（约第 36-68 行，在 `core-product-identity` import 后添加一行）

在 `import { meta as coreProductIdentityMeta, content as coreProductIdentityContent } from './core-product-identity';` 这一行之后，添加：

```typescript
import { meta as writingAnchorsMeta, content as writingAnchorsContent } from './writing-anchors';
```

**改动位置 2**: SKILL_REGISTRY 对象（约第 70-104 行）

在 `'core-product-identity': { meta: coreProductIdentityMeta, content: coreProductIdentityContent },` 这一行之后，添加：

```typescript
  'writing-anchors': { meta: writingAnchorsMeta, content: writingAnchorsContent },
```

#### 3. `scripts/verify-skill-load.ts`

**改动位置 1**: EXPECTED 对象（约第 54-80 行）

需要在所有 5 个 phase × 3 个 attitude = 15 个数组中，在 `'core-product-identity'` 之后插入 `'writing-anchors'`。

例（P0_ENGAGE.doubao）：
```typescript
// 改前
doubao: ['core-iron-triangle', 'core-product-identity', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao'],
// 改后
doubao: ['core-iron-triangle', 'core-product-identity', 'writing-anchors', 'teaching-strategy', 'scenario-rules', 'validation-rules', 'attitude-doubao'],
```

**共 15 处修改**，每处都在 `'core-product-identity'` 后插入 `'writing-anchors'`。

**改动位置 2**: L1 skill 数量断言（约第 145-152 行）

```typescript
// 改前
const expectedL1Count = 7;
// 改后
const expectedL1Count = 8;
```

**注意**：`verify-skill-load.test.ts`（Jest 测试文件）不需要修改——它用 `expect(prompt).toMatch(/# SKILL: 铁三角/i)` 等正则匹配，新增 skill 不会破坏现有断言（现有断言都是"包含 X"和"不包含 Y"，新 skill 不在任何"不包含"列表中）。

---

## 三、验收标准（逐项验证）

### 3.1 四闸验证

| 闸 | 命令 | 预期 |
|----|------|------|
| 闸1 tsc | `npx.cmd tsc --noEmit` | 0 errors |
| 闸2 ESLint | `npx.cmd eslint src/assets/skills/writing-anchors.ts src/assets/skills/skill-layers.ts src/assets/skills/index.ts scripts/verify-skill-load.ts` | 0 problems |
| 闸3 Jest | `npx.cmd jest scripts/verify-skill-load.test.ts` | 全绿 |
| 闸3+ 装载脚本 | `npx.cmd tsx scripts/verify-skill-load.ts` | ALL CHECKS PASSED ✓ |
| 闸4 文档同步 | 检查本交接文档与实际改动一致 | 一致 |

### 3.2 真源对照

- [ ] `writing-anchors.ts` 内容与本交接文档"二、文件清单"中的内容逐字一致
- [ ] `L1_SKILL_IDS` 中 `'writing-anchors'` 位置在 `'core-product-identity'` 之后
- [ ] `SKILL_REGISTRY` 中 `'writing-anchors'` key 存在
- [ ] `verify-skill-load.ts` 中 EXPECTED 的 15 个数组都插入了 `'writing-anchors'`
- [ ] `expectedL1Count` 从 7 改为 8
- [ ] `verify-skill-load.test.ts` 未被修改

### 3.3 行为验证

- [ ] `buildSystemPromptV2({ phase: 'P0_ENGAGE', attitude: 'doubao' })` 返回的 prompt 中包含 `# SKILL: 写作认知锚点`
- [ ] 该 skill 在所有 5 个 phase × 3 个 attitude = 15 种组合下都加载（L1 常驻）
- [ ] V2 三级加载烟雾测试通过

### 3.4 不变项验证

- [ ] 现有所有 skill 文件内容未被修改（git diff 只显示 4 个文件的改动）
- [ ] 现有症候定义（syndrome-diagnosis.ts）未被修改
- [ ] 现有教学动作库（coaching-actions.ts）未被修改

---

## 四、执行约束

1. **严格限定文件清单**：只改 4 个文件（新建 1 + 修改 3），不得"顺手优化"
2. **不得修改 verify-skill-load.test.ts**：现有 Jest 断言不会因新增 skill 失败
3. **不得修改现有 skill 内容**：本批是纯加法
4. **content 字符串逐字使用**：交接文档中的 content 字符串是最终内容，不得"优化"措辞
5. **提交规范**：commit message 必须包含 `P4-005` 标识

---

## 五、提交规范

```
git add src/assets/skills/writing-anchors.ts src/assets/skills/skill-layers.ts src/assets/skills/index.ts scripts/verify-skill-load.ts

git commit -m "P4-005 新增写作认知锚点 skill (L1 常驻层)

- 新增 writing-anchors.ts (~450 tokens): 好写作锚点 + 教学姿态 + 干预时机
- 注册到 L1_SKILL_IDS (L1 总数 7→8)
- 更新 verify-skill-load.ts EXPECTED (15 处插入 + L1 count 7→8)
- 纯加法，不修改现有症候/技法定义
- 为批 6 (syndrome-diagnosis 精简) 铺路：定位症候定义为'参考认知'

来源: 调研报告 §4.3 + §6.8 (Khanmigo/Mr.Ranedeer/Sudowrite 启示)"
```

---

## 六、风险与回滚

**风险等级**：低
- 纯加法，不删不改现有内容
- 新 skill 在 L1 常驻层，token 增量仅 ~450
- 测试影响极小（仅 verify-skill-load.ts 需更新 EXPECTED）

**回滚方案**：
```bash
git revert <commit-hash>
```
单 commit 回滚即可恢复原状。

---

## 七、完成报告要求

执行对话完成后需生成报告，包含：
1. 实际改动的文件清单 + 行数变化
2. 四闸验证结果（每闸的实际输出）
3. 真源对照逐项确认
4. commit hash
5. 偏离记录（如有）

---

> 本交接文档为执行依据，执行对话严格按此文档操作，不得超范围。

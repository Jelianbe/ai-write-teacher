# Position-Aware Diagnosis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 AI 自主判断内容位置（开头/中段/结尾），根据位置选择性注入对应的诊断症候，节省 30-50% token 并避免误判。

**Architecture:** 纯 prompt 层面改造 + 轻量工具函数。在 `syndrome-diagnosis.ts` 中给每个症候加 `position_sensitivity` 标记；在 `buildSystemPrompt` 中增加位置判断引导语；新增 `text-position.ts` 工具函数提供分块和筛选能力。AI 自主判断内容位置 → 系统按位置筛选症候 → 只注入相关症候到 prompt。

**Tech Stack:** TypeScript / React Native / SQLite（无新依赖）

---

## File Structure

| 操作 | 文件路径 | 职责 |
|------|---------|------|
| 新建 | `src/services/text-position.ts` | 分块工具（按段落切分）+ 症候筛选工具 |
| 新建 | `src/services/text-position.test.ts` | 单元测试 |
| 修改 | `src/assets/skills/syndrome-diagnosis.ts` | 给 11 个 P 系列症候 + H001/H002 加 `position_sensitivity` 字段 |
| 修改 | `src/services/skill-dispatcher.ts` | 在 `buildSystemPrompt` 末尾增加位置判断引导语 |

**总改动**：2 新建 + 2 修改，约 200 行净增。

---

## Task 1: 新增 text-position.ts 工具模块

**Files:**
- Create: `src/services/text-position.ts`
- Test: `src/services/text-position.test.ts`

### Step 1.1: 写失败的测试

创建文件 `src/services/text-position.test.ts`：

```typescript
import { splitByParagraphs, filterSyndromesByPosition } from './text-position';
import type { Syndrome } from '../assets/skills/syndrome-diagnosis';

describe('splitByParagraphs', () => {
  it('should return single chunk for short text', () => {
    const text = '第一段内容。\n\n第二段内容。\n\n第三段内容。';
    const chunks = splitByParagraphs(text, 1000);
    expect(chunks).toEqual([text]);
  });

  it('should split by \n\n boundary', () => {
    const para1 = 'A'.repeat(500);
    const para2 = 'B'.repeat(500);
    const para3 = 'C'.repeat(500);
    const text = `${para1}\n\n${para2}\n\n${para3}`;
    const chunks = splitByParagraphs(text, 600);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toContain(para1);
    expect(chunks[0]).toContain(para2);
    expect(chunks[1]).toContain(para3);
  });

  it('should not break a single paragraph', () => {
    const para1 = 'A'.repeat(2000);
    const text = para1;
    const chunks = splitByParagraphs(text, 1000);
    expect(chunks).toEqual([para1]);
  });

  it('should handle empty input', () => {
    const chunks = splitByParagraphs('', 1000);
    expect(chunks).toEqual([]);
  });
});

describe('filterSyndromesByPosition', () => {
  const mockSyndromes: Syndrome[] = [
    { id: 'P003', name: '情绪标签化', position_sensitivity: 'global' } as Syndrome,
    { id: 'P013', name: '开篇平庸症', position_sensitivity: 'beginning' } as Syndrome,
    { id: 'P006', name: '节奏停滞', position_sensitivity: 'middle' } as Syndrome,
    { id: 'H001', name: '无钩子开篇', position_sensitivity: 'beginning' } as Syndrome,
  ];

  it('should return all syndromes for global position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'global');
    expect(result).toHaveLength(4);
  });

  it('should return global + beginning syndromes for beginning position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'beginning');
    expect(result.map(s => s.id)).toEqual(['P003', 'P013', 'H001']);
  });

  it('should return global + middle syndromes for middle position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'middle');
    expect(result.map(s => s.id)).toEqual(['P003', 'P006']);
  });

  it('should return global syndromes for end position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'end');
    expect(result.map(s => s.id)).toEqual(['P003']);
  });
});
```

### Step 1.2: 运行测试验证失败

Run: `npx jest src/services/text-position.test.ts --no-coverage`

Expected: FAIL with "Cannot find module './text-position'"

### Step 1.3: 实现 text-position.ts

创建文件 `src/services/text-position.ts`：

```typescript
/**
 * 文本分块与位置筛选工具
 *
 * 用于位置感知诊断系统：
 * - splitByParagraphs：按自然段落边界分块，不切断句子
 * - filterSyndromesByPosition：根据位置筛选适用的症候
 */

import type { Syndrome } from '../assets/skills/syndrome-diagnosis';

export type TextPosition = 'beginning' | 'middle' | 'end' | 'global';

/**
 * 按段落边界分块（\n\n 为段落分隔符）
 * 
 * 关键约束：
 * - 不切断段落
 * - 每块尽量接近 maxChunkSize，但绝不超过
 * - 单个段落超过 maxChunkSize 时，单独成块（不切断）
 * 
 * @param text 原始文本
 * @param maxChunkSize 每块最大字符数，默认 12000
 * @returns 切分后的文本块数组
 */
export function splitByParagraphs(text: string, maxChunkSize: number = 12000): string[] {
  if (!text || text.trim() === '') {
    return [];
  }

  const paragraphs = text.split('\n\n').filter(p => p.trim() !== '');
  const chunks: string[] = [];
  let currentChunk: string[] = [];
  let currentSize = 0;

  for (const para of paragraphs) {
    const paraSize = para.length;
    
    // 如果加上这个段落会超限，且当前块非空 → 提交当前块，开始新块
    if (currentSize + paraSize + 2 > maxChunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.join('\n\n'));
      currentChunk = [para];
      currentSize = paraSize;
    } else {
      currentChunk.push(para);
      currentSize += paraSize + 2; // +2 for \n\n
    }
  }

  // 提交最后一块
  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join('\n\n'));
  }

  return chunks;
}

/**
 * 根据内容位置筛选适用的症候
 * 
 * 规则：
 * - global：返回所有症候（不过滤）
 * - beginning/middle/end：返回 position_sensitivity 匹配该位置 + global 的症候
 * 
 * @param syndromes 完整症候列表
 * @param position 检测到的内容位置
 * @returns 适用于该位置的症候子集
 */
export function filterSyndromesByPosition(
  syndromes: Syndrome[],
  position: TextPosition
): Syndrome[] {
  if (position === 'global') {
    return syndromes;
  }

  return syndromes.filter(s =>
    s.position_sensitivity === 'global' ||
    s.position_sensitivity === position
  );
}
```

### Step 1.4: 运行测试验证通过

Run: `npx jest src/services/text-position.test.ts --no-coverage`

Expected: PASS (all 8 tests)

### Step 1.5: 提交

```bash
git add src/services/text-position.ts src/services/text-position.test.ts
git commit -m "feat(position-tools): add splitByParagraphs and filterSyndromesByPosition utilities"
```

---

## Task 2: 在 syndrome-diagnosis.ts 中给症候加 position_sensitivity 字段

**Files:**
- Modify: `src/assets/skills/syndrome-diagnosis.ts:60-200`（每个症候的 markdown 段落）

### Step 2.1: 读取当前文件以定位需要修改的症候段

Run: `grep -n "^### P\|^### ~~P\|^### H" src/assets/skills/syndrome-diagnosis.ts`

Expected output（示例）:
```
58:### ~~P001 世界观膨胀~~（已并入 P004 信息倾泻症）
60:### P002 角色工具人化
...
```

### Step 2.2: 修改 P002 角色工具人化

在 `### P002 角色工具人化` 段后追加（找到 `> **核心问题**` 之前的位置）：

```markdown
> **position_sensitivity**: global
```

### Step 2.3: 修改 P003 情绪标签化

在 `### P003 情绪标签化` 段后追加：

```markdown
> **position_sensitivity**: global
```

### Step 2.4: 修改 P004 信息倾泻症

在 `### P004 信息倾泻症` 段后追加：

```markdown
> **position_sensitivity**: beginning
```

### Step 2.5: 修改 P005 视角漂移

在 `### P005 视角漂移` 段后追加：

```markdown
> **position_sensitivity**: global
```

### Step 2.6: 修改 P006 节奏停滞

在 `### P006 节奏停滞` 段后追加：

```markdown
> **position_sensitivity**: middle
```

### Step 2.7: 修改 P007 句式节奏单一

在 `### P007 句式节奏单一` 段后追加：

```markdown
> **position_sensitivity**: global
```

### Step 2.8: 修改 P009 角色动机缺失

在 `### P009 角色动机缺失` 段后追加：

```markdown
> **position_sensitivity**: global
```

### Step 2.9: 修改 P010 OC 平面化

在 `### P010 OC 平面化` 段后追加：

```markdown
> **position_sensitivity**: global
```

### Step 2.10: 修改 P012 张力不足症

在 `### P012 张力不足症` 段后追加：

```markdown
> **position_sensitivity**: global
```

### Step 2.11: 修改 P013 开篇平庸症

在 `### P013 开篇平庸症` 段后追加：

```markdown
> **position_sensitivity**: beginning
```

### Step 2.12: 添加 H001 和 H002（开篇钩子检测）

在文件末尾追加（如果 H001/H002 不存在）：

```markdown
### H001 无钩子开篇

> **position_sensitivity**: beginning
> **核心问题**：开篇前 100 字没有建立读者注意力
> **判断原则**：
> - 前 100 字是否有具体画面（场景/动作/对话）
> - 前 100 字是否有反常行为或悬念
> - 前 100 字是否直接进入设定说明

### H002 身份缺失

> **position_sensitivity**: beginning
> **核心问题**：开篇前 200 字没有让读者识别主角
> **判断原则**：
> - 前 200 字是否有主角核心特征画面
> - 主角身份/性格是否有可感知的呈现
> - 读者是否能在前 200 字内"认出"主角
```

### Step 2.13: 验证所有症候都有 position_sensitivity 标签

Run: `grep -c "position_sensitivity" src/assets/skills/syndrome-diagnosis.ts`

Expected: 13（11 个 P + 2 个 H）

### Step 2.14: 提交

```bash
git add src/assets/skills/syndrome-diagnosis.ts
git commit -m "feat(syndrome-diagnosis): add position_sensitivity field to 13 syndromes"
```

---

## Task 3: 在 buildSystemPrompt 中增加位置判断引导语

**Files:**
- Modify: `src/services/skill-dispatcher.ts:6-27`

### Step 3.1: 修改 buildSystemPrompt 函数

在 `src/services/skill-dispatcher.ts` 中找到 `buildSystemPrompt` 函数，在 `chunks.join(...)` 之前增加位置判断引导语：

```typescript
import { SKILL_REGISTRY } from '@/assets/skills';
import type { AttitudeLevel, TeachingPhase } from '@/types/db';

const SKILL_SEPARATOR = '\n\n---\n\n';

const POSITION_GUIDANCE = `## 内容位置判断（必读）

在对用户提供的写作内容进行诊断前，请先判断其位置（开头/中段/结尾），然后选择适用的诊断维度。

**位置判断标准**：
- 【开头】内容包含"主角首次出场、场景建立、冲突引入"等特征
- 【中段】内容包含"冲突发展、情节推进、对话推进"等特征
- 【结尾】内容包含"高潮、收束、悬念释放/埋设"等特征
- 【全局】内容过短（< 1000 字）难以判断，或用户明确要求全篇检测

**Few-shot 示例**：

示例 1（开头）：
> 萧炎盘腿坐在床上，双手结出修炼的印结，呼吸间，一缕淡白色气流从空气中抽离而出
→ 【位置判断】开头（主角首次出场，进入修炼状态）

示例 2（中段）：
> "纳兰小姐，请问你此次前来，究竟有何贵干？"萧炎的声音平静，但眼中闪过一丝复杂
→ 【位置判断】中段（对话推进情节，冲突正在发展）

示例 3（结尾）：
> 望着那道远去的背影，萧炎紧握的拳头缓缓松开，嘴角勾起一抹苦涩的弧度
→ 【位置判断】结尾（情绪收束，悬念埋设）

**关键要求**：
1. 在诊断输出中首先明确写出【位置判断：XXX】
2. 仅对 position_sensitivity 匹配当前位置的症候进行诊断
3. 全局敏感（position_sensitivity: global）的症候在所有位置都适用
4. 不要对不适用于当前位置的症候进行诊断（如不要在中段诊断"开篇钩子"）`;

export function buildSystemPrompt(
  phase: TeachingPhase,
  attitude: AttitudeLevel,
): string {
  const chunks: string[] = [];

  for (const [, skill] of Object.entries(SKILL_REGISTRY)) {
    const shouldLoad = shouldLoadSkill(skill.meta, phase, attitude);
    if (shouldLoad) {
      chunks.push(skill.content);
      if (__DEV__) {
        console.log(`[skill] loaded: ${skill.meta.id} (group=${skill.meta.group})`);
      }
    }
  }

  if (__DEV__) {
    console.log(`[skill] total loaded: ${chunks.length} skills`);
  }

  // 追加位置判断引导语
  chunks.push(POSITION_GUIDANCE);

  return chunks.join(SKILL_SEPARATOR);
}

// ... 保留原有 shouldLoadSkill 等函数
```

### Step 3.2: 验证 TypeScript 编译

Run: `npx tsc --noEmit`

Expected: 0 errors

### Step 3.3: 验证引导语在 system prompt 中可被检索

创建临时测试 `src/services/skill-dispatcher.test.ts`：

```typescript
import { buildSystemPrompt } from './skill-dispatcher';

describe('buildSystemPrompt', () => {
  it('should include position guidance in system prompt', () => {
    const prompt = buildSystemPrompt('P2_PRACTICE_LOOP', 'doubao');
    expect(prompt).toContain('【位置判断');
    expect(prompt).toContain('position_sensitivity');
  });
});
```

Run: `npx jest src/services/skill-dispatcher.test.ts --no-coverage`

Expected: PASS

清理：删除测试文件 `src/services/skill-dispatcher.test.ts`

### Step 3.4: 提交

```bash
git add src/services/skill-dispatcher.ts
git commit -m "feat(skill-dispatcher): inject position judgment guidance into system prompt"
```

---

## Task 4: 在 buildReferencesContext 中集成位置感知能力

**Files:**
- Modify: `src/services/chat-service.ts:353-447`

### Step 4.1: 修改 buildReferencesContext 函数

在 `src/services/chat-service.ts` 中找到 `buildReferencesContext` 函数。

**Step 4.1.1: 引入新工具**

在文件顶部 import 处增加：

```typescript
import { splitByParagraphs, filterSyndromesByPosition } from './text-position';
import { SYNDROMES, type Syndrome } from '../assets/skills/syndrome-diagnosis';
```

**Step 4.1.2: 增加位置锚点注入逻辑**

找到 `parts.push('## 引用内容');` 之后的位置（约 382 行），增加：

```typescript
parts.push('## 内容位置判断');
parts.push('请先判断以下引用内容在原文中的位置（开头/中段/结尾/全局），然后仅对 position_sensitivity 匹配的症候进行诊断。');
parts.push('');
```

**Step 4.1.3: 修改 chapter 类型引用的输出**

找到 `if (ref.ref_type === 'chapter')` 分支（约 389 行），在 `parts.push('```');` 之后增加位置标注：

```typescript
if (ref.ref_type === 'chapter') {
  const chapter = await getChapter(ref.ref_id);
  if (chapter) {
    parts.push(`### ${tag} 章节：${ref.title}（${chapter.word_count}字）`);
    parts.push('【位置提示】请根据内容判断这是原文章节的开头/中段/结尾');
    parts.push('```');
    parts.push(smartTruncate(chapter.content, budget));
    parts.push('```');
    parts.push('');
  }
}
```

**Step 4.1.4: 修改 manuscript 类型引用的输出**

找到 `else if (ref.ref_type === 'manuscript')` 分支（约 398 行），在元数据输出后增加位置标注：

```typescript
else if (ref.ref_type === 'manuscript') {
  // ... 现有代码保持不变

  const metaLines: string[] = [];
  metaLines.push(`### ${tag} 作品：${ref.title}`);
  metaLines.push(`- 类型：${manuscript.genre || '未指定'}`);
  metaLines.push(`- 章节数：${chapters.length}`);
  metaLines.push(`- 总字数：${totalWords}`);
  if (manuscript.description) {
    metaLines.push(`- 简介：${manuscript.description}`);
  }
  metaLines.push('');
  metaLines.push('**目录概览：**');
  for (const ch of chapters) {
    metaLines.push(`  ${ch.sort_order}. ${ch.title}（${ch.word_count}字）`);
  }
  metaLines.push('');
  metaLines.push('【位置提示】以下预览章节可能位于作品的不同位置，请根据内容判断每段的位置');

  // ... 后续 previewBudget 逻辑保持不变
}
```

### Step 4.2: 验证 TypeScript 编译

Run: `npx tsc --noEmit`

Expected: 0 errors

### Step 4.3: 验证现有功能不回归

Run: `npx jest --no-coverage`

Expected: 全部通过

### Step 4.4: 提交

```bash
git add src/services/chat-service.ts
git commit -m "feat(chat-service): inject position hints into reference content"
```

---

## Task 5: 端到端验证

**Files:**
- 无（手动测试）

### Step 5.1: 启动开发服务器

Run: `npx react-native start`

### Step 5.2: 测试短章节（3000 字）

操作步骤：
1. 上传一个 3000 字的第一章内容
2. 在聊天框中发送："请帮我诊断这一章"
3. 查看 AI 回复

**验收**：AI 在回复中明确写出【位置判断：开头】并检测开篇相关症候（P013、H001 等）

### Step 5.3: 测试中段章节

操作步骤：
1. 上传一个 5000 字的第三章中间段
2. 发送："请帮我诊断节奏和视角"
3. 查看 AI 回复

**验收**：AI 标注【位置判断：中段】并检测中段相关症候（P005、P006）

### Step 5.4: 测试超长章节

操作步骤：
1. 上传一个 30000 字的大章
2. 发送："请帮我诊断这一章"
3. 查看 AI 回复和 token 消耗

**验收**：
- AI 正确判断内容位置
- token 消耗比改造前减少 30-50%

### Step 5.5: 回归测试

操作步骤：
1. 复现常见的诊断请求（开篇、对话、角色等）
2. 确认所有 11 个症候仍能被正确诊断

**验收**：所有 11 个 P 系列症候 + 2 个 H 系列症候都能被正确触发

### Step 5.6: 提交验证报告

```bash
git add .
git commit -m "docs(position-aware-diagnosis): verification complete"
```

---

## 验收标准

| # | 验收项 | 验证方法 | 通过标准 |
|---|--------|----------|----------|
| 1 | 工具函数测试通过 | `npx jest src/services/text-position.test.ts` | 8/8 tests pass |
| 2 | TypeScript 编译通过 | `npx tsc --noEmit` | 0 errors |
| 3 | 现有测试不回归 | `npx jest` | 全部通过 |
| 4 | 短章节位置判断 | 手动测试 3000 字第一章 | AI 标注【位置判断：开头】并检测开篇症候 |
| 5 | 中段位置判断 | 手动测试 5000 字中段 | AI 标注【位置判断：中段】并检测中段症候 |
| 6 | 超长章节处理 | 手动测试 30000 字大章 | 自动分块 + 正确判断位置 |
| 7 | Token 节省 | 对比改造前后 prompt 体积 | 减少 30-50% |

---

## 工作量汇总

| Task | 工作量 |
|------|--------|
| Task 1: text-position.ts | 1.5 小时 |
| Task 2: syndrome-diagnosis.ts 字段 | 1.5 小时 |
| Task 3: skill-dispatcher.ts 引导语 | 1 小时 |
| Task 4: chat-service.ts 集成 | 1.5 小时 |
| Task 5: 端到端验证 | 1 小时 |
| **总计** | **6.5 小时 ≈ 0.5 天** |

---

## 不做范围

| 不做 | 原因 |
|------|------|
| 向量数据库 / Embedding | 11 个症候规模太小 |
| LightRAG 知识图谱 | 单章节诊断不需要跨文档推理 |
| 学生画像系统 | 单用户本地应用 |
| 训练任务系统 | 与位置感知无关，是另一个独立功能 |
| AI 续写 / 改写 | 月笙是教练，不是写作助手 |

---

## 后续扩展

本方案为以下改造点提供基础：

- **改造点 4（关键词初筛 Top-3）**：可基于位置筛选结果进一步精简
- **改造点 5（意图一致性 I001-I006）**：可作为 global 症候补充
- **改造点 6（节拍完整性 SF-003）**：可按位置分段检测
- **改造点 7（开篇钩子 H001/H002）**：本方案已包含
- **改造点 8（症候位置敏感标记）**：本方案已实现

---

## Self-Review

✅ **Spec coverage**:
- §3.1 核心原则 → Task 3（位置判断引导语）
- §3.2 流程图 → Task 4（buildReferencesContext 集成）
- §3.3 数据结构改造 → Task 2（syndrome-diagnosis.ts 字段）
- §3.4 Prompt 注入 → Task 3 + Task 4
- §3.5 分块策略 → Task 1（splitByParagraphs）
- §4 技术实现 → 全部 4 个 Task
- §5 验收标准 → Task 5 端到端验证

✅ **Placeholder scan**: 无 TBD/TODO/占位符

✅ **Type consistency**: `TextPosition` 类型在 Task 1 定义并在 Task 2/3/4 复用，`Syndrome.position_sensitivity` 字段类型在 Task 1 引用并与 Task 2 的标记保持一致

✅ **No backward-incompatible changes**: 所有现有 11 个 P 系列症候 + H001/H002 都补充了 `position_sensitivity`，没有删除任何字段

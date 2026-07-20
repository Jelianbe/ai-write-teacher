# Plan: 审查发现 P0 修复 — 作品级引用注入 + 智能截断策略

## 元信息
- 日期：2026-07-15
- Agent：架构师
- 关联 spec：[audit-ref-p0-spec.md](../specs/audit-ref-p0-spec.md)
- 改动规模：0 新建 + 1 修改 + 0 删除（约 120 行净增）
- 工作流：Lightweight link（<120 行，集中在单文件）

---

## 方案概述

重构 `chat-service.ts` 中的 `buildReferencesContext` 函数，从"仅处理 chapter + 固定 5000 字截断"升级为"支持 manuscript + chapter 双类型 + 智能预算分配 + 首尾保留截断"。全部改动集中在一个文件的一个函数内，无需新建文件或修改数据层。

---

## 关键接口现状（实现前必读）

| 接口 | 签名 | 关键点 |
|------|------|--------|
| `listReferencesOfSession` | `(sessionId) => Promise<ReferencedItem[]>` | 返回引用列表，按 is_primary DESC 排序 |
| `getChapter` | `(chapterId) => Promise<Chapter | null>` | 返回完整章节（含 content, word_count） |
| `listManuscripts` | `() => Promise<Manuscript[]>` | 返回所有作品（需过滤目标 id） |
| `listChapters` | `(manuscriptId) => Promise<Chapter[]>` | 返回某作品的所有章节（按 sort_order） |
| `ReferencedItem` | 类型 | `{ ref_id, ref_type, is_primary, title, manuscript_id }` |

**当前 buildReferencesContext 签名**：
```typescript
async function buildReferencesContext(
  refs: Array<{ ref_type: 'manuscript' | 'chapter'; ref_id: string; title: string; manuscript_id?: string | null }>
): Promise<string>
```

**当前问题**：
1. 只处理 `ref_type === 'chapter'`，manuscript 直接跳过
2. 固定 `chapter.content.slice(0, 5000)` 截断
3. 无主次区分
4. 无总预算限制

---

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/chat-service.ts` | 重构 `buildReferencesContext` 函数（332-357 行） |

**无新建文件、无删除文件、无数据层变更。**

---

## 数据层影响

- **不需要新表/新字段**：所有需要的数据（manuscript.title, manuscript.description, manuscript.genre, chapter.content, chapter.word_count）都已存在
- **不需要迁移脚本**
- **DAO 无需修改**：已有 `listChapters(manuscriptId)` 和 `getChapter(chapterId)` 可直接复用

---

## 状态层影响

- **不涉及 Zustand store 修改**
- 引用注入是 `sendMessage` 内部的 system message 构建，不产生新的全局状态

---

## 实现步骤（3 步原子化拆分）

---

### 步骤 1：实现智能截断工具函数 `smartTruncate`

**文件**：`src/services/chat-service.ts`（在 `buildReferencesContext` 上方新增）

**函数签名**：
```typescript
/**
 * 智能截断：保留开头 + 结尾，中间用省略号标注。
 * @param text 原始文本
 * @param maxChars 最大字符数
 * @returns 截断后的文本
 */
function smartTruncate(text: string, maxChars: number): string
```

**逻辑**：
1. `text.length <= maxChars` → 直接返回 text
2. `maxChars <= 60` → 返回 `text.slice(0, maxChars)`（太短无法首尾保留）
3. 分配：前 60%、后 30%，中间 10% 用 `\n...（省略 {省略字数} 字）\n` 标注
4. 返回 `text.slice(0, frontLen) + '\n...（省略 {omitted} 字）\n' + text.slice(text.length - backLen)`

**验证**：
- `smartTruncate('hello world', 100)` → 返回 `'hello world'`（不截断）
- `smartTruncate('a'.repeat(10000), 5000)` → 返回约 5000 字符，含省略标注
- `smartTruncate('short', 3)` → 返回 `'sho'`（极短情况）

---

### 步骤 2：实现预算分配逻辑

**文件**：`src/services/chat-service.ts`（在 `buildReferencesContext` 内部）

**常量**：
```typescript
const TOTAL_BUDGET = 15000;        // 总字符预算（约 10k tokens）
const PRIMARY_RATIO = 0.75;        // 主引用占 75%
const SECONDARY_RATIO = 0.25;      // 次要引用共占 25%
```

**分配逻辑**：
1. 将 refs 分为 `primaryRefs`（is_primary === 1）和 `secondaryRefs`
2. `primaryBudget = Math.floor(TOTAL_BUDGET * PRIMARY_RATIO)`
3. `secondaryBudget = Math.floor(TOTAL_BUDGET * SECONDARY_RATIO / Math.max(secondaryRefs.length, 1))`
4. 单个主引用 → primaryBudget 全给它
5. 多个主引用 → primaryBudget 平分

**验证**：
- 1 主引用 + 0 次引用 → 主引用得 11250 字符
- 1 主引用 + 2 次引用 → 主引用得 11250，次引用各得 1875
- 0 主引用 + 3 次引用 → 每个得 5000（TOTAL_BUDGET 平分）

---

### 步骤 3：重构 `buildReferencesContext` 主体

**文件**：`src/services/chat-service.ts`（替换 332-357 行）

**新签名**（不变，保持调用方兼容）：
```typescript
async function buildReferencesContext(
  refs: Array<{ ref_type: 'manuscript' | 'chapter'; ref_id: string; title: string; is_primary?: number; manuscript_id?: string | null }>
): Promise<string>
```

**新逻辑**：

```
1. 按 is_primary 分组，计算预算分配
2. parts.push('## 引用内容')
3. parts.push('以下是用户当前引用的作品和章节内容。标注【主引用】的是用户主要希望分析的目标，标注【次要引用】的供参考。')
4. parts.push('')

5. for (const ref of refs):
   budget = ref.is_primary ? primaryBudget : secondaryBudget

   if (ref.ref_type === 'chapter'):
     // --- 章节引用（原有逻辑，加预算） ---
     chapter = getChapter(ref.ref_id)
     if (!chapter) continue
     tag = ref.is_primary ? '【主引用】' : '【次要引用】'
     parts.push(`### ${tag} 章节：${ref.title}（${chapter.word_count}字）`)
     parts.push('```')
     parts.push(smartTruncate(chapter.content, budget))
     parts.push('```')
     parts.push('')

   elif (ref.ref_type === 'manuscript'):
     // --- 作品引用（新增逻辑） ---
     manuscript = listManuscripts().find(m => m.id === ref.ref_id)  // 或新增 getManuscript
     chapters = listChapters(ref.ref_id)
     totalWords = chapters.reduce((sum, ch) => sum + ch.word_count, 0)
     tag = ref.is_primary ? '【主引用】' : '【次要引用】'
     parts.push(`### ${tag} 作品：${ref.title}`)
     parts.push(`- 类型：${manuscript.genre || '未指定'}`)
     parts.push(`- 章节数：${chapters.length}`)
     parts.push(`- 总字数：${totalWords}`)
     if (manuscript.description):
       parts.push(`- 简介：${manuscript.description}`)
     parts.push('')

     // 目录概览
     parts.push('**目录概览：**')
     for (ch of chapters):
       parts.push(`  ${ch.sort_order}. ${ch.title}（${ch.word_count}字）`)
     parts.push('')

     // 前 1-2 章内容预览（在 budget 内）
     previewBudget = budget - 500  // 预留 500 字符给元数据
     for (let i = 0; i < Math.min(chapters.length, 2); i++):
       ch = chapters[i]
       chBudget = Math.floor(previewBudget / Math.min(chapters.length, 2))
       parts.push(`#### ${ch.title}`)
       parts.push('```')
       parts.push(smartTruncate(ch.content, chBudget))
       parts.push('```')
       parts.push('')

6. return parts.join('\n')
```

**新增 DAO 调用**：需要从 `basic-dao.ts` 动态 import `listManuscripts` 和 `listChapters`（当前已有 `getChapter`）

**DEV 日志**：
```typescript
if (__DEV__) {
  console.log('[References] 预算分配:',
    `主引用 ${primaryBudget} 字符,`,
    `次引用各 ${secondaryBudget} 字符`);
}
```

**验证**：
- 选择"引用整本书"后，`__DEV__` 日志输出 `[References] 作品引用已注入: {标题} ({章节数}章, {字数}字)`
- LLM system message 中包含作品元数据 + 目录 + 前 1-2 章内容
- 章节引用的注入不回归（格式有变化但内容完整）
- 多引用场景下总字符数不超过 15000

---

## 复杂度评估

- 预估改动行数：约 120 行净增（替换 25 行 + 新增 95 行）
- 涉及文件数：1
- 新增类/服务数：0
- 复杂度判定：○ 简单（单文件、单函数重构、无新依赖）

---

## 并行审查 Consensus Table

| 维度 | 工程视角 | 产品视角 | 状态 |
|------|---------|---------|------|
| 架构合理性 | ✅ 单文件改动，无新依赖，函数签名不变 | ✅ 不影响调用方 | CONFIRMED |
| 需求覆盖度 | ✅ 覆盖 manuscript 注入 + 预算分配 + 首尾保留 | ✅ 满足 spec 全部 6 条 DoD | CONFIRMED |
| 复杂度可控 | ✅ 1 文件 120 行，远低于门禁 | ✅ 最小改动实现最大价值 | CONFIRMED |
| 可维护性 | ✅ smartTruncate 独立函数可测试，预算常量可调 | ✅ DEV 日志便于排查 | CONFIRMED |

---

## 决策记录

### D1: 为什么用字符数粗估而非真正 tokenizer？
- Spec 明确 Out of Scope：不做真正 tokenizer
- 中文字符数 × 1.5 ≈ token 数，15000 字符 ≈ 10k tokens，在 32k 上下文窗口内安全
- 引入 tokenizer 会增加依赖和复杂度，当前粗估足够

### D2: 为什么不新建 reference-service.ts？
- 改动集中在 `buildReferencesContext` 一个函数内
- 新建文件增加目录复杂度，不符合"最小改动"原则
- 后续 AUDIT-REF-3/4 如果需要更多引用相关逻辑，再抽离 service

### D3: 为什么用 `listManuscripts().find()` 而非新增 `getManuscript(id)`？
- `listManuscripts` 已存在，无需新增 DAO
- 作品数量通常很少（几个到十几个），全量查询 + find 的性能可接受
- 如果后续性能有问题，再新增 `getManuscript(id)` 单条查询

### D4: 为什么前 1-2 章而非前 N 章？
- 预算有限（主引用 11250 字符），章节越多每个分到的越少
- 前 1-2 章通常能体现作品的基本风格和设定
- 目录概览已经让 AI 知道所有章节标题

---

## 回退方案

如果重构后出现问题：
1. **函数签名不变** → 调用方无需任何修改
2. **回退方式**：git revert 单次 commit 即可完全恢复原逻辑
3. **风险评估**：无数据层变更、无状态层变更，回退零风险

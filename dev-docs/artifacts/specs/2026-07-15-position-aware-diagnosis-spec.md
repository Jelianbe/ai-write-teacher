# 位置感知诊断系统 Spec

**编号**：REF-POS-ANCHOR-001  
**日期**：2026-07-15  
**状态**：待审阅  
**作者**：GSTACK Engineer

---

## 1. 背景与问题

### 1.1 当前问题

用户上传章节内容（3000-30000 字）到 AI 教练后，AI 无法判断这段内容在整章中的位置（开头/中段/结尾），导致：

- **误判**：把中段内容当成"开篇"，诊断"开篇无钩子"
- **漏诊**：把结尾当成"中段"，漏掉"结尾仓促"的症候
- **浪费**：所有 11 个症候全量触发，无关症候占用 token

### 1.2 目标

让 AI **自主判断** 内容位置，根据位置**选择性注入**对应的症候定义，做到：

- 开头 → 只检测开篇相关症候（P013、H001、H002、P004）
- 中段 → 只检测中段症候（P005、P006、I001-I006）
- 结尾 → 只检测结尾症候（P009、收束问题）
- 全局 → 始终检测（P001-P003、P007-P008、P010-P012）

---

## 2. 用户故事

### 故事 1：新手作者上传第一章
> 作为一个新手作者，我上传了第一章（5000 字）给 AI 教练诊断，希望 AI 能重点关注"开篇是否吸引人"，而不是分析"结尾收束"等无关问题。

### 故事 2：作者只上传中间章节
> 作为一个进阶作者，我只上传了第三章给 AI 教练，不希望 AI 误判为"开篇"，而是分析"中段节奏"和"角色行为是否一致"。

### 故事 3：超长章节分块诊断
> 作为一个作者，我上传了一个 3 万字的大章，AI 能自动分块并判断每块的位置，给出对应位置的诊断建议。

---

## 3. 设计方案

### 3.1 核心原则

**让 AI 自主判断位置，而非硬编码规则。**

原因：
- 不同题材（对话流、环境流、叙述流）开头形态不同，硬编码规则覆盖不全
- AI 本身具备语义理解能力，能准确判断"这是开头还是中段"
- 减少系统复杂度，不依赖段落切分、字数比例等复杂逻辑

### 3.2 流程图

```
用户上传内容
    │
    ├─ 内容 ≤ 15000 字符 ──→ 整块注入 AI
    │
    └─ 内容 > 15000 字符 ──→ 按自然段落拆成多个块（每块 ≤ 12000 字符）
                          不切断句子/段落
    │
    ▼
AI 接收内容 + 引导语：
  "请先判断以下内容的位置（开头/中段/结尾），
   然后选择适用的诊断维度。"
    │
    ▼
AI 判断位置 → 返回位置标识
    │
    ▼
系统根据位置标识，从 syndrome-diagnosis.ts 调取：
  ├── position: 'beginning' → 注入 beginning-sensitive + global 症候
  ├── position: 'middle'   → 注入 middle-sensitive + global 症候
  ├── position: 'end'      → 注入 end-sensitive + global 症候
  └── position: 'global'   → 注入全部症候
    │
    ▼
构建精简 prompt（仅包含相关症候定义）
    │
    ▼
调用 LLM 诊断
```

### 3.3 数据结构改造

#### 3.3.1 Syndrome 接口扩展

在 `src/assets/skills/syndrome-diagnosis.ts` 中，给每个 Syndrome 增加 `position_sensitivity` 字段：

```typescript
export interface Syndrome {
  id: string;
  name: string;
  description: string;
  key_signals: string[];
  examples: { text: string; comment: string }[];
  severity_levels: {
    L1: string;
    L2: string;
    L3: string;
  };
  teaching_action?: string;
  applicable_techniques?: string[];
  // 🆕 新增字段
  position_sensitivity: 'global' | 'beginning' | 'middle' | 'end';
}
```

#### 3.3.2 位置敏感度映射表

| 症候 | position_sensitivity |
|------|---------------------|
| P001 世界观膨胀 | global |
| P002 角色工具人化 | global |
| P003 情绪标签化 | global |
| P004 信息倾泻症 | beginning |
| P005 视角漂移 | global |
| P006 节奏停滞 | middle |
| P007 句式节奏单一 | global |
| P009 角色动机缺失 | global |
| P010 OC平面化 | global |
| P012 张力不足症 | global |
| P013 开篇平庸症 | beginning |
| H001 无钩子开篇 | beginning |
| H002 身份缺失 | beginning |
| I001-I006 意图一致性 | global |

### 3.4 Prompt 注入改造

#### 3.4.1 位置判断引导语

在 `buildSystemPrompt` 或 `buildReferencesContext` 中，在注入诊断规则之前，先注入位置判断引导：

```markdown
## 内容位置判断
请根据以下内容的语义特征，判断其位置：
- 如果内容包含"主角首次出场、场景建立、冲突引入"等特征 → 标注为【开头】
- 如果内容包含"冲突发展、情节推进、对话推进"等特征 → 标注为【中段】
- 如果内容包含"高潮、收束、悬念释放/埋设"等特征 → 标注为【结尾】
- 如果内容过短（< 1000 字）难以判断 → 标注为【全局】

请先在诊断输出中明确写出【位置判断：XXX】，然后基于位置选择适用的诊断维度。
```

#### 3.4.2 症候选择逻辑

```typescript
function selectSyndromesByPosition(
  allSyndromes: Syndrome[],
  detectedPosition: 'beginning' | 'middle' | 'end' | 'global'
): Syndrome[] {
  if (detectedPosition === 'global') {
    return allSyndromes; // 全局检测全部症候
  }
  
  return allSyndromes.filter(s => 
    s.position_sensitivity === 'global' || 
    s.position_sensitivity === detectedPosition
  );
}
```

### 3.5 分块策略（仅当内容 > 15000 字符时）

```typescript
function splitByParagraphs(text: string, maxChunkSize: number = 12000): string[] {
  const paragraphs = text.split('\n\n');
  const chunks: string[] = [];
  let currentChunk: string[] = [];
  let currentSize = 0;
  
  for (const para of paragraphs) {
    if (currentSize + para.length > maxChunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.join('\n\n'));
      currentChunk = [para];
      currentSize = para.length;
    } else {
      currentChunk.push(para);
      currentSize += para.length;
    }
  }
  
  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join('\n\n'));
  }
  
  return chunks;
}
```

**关键约束**：
- 分块时**不切断段落**（以 `\n\n` 为边界）
- 每块 ≤ 12000 字符（预留 3000 字符给 prompt 其他部分）
- 不添加重叠区（因为 AI 自主判断，不需要显式承接上文）

---

## 4. 技术实现

### 4.1 文件改动清单

| 文件 | 改动类型 | 说明 |
|------|----------|------|
| `src/assets/skills/syndrome-diagnosis.ts` | 修改 | 增加 `position_sensitivity` 字段 |
| `src/services/skill-dispatcher.ts` | 修改 | `buildSystemPrompt` 增加位置判断引导语 |
| `src/services/chat-service.ts` | 修改 | `buildReferencesContext` 增加分块逻辑和症候筛选 |
| `src/services/text-position.ts`（新增）| 新增 | 分块工具函数 |
| `src/services/text-position.test.ts`（新增）| 新增 | 单元测试 |

### 4.2 核心代码示例

#### text-position.ts（新增）

```typescript
/**
 * 按段落分块，不切断段落
 */
export function splitByParagraphs(text: string, maxChunkSize: number = 12000): string[] {
  // ... 见 3.5 节
}

/**
 * 获取症候列表中适用于指定位置的子集
 */
export function filterSyndromesByPosition(
  syndromes: Syndrome[],
  position: 'beginning' | 'middle' | 'end' | 'global'
): Syndrome[] {
  if (position === 'global') return syndromes;
  return syndromes.filter(s => 
    s.position_sensitivity === 'global' || s.position_sensitivity === position
  );
}
```

#### chat-service.ts 改造点

在 `buildReferencesContext` 函数中，在注入章节内容之后、注入症候定义之前：

```typescript
// 1. 判断是否需要分块
const chunks = content.length > 15000 
  ? splitByParagraphs(content, 12000) 
  : [content];

// 2. 对每个块构建 prompt
for (const chunk of chunks) {
  parts.push('## 诊断内容');
  parts.push(chunk);
  parts.push('');
  parts.push('## 位置判断引导');
  parts.push('请根据以上内容判断位置（开头/中段/结尾/全局），然后选择适用的诊断维度。');
  parts.push('');
}
```

### 4.3 数据结构兼容

**无 schema 改动**。所有改动在 prompt 构建层面完成，不需要新增数据库表或字段。

---

## 5. 验收标准

| # | 验收项 | 验证方法 | 通过标准 |
|---|--------|----------|----------|
| 1 | 短章节位置判断 | 上传 3000 字第一章，查看 AI 输出 | AI 标注【位置判断：开头】并检测开篇相关症候 |
| 2 | 中段章节位置判断 | 上传 5000 字第三章中段 | AI 标注【位置判断：中段】并检测中段症候 |
| 3 | 超长章节分块 | 上传 30000 字大章 | 系统自动分 2-3 块，每块单独判断位置 |
| 4 | 症候筛选正确 | 查看注入的 prompt | 开头位置只注入 beginning + global 症候 |
| 5 | 现有功能不回归 | 运行现有测试 | 全部通过 |
| 6 | Token 节省 | 对比改造前后 prompt 体积 | 开头/结尾场景下 prompt 减少 30-50% |

---

## 6. 不做范围（明确不做）

| 不做 | 原因 |
|------|------|
| 向量数据库 / Embedding | 11 个症候规模太小，不需要 |
| LightRAG 知识图谱 | 单章节诊断，不需要跨文档推理 |
| 学生画像系统 | 单用户本地应用 |
| 前一段尾部的显式摘要 | AI 自主判断，不需要显式承接 |
| 硬编码"前 300 字=开头"规则 | 由 AI 自主判断替代 |

---

## 7. 工作量估算

| 任务 | 工作量 |
|------|--------|
| 给 syndrome-diagnosis.ts 加 position_sensitivity 字段 | 1 小时 |
| 新增 text-position.ts（分块 + 筛选函数）| 2 小时 |
| 改造 buildSystemPrompt（增加位置判断引导语）| 1 小时 |
| 改造 buildReferencesContext（分块逻辑集成）| 2 小时 |
| 单元测试 | 2 小时 |
| 手动测试（短/中/长章节）| 2 小时 |
| **总计** | **0.5 天** |

---

## 8. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| AI 误判位置（如把中段当成开头）| 诊断不准确 | 在 prompt 中加 few-shot 示例辅助判断 |
| 分块导致语义断裂（恰好切在关键转折处）| 诊断偏差 | 以段落为边界，不切断句子 |
| 位置判断增加 token 消耗 | 成本微增 | 位置判断引导语仅 50-100 tokens，可忽略 |

---

## 9. 后续扩展

本方案为后续改造点提供基础：

- **改造点 5（意图一致性 I001-I006）**：global 症候，自动被注入
- **改造点 6（节拍完整性 SF-003）**：可作为 global 症候或按位置分段检测
- **改造点 7（开篇钩子 H001-H002）**：beginning 敏感，位置判断后自动注入
- **改造点 8（症候位置敏感标记）**：本方案的核心基础设施

---

## 10. 附录：Few-shot 示例（用于位置判断引导语）

```markdown
### 示例 1：开头
【内容】
萧炎盘腿坐在床上，双手结出修炼的印结，呼吸间，一缕缕淡白色的气流从空气中抽离而出，顺着他的呼吸进入体内。
【位置判断】开头
【理由】主角首次出场，场景建立，进入修炼状态

### 示例 2：中段
【内容】
"纳兰小姐，请问你此次前来，究竟有何贵干？"萧炎的声音平静，但眼中却闪过一丝复杂。
【位置判断】中段
【理由】对话推进情节，冲突正在发展

### 示例 3：结尾
【内容】
望着那道远去的背影，萧炎紧握的拳头缓缓松开，嘴角勾起一抹苦涩的弧度。
【位置判断】结尾
【理由】情绪收束，悬念埋设（苦涩弧度暗示后续）
```

---

**Spec 完成，请审阅。**

文件路径：[dev-docs/artifacts/specs/2026-07-15-position-aware-diagnosis-spec.md](file:///D:/teacher/yuesheng-android/dev-docs/artifacts/specs/2026-07-15-position-aware-diagnosis-spec.md)

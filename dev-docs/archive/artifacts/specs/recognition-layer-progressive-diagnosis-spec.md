# Spec: 识别层 — 长文本渐进式诊断（MapReduce 分片→汇总）

## 元信息
- 日期：2026-07-13
- 架构方案：三阶段 MapReduce（分片分析 → 交叉汇总 → 用户输出）
- 关联架构：五层架构 - 识别层
- 优先级：P0

## 现状问题

### 一句话诊断

当前诊断在 [index.tsx:L179](file:///d:/teacher/yuesheng-android/src/app/(tabs)/index.tsx#L179) 执行：

```typescript
const diagnosisPrompt = `请对以下章节内容进行写作诊断分析：\n\n【${chapter.title}】\n\n${chapter.content}`;
await sendMessage(diagnosisPrompt);
```

即将全章内容塞成一条 user message 发送。

### 问题链

```
编辑器上限 10,000 字（~8000 tokens）
         + syndrome-diagnosis skill（2800 tokens）
         + 学员画像注入（~300 tokens）
         + 历史消息上下文
         = 远超过 8K / 16K 模型的舒适推理区
                   ↓
         LLM 无法做跨段落的综合推理
         （P005 视角漂移需要比较开头和结尾）
                   ↓
         中间段落信息丢失
         （"lost in the middle" 问题）
```

### 症候类型对全文分析的需求

| 症候 | 是否需要跨段落对比 | 说明 |
|------|------------------|------|
| P001 世界观膨胀 | ✅ | 需要看设定分布密度（开头 vs 中段） |
| P002 角色工具化 | ✅ | 需要看角色在多个场景中是否一致 |
| P003 情绪标签化 | ⚠️ 部分 | 段落级可判断，但全文比例需汇总 |
| P004 信息硬塞 | ✅ | 需要看信息呈现方式是段落级还是全文级 |
| P005 视角漂移 | ✅ 高度依赖 | 需要比较开头和结尾的视角一致性 |
| P006 节奏停滞 | ✅ | 需要看全文节奏分布 |
| P007 结构单一 | ✅ 高度依赖 | 需要全文统计句式模式 |
| P008 语言堆砌 | ⚠️ 部分 | 段落级可判断，但全文需汇总 |
| P009 动机缺失 | ✅ | 需要跨场景看角色动机一致性 |
| P010 OC 平面化 | ✅ | 需要看角色在多个场景中的行为模式 |

## 方案：三阶段 MapReduce

```
用户点击"诊断"
       ↓
┌─ 判段是否需分片 ─────────────┐
│ content.length < CHUNK_THRESHOLD (4000)？     │
│ 是 → 走现有流程（单次诊断）       │
│ 否 → 进入渐进式管道                │
└────────────────────────────────┘
       ↓
┌────────────────────────────────────────┐
│ Phase 1: 分片分析                      │
│ ┌─ 分片 1 (~3000字, 含200字重叠) → LLM冷调用 ─ 分片笔记A │
│ ├─ 分片 2 (~3000字, 含200字重叠) → LLM冷调用 ─ 分片笔记B │
│ ├─ 分片 3 (~3000字, 含200字重叠) → LLM冷调用 ─ 分片笔记C │
│ └─ ...                                               │
│ 每片用时 ~1-2秒，串行执行，前端显示进度                │
└────────────────────────────────────────┘
       ↓
┌────────────────────────────────────────┐
│ Phase 2: 交叉汇总                       │
│ 分片笔记A + B + C + ...                  │
│       + syndrome-diagnosis 完整 skill    │
│       → LLM 汇总调用 → 统一诊断结果      │
│ 输出格式：纯文本 + [YS_DIAGNOSIS] JSON   │
└────────────────────────────────────────┘
       ↓
┌────────────────────────────────────────┐
│ Phase 3: 用户输出                       │
│ 汇总结果 → 走现有 parseDiagnosis() 管道   │
│ → addMessage + commitDiagnosis         │
└────────────────────────────────────────┘
```

### 分片算法

```
输入：content（完整章节文本）
       chunkSize = 3000（字符）
       overlap = 200（字符）

输出：chunks[]

算法：
1. 如果 content.length <= chunkSize，返回 [content]
2. 按段落（\n\n）分割，段落为最小不可分割单元
3. 从第一个段落开始累积长度，直到 >= chunkSize
4. 回退到上一个完整段落边界，截断
5. 从截断位置 - overlap 字符处开始下一片（保证覆盖段落边界）
6. 重复直到全部处理完成
9. 如果最后一片 < 500 字，合并到前一片
```

关键：以段落（\n\n）为分割最小单位，不切开段落。

### 分片分析 Prompt（极简，无 skill）

```text
你是一个专业的写作诊断助手。请阅读以下文本片段，识别其中存在的写作问题。

症候类型参考（仅用于标注，不要强行匹配）：
- P001 世界观膨胀 / P002 角色工具化 / P003 情绪标签化
- P004 信息硬塞 / P005 视角漂移 / P006 节奏停滞
- P007 阅读结构单一 / P008 语言堆砌 / P009 角色动机缺失 / P010 OC平面化

请输出结构化笔记，格式如下：
{
  "notes": [
    {
      "syndromeId": "P003",
      "description": "简要描述观察到的问题，在原文中的位置",
      "evidence": ["具体例句1", "具体例句2"],
      "severity": "L1"
    }
  ]
}

文本片段：
---
{chunk}
---
```

分片分析不输出完整诊断——只输出"笔记"（notes），作为汇总阶段的素材。

### 汇总 Prompt

```text
# SKILL: 症候诊断手册
[完整 syndrome-diagnosis skill 内容]
---

以下是同一章节多个分片的诊断笔记。请综合所有笔记，做跨片段的统合分析，输出最终的结构化诊断结果：

{allChunkNotes}

注意事项：
- 同一个症候在不同分片中出现的信号 → 合并为一条诊断，严重度取最高
- 某个症候只在单一分片出现但证据充分 → 保留
- 跨分片一致的信号（如 P005 在开头和结尾都出现）→ 说明这是个系统性问题，提升严重度
- 互相矛盾的信号 → 做权衡判断，只输出合理的结论

请输出标准诊断 JSON：
[YS_DIAGNOSIS]
{
  "syndromes": [...],
  "suggested_actions": [...],
  "confidence": 0.85,
  "root_cause_analysis": "...",
  "next_focus": "..."
}
[/YS_DIAGNOSIS]
```

### 阈值配置

```
CHUNK_THRESHOLD = 4000   # 字符数，低于此值不走渐进式
CHUNK_SIZE = 3000        # 每片目标字符数（中文）
CHUNK_OVERLAP = 200      # 相邻片重叠字符数
MIN_LAST_CHUNK = 500     # 最后一片少于该值则合并
```

## 新增产出物

```
src/
└── services/
    ├── progressive-diagnosis.ts    ← 新建：渐进式诊断编排
    └── llm-client.ts               ← 修改：新增非流式 chatCompletion()
```

**不修改的文件**：
- `diagnosis-parser.ts` — 无变更（复用 `[YS_DIAGNOSIS]` 解析）
- `chat-service.ts` — 无变更（progressive 独立于聊天流程）
- `diagnosis-dao.ts` — 无变更
- `student-profile.ts` — 无变更

**修改的文件**：
- `index.tsx` — `sendDiagnosisMessage()` 中分支判断：短文本走现有流程，长文本走渐进式管道
- `llm-client.ts` — 新增非流式 `chatCompletion()` 函数，复用已有的 config/network/url

## 技术约束

- 新增非流式 LLM 调用：`chatCompletion(messages)`，与 `streamChat` 共享 config 和认证
- 分片分析用 `chatCompletion`（冷调用，不需要流式）
- 汇总阶段用 `streamChat`（需要流式输出给前端渲染）
- 分片串行执行（避免同时多个请求，超出 API 限速限制）
- 分片分析失败不阻断汇总——跳过失败的分片，用其余分片进行汇总

## 类型定义

```typescript
// 在 progressive-diagnosis.ts 内部定义

interface ChunkNote {
  syndromeId: string;
  description: string;
  evidence: string[];
  severity: string;
}

interface ChunkAnalysisResult {
  chunkIndex: number;
  notes: ChunkNote[];
  success: boolean;
}

interface ProgressiveDiagnosisOptions {
  chapterId: string;
  sessionId: string;
  content: string;
  title: string;
}

interface ProgressiveResult {
  fullContent: string;     // 汇总后的完整输出（含 [YS_DIAGNOSIS]）
  chunkCount: number;
  failedChunks: number;
}
```

## 验收标准

1. **短文本不走渐进式**：≤4000 字符 → 走现有单次诊断流程
2. **长文本分片**：8000 字文本 → 分为 3 片（3000+3000+2000），重叠 200 字
3. **分片分析**：每片产出结构化 notes（含 syndromeId + evidence + severity）
4. **汇总诊断**：汇总阶段输出标准 `[YS_DIAGNOSIS]` 格式 JSON
5. **容错**：某分片分析失败 → 跳过该分片继续汇总
6. **tsc**：零错误
7. **无功能性退化**：短文本走现有流程，诊断结果格式不变

## 关联文件

- 诊断解析器：[services/diagnosis-parser.ts](file:///d:/teacher/yuesheng-android/src/services/diagnosis-parser.ts)
- LLM 客户端：[services/llm-client.ts](file:///d:/teacher/yuesheng-android/src/services/llm-client.ts)
- 对话页：[app/(tabs)/index.tsx](file:///d:/teacher/yuesheng-android/src/app/(tabs)/index.tsx)
- 症候诊断 skill：[assets/skills/syndrome-diagnosis.ts](file:///d:/teacher/yuesheng-android/src/assets/skills/syndrome-diagnosis.ts)
- 五层架构：[architecture/five-layer-architecture.md](file:///d:/teacher/yuesheng-android/dev-docs/architecture/five-layer-architecture.md)

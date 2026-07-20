# 渐进式诊断 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现长文本渐进式诊断（三阶段 MapReduce：分片分析 → 交叉汇总 → 用户输出），解决长文本 LLM"lost in the middle"问题

**Architecture:** 新增 `progressive-diagnosis.ts` 编排服务 + `llm-client.ts` 新增 `chatCompletion()` 非流式调用。短文本（≤4000 字）走现有流程，零侵入。长文本进入渐进式管道：串行分片冷调用 → 带 skill 的汇总流式调用 → 复用现有 `[YS_DIAGNOSIS]` 解析管道。

**Tech Stack:** TypeScript + expo-sqlite（零新依赖）

**关联 Spec:** [recognition-layer-progressive-diagnosis-spec.md](file:///d:/teacher/yuesheng-android/dev-docs/artifacts/specs/recognition-layer-progressive-diagnosis-spec.md)

---

## 文件清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| 修改 | `src/services/llm-client.ts` | 新增 `chatCompletion()` 非流式调用函数 |
| 新建 | `src/services/progressive-diagnosis.ts` | 分片算法 + 分片分析 + 汇总 + 编排 |
| 修改 | `src/app/(tabs)/index.tsx` | sendDiagnosisMessage 分支：短文本→原有，长文本→渐进式 |

---

### 任务 1: LLM 客户端新增非流式 chatCompletion()

**文件:** 修改 `src/services/llm-client.ts`

在 `export async function streamChat` 之前、`type StreamCallback = (response: LlmStreamResponse) => void;` 之后，添加 `chatCompletion()` 非流式调用函数。

- [ ] **步骤 1: 添加 chatCompletion 函数**

在 `type StreamCallback = (response: LlmStreamResponse) => void;` 行之后、`export async function streamChat` 之前，插入：

```typescript
export async function chatCompletion(
  messages: ChatMessage[],
): Promise<string> {
  const config = await getLlmConfig();
  if (!config) {
    throw new Error('API 配置未设置');
  }

  const isOnline = await checkNetwork();
  if (!isOnline) {
    throw new Error('网络不可用');
  }

  const url = `${config.baseUrl}/chat/completions`;
  const body = JSON.stringify({
    model: config.model,
    messages,
    stream: false,
    temperature: 0.3,
    max_tokens: 4096,
  });

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.timeout = 60000;

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${config.apiKey}`);

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const json = JSON.parse(xhr.responseText);
          const content = json.choices?.[0]?.message?.content ?? '';
          resolve(content);
        } catch {
          reject(new Error('解析响应失败'));
        }
      } else {
        let errorMsg = `HTTP ${xhr.status}`;
        try {
          const errJson = JSON.parse(xhr.responseText);
          if (errJson.error?.message) {
            errorMsg += `: ${errJson.error.message}`;
          }
        } catch {
          if (xhr.responseText) {
            errorMsg += `: ${xhr.responseText.slice(0, 100)}`;
          }
        }
        reject(new Error(errorMsg));
      }
    };

    xhr.onerror = () => {
      reject(new Error('网络请求失败'));
    };

    xhr.ontimeout = () => {
      reject(new Error('请求超时（60秒无响应）'));
    };

    xhr.send(body);
  });
}
```

注意：`temperature: 0.3` 用于分片分析阶段，降低随机性，保证一致性。`max_tokens: 4096` 给分片分析足够的输出空间。

- [ ] **步骤 2: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 3: 提交**

```
git add src/services/llm-client.ts
git commit -m "feat(recognition): add non-streaming chatCompletion for chunk analysis"
```

---

### 任务 2: 渐进式诊断服务（progressive-diagnosis.ts）

**文件:** 新建 `src/services/progressive-diagnosis.ts`

```
src/
└── services/
    └── progressive-diagnosis.ts    ← 新建
```

依赖：任务 1 的 `chatCompletion` + `streamChat`

- [ ] **步骤 1: 创建 progressive-diagnosis.ts**

```typescript
import { chatCompletion, streamChat, type ChatMessage } from './llm-client';
import { getDb } from '../db/index';
import { SYNDROME_DIAGNOSIS_SKILL } from '../assets/skills/syndrome-diagnosis';

// ─── 类型定义 ────────────────────────────────────────────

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

export interface ProgressiveDiagnosisOptions {
  content: string;
  title: string;
}

export interface ProgressiveResult {
  fullContent: string;
  chunkCount: number;
  failedChunks: number;
}

// ─── 配置常量 ────────────────────────────────────────────

const CHUNK_THRESHOLD = 4000;
const CHUNK_SIZE = 3000;
const CHUNK_OVERLAP = 200;
const MIN_LAST_CHUNK = 500;

const CHUNK_SYSTEM_PROMPT = `你是一个专业的写作诊断助手。请阅读以下文本片段，识别其中存在的写作问题。

症候类型参考（仅用于标注，不要强行匹配）：
- P001 世界观膨胀 / P002 角色工具化 / P003 情绪标签化
- P004 信息硬塞 / P005 视角漂移 / P006 节奏停滞
- P007 阅读结构单一 / P008 语言堆砌 / P009 角色动机缺失 / P010 OC平面化

请输出JSON格式的笔记，不要包含markdown代码块标记，只输出纯JSON对象：
{
  "notes": [
    {
      "syndromeId": "P003",
      "description": "简要描述观察到的问题，在原文中的位置",
      "evidence": ["具体例句1", "具体例句2"],
      "severity": "L1"
    }
  ]
}`;

// ─── 分片算法 ────────────────────────────────────────────

function splitContent(content: string): string[] {
  if (content.length <= CHUNK_SIZE) {
    return [content];
  }

  const paragraphs = content.split('\n\n');
  const chunks: string[] = [];
  let startIndex = 0;

  while (startIndex < paragraphs.length) {
    let endIndex = startIndex;
    let length = 0;
    let reachedThreshold = false;

    for (let i = startIndex; i < paragraphs.length; i++) {
      const pLen = paragraphs[i].length + 2;
      if (length + pLen >= CHUNK_SIZE) {
        reachedThreshold = true;
        break;
      }
      length += pLen;
      endIndex = i + 1;
    }

    if (!reachedThreshold) {
      chunks.push(paragraphs.slice(startIndex).join('\n\n'));
      break;
    }

    const chunk = paragraphs.slice(startIndex, endIndex).join('\n\n');
    chunks.push(chunk);

    // 回退到 overlap 位置：找到距离 (endIndex 位置 - overlap 字符) 的段落
    let overlapLength = 0;
    let overlapStart = endIndex - 1;
    while (overlapStart > startIndex) {
      overlapLength += paragraphs[overlapStart].length + 2;
      if (overlapLength >= CHUNK_OVERLAP) {
        break;
      }
      overlapStart--;
    }

    startIndex = Math.max(overlapStart, startIndex);
  }

  // 最后一片 < MIN_LAST_CHUNK 则合并到前一片
  if (chunks.length >= 2) {
    const last = chunks[chunks.length - 1];
    if (last.length < MIN_LAST_CHUNK) {
      const merged = chunks[chunks.length - 2] + '\n\n' + last;
      chunks[chunks.length - 2] = merged;
      chunks.pop();
    }
  }

  return chunks;
}

// ─── JSON 提取辅助 ──────────────────────────────────────

function extractJson(text: string): string {
  const match = text.match(/\{[\s\S]*\}/);
  return match ? match[0] : '{}';
}

// ─── 分片分析 ────────────────────────────────────────────

async function analyzeChunk(
  chunkIndex: number,
  chunk: string,
): Promise<ChunkAnalysisResult> {
  try {
    const messages: ChatMessage[] = [
      { role: 'system', content: CHUNK_SYSTEM_PROMPT },
      { role: 'user', content: chunk },
    ];

    const raw = await chatCompletion(messages);
    const jsonStr = extractJson(raw);
    const parsed = JSON.parse(jsonStr);
    const notes: ChunkNote[] = Array.isArray(parsed.notes) ? parsed.notes : [];

    return { chunkIndex, notes, success: true };
  } catch {
    return { chunkIndex, notes: [], success: false };
  }
}

// ─── 汇总 ────────────────────────────────────────────────

function buildMergePrompt(
  chunks: string[],
  chunkResults: ChunkAnalysisResult[],
): string {
  const allNotesJson: string[] = [];

  for (let i = 0; i < chunkResults.length; i++) {
    const result = chunkResults[i];
    if (result.success && result.notes.length > 0) {
      allNotesJson.push(
        `## 分片 ${i + 1}\n\`\`\`json\n${JSON.stringify({ notes: result.notes }, null, 2)}\n\`\`\``,
      );
    }
  }

  return `# SKILL: 症候诊断手册
${SYNDROME_DIAGNOSIS_SKILL}

---

以下是同一章节多个分片的诊断笔记。请综合所有笔记，做跨片段的统合分析，输出最终的结构化诊断结果：

${allNotesJson.join('\n\n')}

注意事项：
- 同一个症候在不同分片中出现的信号 → 合并为一条诊断，严重度取最高
- 某个症候只在单一分片出现但证据充分 → 保留
- 跨分片一致的信号（如 P005 在开头和结尾都出现）→ 说明这是个系统性问题，提升严重度
- 互相矛盾的信号 → 做权衡判断，只输出合理的结论

请输出标准诊断格式，包含 [YS_DIAGNOSIS] 和 [/YS_DIAGNOSIS] 标记。`;
}

// ─── 进度回调 ────────────────────────────────────────────

export type ProgressCallback = (phase: 'chunk' | 'merge', current: number, total: number) => void;

// ─── 主入口 ──────────────────────────────────────────────

/**
 * 渐进式诊断：判断内容长度，决定是否走分片流程。
 *
 * @returns ProgressiveResult 或 null（走现有流程时返回 null）
 */
export async function runProgressiveDiagnosis(
  options: ProgressiveDiagnosisOptions,
  onContent: (content: string) => void,
  onProgress?: ProgressCallback,
): Promise<ProgressiveResult | null> {
  const { content, title } = options;

  // 短文本不走渐进式
  if (content.length <= CHUNK_THRESHOLD) {
    return null;
  }

  const chunks = splitContent(content);

  // ── Phase 1: 分片分析（串行） ──
  const chunkResults: ChunkAnalysisResult[] = [];
  for (let i = 0; i < chunks.length; i++) {
    onProgress?.('chunk', i + 1, chunks.length);
    const result = await analyzeChunk(i, chunks[i]);
    chunkResults.push(result);
  }

  const failedChunks = chunkResults.filter(r => !r.success).length;

  // 如果全部分片都失败，返回 null 让调用方走降级流程
  if (failedChunks === chunks.length) {
    return null;
  }

  // 写入临时诊断记录（调试用）
  const db = await getDb();
  const sessionId = crypto.randomUUID();
  await db.runAsync(
    `INSERT INTO diagnosis_results (id, session_id, syndromes, raw_response, timestamp)
     VALUES (?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      sessionId,
      JSON.stringify(chunkResults.flatMap(r => r.notes.map(n => ({
        syndrome_id: n.syndromeId,
        name: '',
        severity: n.severity,
        description: n.description,
        evidence: n.evidence,
      })))),
      `Progressive diagnosis: ${chunks.length} chunks, ${failedChunks} failed`,
      Math.floor(Date.now() / 1000),
    ],
  );

  // ── Phase 2: 汇总（流式） ──
  onProgress?.('merge', 0, 1);

  const mergePrompt = buildMergePrompt(chunks, chunkResults);
  const systemContent = mergePrompt;

  const messages: ChatMessage[] = [
    { role: 'user', content: `请对以下章节进行写作诊断分析：\n\n【${title}】\n\n请基于上述分片分析结果进行综合诊断。` },
  ];

  let fullContent = '';
  await streamChat(messages, (response) => {
    if (!response.isDone) {
      fullContent += response.content;
    }
  });

  onContent(fullContent);

  return {
    fullContent,
    chunkCount: chunks.length,
    failedChunks,
  };
}
```

注意导入的 `SYNDROME_DIAGNOSIS_SKILL` 需要确认正确的导出名。先检查 syndrome-diagnosis.ts 的导出。

- [ ] **步骤 2: 检查 syndrome-diagnosis.ts 导出的变量名**

```
npx grep -n "export" src/assets/skills/syndrome-diagnosis.ts
```

预期导出名：如果导出是 `export const SYNDROME_DIAGNOSIS_SKILL = ...` 或 `export const syndromeDiagnosisSkill = ...`，需要在导入时调整。修改 import 行以匹配实际导出名。

- [ ] **步骤 3: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 4: 提交**

```
git add src/services/progressive-diagnosis.ts
git commit -m "feat(recognition): implement progressive diagnosis with chunk-merge pipeline"
```

---

### 任务 3: 集成到 index.tsx

**文件:** 修改 `src/app/(tabs)/index.tsx`

将 `sendDiagnosisMessage` 改为分支逻辑：短文本走现有流程，长文本走渐进式管道。

- [ ] **步骤 1: 导入 progressive-diagnosis**

在文件顶部添加导入：
```typescript
import { runProgressiveDiagnosis } from '@/services/progressive-diagnosis';
```

- [ ] **步骤 2: 修改 sendDiagnosisMessage**

当前函数（约第 173-181 行）：
```typescript
  const sendDiagnosisMessage = async (chapterId: string) => {
    // 获取章节内容
    const { getChapter } = await import('@/db/dao/basic-dao');
    const chapter = await getChapter(chapterId);
    if (!chapter) return;

    const diagnosisPrompt = `请对以下章节内容进行写作诊断分析：\n\n【${chapter.title}】\n\n${chapter.content}`;
    await sendMessage(diagnosisPrompt);
  };
```

改为：
```typescript
  const sendDiagnosisMessage = async (chapterId: string) => {
    // 获取章节内容
    const { getChapter } = await import('@/db/dao/basic-dao');
    const chapter = await getChapter(chapterId);
    if (!chapter) return;

    // 长文本走渐进式诊断
    const result = await runProgressiveDiagnosis(
      { content: chapter.content, title: chapter.title },
      (content) => {
        // 汇总完成后的内容注入
        sendMessage(content);
      },
      (phase, current, total) => {
        if (__DEV__) {
          console.log(`[Progressive] ${phase}: ${current}/${total}`);
        }
      },
    );

    // 如果渐进式返回 null（短文本或全部分片失败），走现有流程
    if (!result) {
      const diagnosisPrompt = `请对以下章节内容进行写作诊断分析：\n\n【${chapter.title}】\n\n${chapter.content}`;
      await sendMessage(diagnosisPrompt);
    }
  };
```

- [ ] **步骤 3: tsc 验证**

```
npx tsc --noEmit
```

预期：零错误

- [ ] **步骤 4: 提交**

```
git add src/app/(tabs)/index.tsx
git commit -m "feat(recognition): integrate progressive diagnosis into chapter diagnosis flow"
```

---

### 任务 4: 端到端验证

- [ ] **步骤 1: 类型编译验证**

```
npx tsc --noEmit
```

预期：零错误。确认 3 个文件变更一致。

- [ ] **步骤 2: 逻辑验算（手动 code review）**

| 路径 | 输入 | 预期输出 |
|------|------|---------|
| splitContent("hello") | 100 字 | ["hello"]（不分片） |
| splitContent(5000 字文本) | > CHUNK_SIZE | 2 片，每片段落完整，最后一片无 < 500 字 |
| splitContent(9000 字文本) | 大文本 | 3 片，第 2 片起始含 ~200 字重叠 |
| analyzeChunk (正常) | 含 P003 信号的文本 | notes 含 P003 |
| analyzeChunk (API 失败) | 网络断开 | { success: false } |
| runProgressiveDiagnosis (短文本) | 2000 字 | 返回 null |
| runProgressiveDiagnosis (长文本，全失败) | API 全挂 | 返回 null，降级 |
| runProgressiveDiagnosis (长文本，正常) | 8000 字 | 成功返回 ProgressiveResult |

- [ ] **步骤 3: 提交最终确认**

```
git add -A
git commit -m "feat(recognition): complete progressive diagnosis - MapReduce chunking for long texts"
```

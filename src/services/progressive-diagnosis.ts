import { chatCompletion, streamChat, type ChatMessage } from './llm-client';
import { getDb } from '../db/index';
import { content as SYNDROME_DIAGNOSIS_SKILL } from '../assets/skills/syndrome-diagnosis';
import { SYNDROME_NAME_MAP, formatSyndromePromptList } from '../config/skill-ids';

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

const CHUNK_THRESHOLD = 4000;
const CHUNK_SIZE = 3000;
const CHUNK_OVERLAP = 200;
const MIN_LAST_CHUNK = 500;

const CHUNK_SYSTEM_PROMPT = `你是一个专业的写作诊断助手。请阅读以下文本片段，识别其中存在的写作问题。

症候类型参考（仅用于标注，不要强行匹配）：
- P003 情绪标签化 / P004 信息倾泻症 / P005 视角漂移 / P006 节奏停滞
- P007 句式节奏单一 / P008 语言堆砌 / P009 角色动机缺失 / P010 OC平面化
- P011 对话疲劳症 / P012 张力不足症 / P013 开篇平庸症 / P014 结尾乏力症
- P015 高潮疲软症 / P016 情节巧合过多症 / P017 伏笔失效症 / P018 人设崩塌症
- P019 情感失真症 / P020 过渡生硬症 / P021 跳跃叙事/过度概括症

例外情况指引（以下场景通常不应判定为症候）：
- P003例外：隐喻表达（"冰冷的眼神""心头一热"）、有具体动作支撑的情绪词、紧凑叙事中的快速过渡
- P004例外：角色的内心自省（角色在评价自己，非作者补设定）、角色对地点/势力的随口判断
- P005例外：角色对自己所处环境的评价、角色对自身经历的回忆、有明确标记的视角切换
- P006例外：情绪沉淀段落、氛围描写的节奏变化、关键揭示前的屏息时刻
- P008例外：情感爆发点的浓墨重彩、作者刻意特定风格
- P009例外：悬疑叙事中动机故意模糊、功能性配角
- P011例外：剧本/对白主导文体、法庭剧/审讯场景
- P012例外：日常向/温馨向作品、悬疑铺垫章节
- P014例外：开放式结局的刻意留白、系列连载的"未完待续"设计
- P015例外：情绪高潮替代动作高潮的文学型叙事
- P016例外：喜剧/荒诞向作品中刻意设计的巧合（前提是风格一致）
- P018例外：角色因重大事件（如创伤、顿悟）导致的刻意转变，且有明确铺垫
- P019例外：非人类/非常规思维的角色设定
- P020例外：蒙太奇/意识流/碎片化叙事手法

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

function extractJson(text: string): string {
  // 优先匹配 markdown 代码块内的 JSON
  const codeBlockMatch = text.match(/```(?:json)?\s*\n?(\{[\s\S]*?\})\s*\n?```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1];
  }
  // 按括号平衡匹配第一个顶层 {}
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (text[i] === '}') {
      depth--;
      if (depth === 0 && start !== -1) {
        return text.slice(start, i + 1);
      }
    }
  }
  return '{}';
}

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

function buildMergePrompt(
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

叙事合理性判定（最终裁决步骤）：
在输出每条症候之前，请先回答以下问题：
"如果这段文本不被修改，读者体验会显著受损吗？"
只有当答案是"是"时，这条症候才进入最终输出。

输出上限：最终诊断至多 3 条症候。如果候选超过 3 条，按以下优先级排序：
1. 对读者体验影响最大的问题优先
2. 学员最可能愿意改的问题优先
3. 更基础的问题优先（如 P003 情绪标签化优先于 P008 语言堆砌）

syndrome 对象格式要求：
- syndrome_id (string): 症候编号 P003-P021
- name (string): 症候名称
- severity (L1|L2|L3): 严重度
- evidence (string[]): 原文证据片段，每条症候至少 1 条证据
- explanation (string): 诊断解释
- reader_impact (string): 一句话说明"不改这段，读者会有什么体验影响"。示例："不改这段，读者会在前 200 字内走神，无法进入后续剧情"

请输出标准诊断格式，包含 [YS_DIAGNOSIS] 和 [/YS_DIAGNOSIS] 标记。`;
}

export type ProgressCallback = (phase: 'chunk' | 'merge', current: number, total: number) => void;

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

  if (content.length <= CHUNK_THRESHOLD) {
    return null;
  }

  const chunks = splitContent(content);

  const chunkResults: ChunkAnalysisResult[] = [];
  for (let i = 0; i < chunks.length; i++) {
    onProgress?.('chunk', i + 1, chunks.length);
    const result = await analyzeChunk(i, chunks[i]);
    chunkResults.push(result);
  }

  const failedChunks = chunkResults.filter(r => !r.success).length;

  if (failedChunks === chunks.length) {
    return null;
  }

  const db = await getDb();
  const tempSessionId = crypto.randomUUID();
  await db.runAsync(
    `INSERT INTO diagnosis_results (id, session_id, syndromes, raw_response, timestamp)
     VALUES (?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      tempSessionId,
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

  onProgress?.('merge', 0, 1);

  const mergeSystemPrompt = buildMergePrompt(chunkResults);

  const messages: ChatMessage[] = [
    { role: 'system', content: mergeSystemPrompt },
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

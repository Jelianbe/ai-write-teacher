/**
 * Chat 上下文构建工具
 *
 * 从 chat-service.ts 拆出，负责构建注入 system prompt 的各类上下文：
 * - 引用内容（作品/章节/文件）预算分配与截断
 * - 附属文件上下文格式化
 * - 活跃症候上下文格式化
 * - 智能截断工具
 */
import type { Severity } from '../types/db';
import { CONTEXT_BUDGET } from '@/config/shared-constants';

const TOTAL_BUDGET = CONTEXT_BUDGET.TOTAL_BUDGET;
const PRIMARY_RATIO = CONTEXT_BUDGET.PRIMARY_RATIO;
const SECONDARY_RATIO = CONTEXT_BUDGET.SECONDARY_RATIO;

export function smartTruncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= CONTEXT_BUDGET.SMART_TRUNCATE_MIN_THRESHOLD) return text.slice(0, maxChars);

  const omittedEstimate = text.length - maxChars;
  const ellipsis = `\n...（省略 ${omittedEstimate} 字）\n`;
  const ellipsisLen = ellipsis.length;
  const available = maxChars - ellipsisLen;

  const frontLen = Math.floor(available * CONTEXT_BUDGET.TRUNCATE_FRONT_RATIO);
  const backLen = available - frontLen;
  const actualOmitted = text.length - frontLen - backLen;
  const finalEllipsis = `\n...（省略 ${actualOmitted} 字）\n`;

  return text.slice(0, frontLen) + finalEllipsis + text.slice(text.length - backLen);
}

/**
 * 附属文件上下文格式化（V3）。
 * 在 15K 字符预算内，将书籍下所有文件的完整内容注入 system prompt。
 * 超过预算时按文件数均分截断。
 */
export function formatAttachedFilesContext(files: Array<{ file_name: string; file_role: string; content: string }>): string | null {
  const BUDGET = CONTEXT_BUDGET.TOTAL_BUDGET;
  const header = `\n## 当前书籍文件\n\n以下是你所关联书籍下的参考文件。你可以直接参考这些内容来更好地帮助用户。\n\n`;
  const perFile = Math.max(CONTEXT_BUDGET.MIN_PER_FILE_BUDGET, Math.floor((BUDGET - header.length) / files.length));

  let body = '';
  for (const f of files) {
    const roleLabel = f.file_role === 'outline' ? '大纲' : f.file_role === 'material' ? '素材' : '常规';
    const truncated = f.content.length > perFile
      ? f.content.slice(0, perFile) + '\n...(内容已截断)'
      : f.content;
    body += `### ${f.file_name}（${roleLabel}）\n\`\`\`\n${truncated}\n\`\`\`\n\n`;
    if (header.length + body.length > BUDGET) break;
  }

  return body ? header + body : null;
}

/** 构建已锁定症候的 system prompt 上下文（学员未确认，仅做自然语言讨论） */
export function formatActiveProblemsDiagnosisOnly(
  problems: Array<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
  }>,
): string {
  const lines = problems.map(
    (p) => `- ${p.syndrome_name} (${p.severity === 'L3' ? '较明显' : p.severity === 'L2' ? '存在' : '轻微'})`,
  );
  return `# 已观察到的特征（学员尚未确认，仅做自然语言讨论，不进入训练模式）\n\n以下是你之前识别出的文本特征，但尚未得到学员确认。本轮对话不做任何训练，仅围绕这些特征做自然语言讨论：\n\n${lines.join('\n')}`;
}

export async function buildReferencesContext(
  refs: Array<{ ref_type: 'manuscript' | 'chapter' | 'file'; ref_id: string; title: string; is_primary?: number; manuscript_id?: string | null }>,
): Promise<string> {
  const { getChapter, listManuscripts, listChapters } = await import('../db/dao/basic-dao');

  const primaryRefs = refs.filter(r => r.is_primary === 1);
  const secondaryRefs = refs.filter(r => r.is_primary !== 1);

  let primaryBudget: number;
  let secondaryBudget: number;

  if (primaryRefs.length === 0) {
    primaryBudget = 0;
    secondaryBudget = Math.floor(TOTAL_BUDGET / Math.max(secondaryRefs.length, 1));
  } else {
    primaryBudget = Math.floor(TOTAL_BUDGET * PRIMARY_RATIO / primaryRefs.length);
    secondaryBudget = Math.floor(TOTAL_BUDGET * SECONDARY_RATIO / Math.max(secondaryRefs.length, 1));
  }

  if (__DEV__) {
    console.log(
      '[References] 预算分配:',
      `主引用 ${primaryBudget} 字符/个 (${primaryRefs.length}个),`,
      `次引用各 ${secondaryBudget} 字符 (${secondaryRefs.length}个)`,
    );
  }

  const parts: string[] = [];
  parts.push('## 内容位置判断');
  parts.push('请先判断以下引用内容在原文中的位置（开头/中段/结尾/全局），然后仅对 position_sensitivity 匹配的症候进行诊断。');
  parts.push('');
  parts.push('## 引用内容');
  parts.push('以下是用户当前引用的作品和章节内容。');
  parts.push('');
  parts.push('**优先级规则**：标注【主引用】的是用户主要希望分析的目标，请以主引用为核心分析对象；');
  parts.push('标注【次要引用】的仅作为辅助参考，用于理解上下文和写作风格，不应作为诊断的主要依据。');
  parts.push('如果预算不足以完整呈现内容，主引用的完整性优先于次要引用。');
  parts.push('');

  for (const ref of refs) {
    const budget = ref.is_primary === 1 ? primaryBudget : secondaryBudget;
    const tag = ref.is_primary === 1 ? '【主引用】' : '【次要引用】';

    if (ref.ref_type === 'file') {
      const { getAttachedFile } = await import('../db/dao/file-dao');
      const file = await getAttachedFile(ref.ref_id);
      if (file) {
        const FILE_BUDGET = 50 * 1024; // 50KB
        const content = file.content.length > FILE_BUDGET
          ? file.content.slice(0, FILE_BUDGET) + '\n...(内容已截断，超过50KB)'
          : file.content;
        parts.push(`### 【素材文件】${file.file_name}（${file.file_role}）`);
        parts.push('```');
        parts.push(content);
        parts.push('```');
        parts.push('');
      }
    } else if (ref.ref_type === 'chapter') {
      const chapter = await getChapter(ref.ref_id);
      if (chapter) {
        parts.push(`### ${tag} 章节：${ref.title}（${chapter.word_count}字）`);
        parts.push('【位置提示】请根据内容判断这是原文章节的开头/中段/结尾');
        parts.push('```');
        parts.push(smartTruncate(chapter.content, budget));
        parts.push('```');
        parts.push('');
      }
    } else if (ref.ref_type === 'manuscript') {
      const manuscripts = await listManuscripts();
      const manuscript = manuscripts.find(m => m.id === ref.ref_id);
      if (!manuscript) continue;

      const chapters = await listChapters(ref.ref_id);
      const totalWords = chapters.reduce((sum, ch) => sum + ch.word_count, 0);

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

      const metaLength = metaLines.join('\n').length;
      const previewBudget = budget - metaLength;
      const previewCount = Math.min(chapters.length, CONTEXT_BUDGET.MANUSCRIPT_PREVIEW_CHAPTER_COUNT);
      if (previewCount > 0 && previewBudget > CONTEXT_BUDGET.MIN_PREVIEW_BUDGET) {
        const chBudget = Math.floor(previewBudget / previewCount);
        for (let i = 0; i < previewCount; i++) {
          const ch = chapters[i];
          metaLines.push(`#### ${ch.title}`);
          metaLines.push('```');
          metaLines.push(smartTruncate(ch.content, chBudget));
          metaLines.push('```');
          metaLines.push('');
        }
      }

      for (const line of metaLines) {
        parts.push(line);
      }

      if (__DEV__) {
        console.log(`[References] 作品引用已注入: ${ref.title} (${chapters.length}章, ${totalWords}字)`);
      }
    }
  }

  return parts.join('\n');
}

/**
 * Teacher Service
 *
 * 封装 Teacher Agent 调用：用 streamChat 调 teacher skill，
 * 流式拦截 [YS_TEACHER] 块（不转发给用户），结束后 parseTeacherDecision
 * + validateTeacherOutput 做完整校验。
 *
 * 设计: 严格降级——任何失败点（API 错误/解析失败/校验失败）都不 throw，
 * 调用方拿到 displayContent 即可作为最终回复使用。
 *
 * 来源: P4-008 批 5 —— Teacher 路由接入主流程
 */

import { streamChat, type ChatMessage } from './llm-client';
import {
  parseTeacherDecision,
  getTeacherPendingMarkerPrefix,
  TEACHER_START,
} from './teacher-parser';
import { validateTeacherOutput } from './teacher-validator';
import type { TeacherResult } from './teacher-validator';
import { content as teacherContent } from '@/assets/skills/teacher';
import type { EditorResult } from './editor-validator';
import type { DiagnosisResult } from '../types/db';

/**
 * Diagnosis 分支输入类型。
 * 使用 Omit 是因为 chat-service 中经 validateDiagnosisOutput 处理后的 diagnosis
 * 不含 session_id / message_id（这两个字段在 commitDiagnosisWithHistory 阶段才回填）。
 */
export type TeacherDiagnosisInput = Omit<DiagnosisResult, 'session_id' | 'message_id'>;

export interface TeacherStreamResult {
  displayContent: string;
  teacher: TeacherResult | null;
}

/**
 * 输入类型：Editor 分支或 Diagnosis 分支
 */
export type TeacherInput =
  | { source: 'editor'; editorResult: EditorResult; chapterContent: string }
  | { source: 'diagnosis'; diagnosis: TeacherDiagnosisInput; chapterContent: string };

/**
 * 调用 Teacher Agent 做教学决策。
 *
 * @param input Editor observation 或 Diagnosis syndromes
 * @param onStream 流式回调（收到的是去除 [YS_TEACHER] 块的自然语言部分）
 * @param abortSignal 可选中断信号
 * @returns displayContent = 自然语言部分；teacher = 校验通过的 TeacherResult 或 null
 *
 * 失败处理（不 throw，与 editor-service 一致）：
 * - API 错误 → 返回空 displayContent + null teacher（调用方决定是否展示）
 * - 解析失败 → 返回去标记原文 displayContent + null teacher + DEV warn
 * - 校验失败 → 同解析失败
 */
export async function callTeacherStream(
  input: TeacherInput,
  onStream: (delta: string) => void,
  abortSignal?: AbortSignal,
): Promise<TeacherStreamResult> {
  try {
    const systemPrompt = teacherContent;
    const userPrompt = buildTeacherUserPrompt(input);
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    // 流式拦截 [YS_TEACHER]（与 editor-service 模式一致）
    let fullContent = '';
    let inTeacherBlock = false;
    let displayLength = 0; // 已转发给 onStream 的字符数

    await streamChat(
      messages,
      (response) => {
        if (response.isDone) return;
        if (!response.content) return;

        fullContent += response.content;

        if (inTeacherBlock) return;

        // 检测完整 [YS_TEACHER] 标记：转发标记前的部分，进入拦截状态
        const markerIndex = fullContent.indexOf(TEACHER_START);
        if (markerIndex !== -1) {
          const newDisplay = fullContent.slice(displayLength, markerIndex);
          if (newDisplay) onStream(newDisplay);
          displayLength = markerIndex;
          inTeacherBlock = true;
          return;
        }

        // 检测尾部是否正在形成 [YS_TEACHER] 标记（防止跨 chunk 拆分误转发）
        const pendingLen = getTeacherPendingMarkerPrefix(fullContent);
        const safeEnd =
          pendingLen > 0 ? fullContent.length - pendingLen : fullContent.length;
        if (safeEnd > displayLength) {
          const newDisplay = fullContent.slice(displayLength, safeEnd);
          if (newDisplay) onStream(newDisplay);
          displayLength = safeEnd;
        }
      },
      abortSignal,
    );

    // 流式结束：分离 displayContent 和 teacher
    const { displayContent, teacher } = parseTeacherDecision(fullContent);

    if (!teacher) {
      // 解析失败 → 返回去标记原文 + DEV warn
      if (__DEV__) {
        console.warn(
          '[callTeacherStream] teacher 解析失败, 仅返回 displayContent',
        );
      }
      return { displayContent, teacher: null };
    }

    // 完整校验（schema + 业务一致性——判决词/症候 ID 泄漏）
    const validation = validateTeacherOutput(teacher);
    if (!validation.passed || !validation.data) {
      if (__DEV__) {
        console.warn(
          '[callTeacherStream] teacher 校验失败, 仅返回 displayContent',
        );
      }
      return { displayContent, teacher: null };
    }

    return { displayContent, teacher: validation.data };
  } catch (e) {
    // API 错误（streamChat 抛错）→ 返回空 displayContent，不抛出
    if (__DEV__) {
      console.warn('[callTeacherStream] 失败, 降级返回空', e);
    }
    return { displayContent: '', teacher: null };
  }
}

/**
 * 根据 TeacherInput 构造 user prompt。
 * Editor 分支：传入 observation JSON
 * Diagnosis 分支：传入 syndromes JSON
 */
function buildTeacherUserPrompt(input: TeacherInput): string {
  if (input.source === 'editor') {
    const obs = input.editorResult;
    return `请基于以下编辑观察做教学决策，输出 [YS_TEACHER] JSON。\n\n## 编辑观察\n\n${JSON.stringify(obs, null, 2)}\n\n## 待观察文本\n\n${input.chapterContent}`;
  } else {
    const diag = input.diagnosis;
    return `请基于以下诊断结果做教学决策，输出 [YS_TEACHER] JSON。\n\n## 诊断结果\n\n${JSON.stringify({
      syndromes: diag.syndromes,
      suggested_actions: diag.suggested_actions,
      confidence: diag.confidence,
      feedback_summary: diag.feedback_summary,
    }, null, 2)}\n\n## 待诊断文本\n\n${input.chapterContent}`;
  }
}

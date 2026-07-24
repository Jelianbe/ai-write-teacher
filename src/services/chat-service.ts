import { streamChat, type ChatMessage } from './llm-client';
import { buildSystemPromptV2 } from './skill-dispatcher';
import {
  parseDiagnosis,
  DIAGNOSIS_START,
  getPendingMarkerPrefix,
} from './diagnosis-parser';
import {
  addMessage,
  listMessages,
  createBlankSession,
  listSessions,
  getChapter,
} from '../db/dao/basic-dao';
import { getTeachingState, persistAttitudeTx, updateSubphase } from '../db/dao/teaching-state-dao';
import { listActiveProblems } from '../db/dao/diagnosis-dao';
import { listReferencesOfSession, getPrimaryReference } from '../db/dao/reference-dao';
import { buildStudentContext } from './student-profile';
import { validateDiagnosisOutput, formatValidationErrors } from './diagnosis-validator';
import { commitDiagnosisWithHistory } from './diagnosis-service';
import { callReviewer } from './reviewer-service';
import { callEditorStream } from './editor-service';
// P4-008 批 5：Teacher 路由接入主流程
import { callTeacherStream } from './teacher-service';
// P4-008 批 6a：Teacher suggestion 持久化
import { insertTeacherSuggestion } from '../db/dao/teacher-suggestion-dao';
// R1：Editor observation 持久化（总是写入，便于审计 Teacher 触发阈值）
import { insertEditorObservation } from '../db/dao/editor-observation-dao';
import type { EditorResult } from './editor-validator';
// T-011: attitude-rhythm-validator 已从 import 链移除（过度工程，DEV-only 节奏校验）
// T-011: syndrome-scheduler 已从 import 链移除（FSRS 间隔重复，P1 阶段不必要）
import type { AttitudeLevel, Message, Severity, TeachingPhase, TeachingSubphase } from '../types/db';
import { CONTEXT_BUDGET, REVIEWER_GATE, TEACHER_GATE } from '@/config/shared-constants';

export interface SendMessageCallbacks {
  onStream: (delta: string) => void;
  onComplete: (fullContent: string, messageId: string) => Promise<void> | void;
  onError: (error: string) => void;
}

export interface SendMessageOptions {
  phase: TeachingPhase;
  attitude: AttitudeLevel;
  abortSignal?: AbortSignal;
}

/**
 * 取或建默认会话。
 * 优先复用最近会话（按 updated_at DESC），空则新建空白会话。
 */
export async function initSession(): Promise<string> {
  const sessions = await listSessions();
  if (sessions.length > 0) {
    return sessions[0].id;
  }
  return createBlankSession();
}

/**
 * 加载会话的态度状态（供 chat-store initSession 调用）。
 * teaching_state 不存在或字段为 NULL 时取默认值。
 */
export async function loadAttitudeState(
  sessionId: string,
): Promise<{ attitude: AttitudeLevel; phase: TeachingPhase }> {
  const ts = await getTeachingState(sessionId);
  return {
    attitude: ts?.attitude_level ?? 'doubao',
    phase: ts?.current_phase ?? 'P0_ENGAGE',
  };
}

/**
 * 持久化态度切换（供 chat-store setAttitude 调用）。
 * 委托 persistAttitudeTx 事务：同时更新 teaching_state.attitude_level 和
 * student_model.attitude_preference，student_model 不存在时自动创建，任一失败整体回滚。
 */
export async function persistAttitude(
  sessionId: string,
  attitude: AttitudeLevel,
): Promise<void> {
  await persistAttitudeTx(sessionId, attitude);
}

// ========== P4-008 批 5：Teacher 触发条件判断（方案 A：代码层条件触发） ==========

/**
 * 判断 Editor observation 是否满足 Teacher 触发条件（方案 A）。
 * - pronounced visibility 观察数 >= EDITOR_PRONOUNCED_THRESHOLD
 * - 或 against alignment 观察数 >= EDITOR_AGAINST_THRESHOLD
 *
 * 前置失败保护：observation 为 null 时由调用方短路（本函数不接受 null）。
 */
function shouldTriggerTeacherForEditor(observation: EditorResult): boolean {
  if (!TEACHER_GATE.ENABLED) return false;
  const pronouncedCount = observation.observations.filter(
    (o) => o.observation_visibility === 'pronounced',
  ).length;
  const againstCount = observation.observations.filter(
    (o) => o.intent_alignment === 'against',
  ).length;
  return (
    pronouncedCount >= TEACHER_GATE.EDITOR_PRONOUNCED_THRESHOLD ||
    againstCount >= TEACHER_GATE.EDITOR_AGAINST_THRESHOLD
  );
}

/**
 * 判断 Diagnosis syndromes 是否满足 Teacher 触发条件（方案 A）。
 * - 命中 L2 或 L3 严重度
 * - 或症候总数 >= DIAGNOSIS_SYNDROME_COUNT_THRESHOLD
 *
 * 前置失败保护：syndromes 为空数组时不触发（length 0 < 阈值 3，且 some 返回 false）。
 * 注：severity 用枚举检查（=== 'L2' || === 'L3'）而非字典序（>= 'L2'），
 * 避免未来新增 L4 时语义歧义。
 */
function shouldTriggerTeacherForDiagnosis(
  diagnosis: { syndromes: Array<{ severity: Severity }> },
): boolean {
  if (!TEACHER_GATE.ENABLED) return false;
  const hasL2Plus = diagnosis.syndromes.some(
    (s) => s.severity === 'L2' || s.severity === 'L3',
  );
  return (
    hasL2Plus ||
    diagnosis.syndromes.length >= TEACHER_GATE.DIAGNOSIS_SYNDROME_COUNT_THRESHOLD
  );
}

/**
 * 发送消息并接收流式回复。
 *
 * 流程：
 * 1. addMessage 写入用户消息（内部事务已更新 session.preview + updated_at）
 * 2. listMessages 获取历史（已含刚写入的 user 消息）
 * 3. buildSystemPromptV2 三级加载拼接 skill 内容作为 system message
 * 4. 跨轮次诊断锁定注入（若有活跃症候，追加独立 system message）
 * 5. streamChat 流式调用，拦截 [YS_DIAGNOSIS] 标记后的内容不转发给 onStream
 * 6. parseDiagnosis 解析完整文本 → addMessage(清理后内容) → commitDiagnosis(若有诊断)
 *
 * 错误处理：任何步骤失败都走 callbacks.onError，不写入部分内容到 DB。
 * 诊断写入失败不阻断消息存储（消息已在 DB，诊断可后续补）。
 */
export async function sendMessage(
  sessionId: string,
  content: string,
  callbacks: SendMessageCallbacks,
  options: SendMessageOptions,
  subphase?: TeachingSubphase,
  onTrainingResult?: (result: 'passed' | 'partial' | 'failed') => void,
): Promise<void> {
  try {
    // 1. 写入用户消息
    await addMessage(sessionId, 'user', content);

    // 2. 获取历史消息（已含 user）
    const history = await listMessages(sessionId);

    // 2.5 获取 teaching state（用于 L2 决议：beginner_level + subphase）
    let currentSubphase: TeachingSubphase | undefined;
    let isBeginner = false;
    try {
      const ts = await getTeachingState(sessionId);
      currentSubphase = subphase ?? (ts?.current_subphase as TeachingSubphase | undefined);
      isBeginner = !!ts?.beginner_level
        && ts.beginner_level !== 'N4_INDEPENDENT'
        && ts.beginner_level !== 'N3_DIAGNOSE';
    } catch {
      currentSubphase = subphase;
    }

    // 2.6 获取活跃症候（用于跨轮次上下文注入 + L3 检索）
    const activeProblems = await listActiveProblems(sessionId);

    // 3. 拼接 system prompt（三级加载：L1 常驻 + L2 按需）
    const { systemPrompt, l2Mode, injectL3 } = buildSystemPromptV2({
      phase: options.phase,
      attitude: options.attitude,
      subphase: currentSubphase,
      isBeginner,
    });

    // __DEV__ 插桩：供 DoD #2 + #8 验证（logcat 检查 5 core + attitude skill 内容）
    if (__DEV__) {
      console.log('[SystemPrompt]', systemPrompt);
    }

    // 4. 构建 LLM messages
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
    ];

    // 4.1 学员画像注入（跨会话上下文）
    const { text: profileText } = await buildStudentContext(sessionId);
    if (profileText) {
      messages.push({
        role: 'system',
        content: profileText,
      });
      if (__DEV__) {
        console.log('[StudentProfile] 画像已注入', profileText.split('\n').length, '行');
      }
    }

    // 4.2 引用内容注入
    try {
      const refs = await listReferencesOfSession(sessionId);
      if (refs.length > 0) {
        const refContent = await buildReferencesContext(refs);
        if (refContent) {
          messages.push({
            role: 'system',
            content: refContent,
          });
          if (__DEV__) {
            console.log('[References] 引用内容已注入', refs.length, '个');
          }
        }
      }
    } catch (e) {
      if (__DEV__) console.warn('[References] 引用注入失败', e);
    }

    // 4.2.5 获取主引用（供后续文件注入 + 诊断关联使用）
    let primaryRef: { ref_type: 'manuscript' | 'chapter' | 'file'; ref_id: string } | null = null;
    try {
      primaryRef = await getPrimaryReference(sessionId);
    } catch (e) {
      if (__DEV__) console.warn('[References] 获取主引用失败', e);
    }

    // P4-007 批 1：Reviewer 门控阶段
    // 触发条件：ENABLED + 主引用是 chapter + 章节内容长度 >= MIN_TEXT_LENGTH
    // FAIL → 在 messages 中追加 matched_signals 提示（批 1）
    // PASS + needs_editor=true → 调 Editor LLM（批 2）
    // PASS + needs_editor=false / 降级 → 走现有流程
    let reviewerMatchedSignals: string[] | null = null;
    let reviewerPassed = false;
    let reviewerNeedsEditor = false;
    let chapterContent: string | null = null;
    if (REVIEWER_GATE.ENABLED && primaryRef?.ref_type === 'chapter') {
      try {
        const chapter = await getChapter(primaryRef.ref_id);
        if (chapter && chapter.content.length >= REVIEWER_GATE.MIN_TEXT_LENGTH) {
          chapterContent = chapter.content;
          const review = await callReviewer(chapter.content);
          if (review) {
            if (review.verdict === 'FAIL') {
              reviewerMatchedSignals = review.matched_signals;
              if (__DEV__) {
                console.log('[ReviewerGate] FAIL, 命中信号:', review.matched_signals);
              }
            } else {
              // PASS：批 2 接入 Editor 路由
              reviewerPassed = true;
              reviewerNeedsEditor = review.needs_editor;
              if (__DEV__) {
                console.log('[ReviewerGate] PASS, needs_editor=', review.needs_editor);
              }
            }
          } else if (__DEV__) {
            console.warn('[ReviewerGate] Reviewer 返回 null, 降级走现有流程');
          }
        }
      } catch (e) {
        if (__DEV__) console.warn('[ReviewerGate] 失败, 降级走现有流程', e);
      }
    }

    // P4-007 批 1：Reviewer FAIL 时追加命中信号提示（不破坏 buildSystemPromptV2 输出）
    if (reviewerMatchedSignals) {
      messages.push({
        role: 'system',
        content: `# 审稿人门控提示\n\n审稿人已判定此文本"存在写作技术问题"（FAIL）。\n**命中信号**: ${reviewerMatchedSignals.join('；')}\n\n请基于这些信号识别具体写作问题。`,
      });
      if (__DEV__) {
        console.log('[ReviewerGate] 已注入命中信号提示 system message');
      }
    }

    // 4.2.6 附属文件上下文注入（V3：AI 可读取书籍下所有文件）
    try {
      let manuscriptId: string | null = null;
      if (primaryRef?.ref_type === 'manuscript') {
        manuscriptId = primaryRef.ref_id;
      } else if (primaryRef?.ref_type === 'chapter') {
        const chapter = await getChapter(primaryRef.ref_id);
        manuscriptId = chapter?.manuscript_id ?? null;
      }
      if (manuscriptId) {
        const { listAttachedFiles } = await import('../db/dao/file-dao');
        const files = await listAttachedFiles(manuscriptId);
        if (files.length > 0) {
          const fileContext = formatAttachedFilesContext(files);
          if (fileContext) {
            messages.push({ role: 'system', content: fileContext });
            if (__DEV__) {
              console.log('[Files] 文件上下文已注入', files.length, '个文件，共', fileContext.length, '字符');
            }
          }
        }
      }
    } catch (e) {
      if (__DEV__) console.warn('[Files] 文件上下文注入失败', e);
    }

    // 4.3 跨轮次诊断锁定注入（若有活跃症候）
    if (activeProblems.length > 0) {
      messages.push({
        role: 'system',
        content: formatActiveProblemsDiagnosisOnly(activeProblems),
      });
      if (__DEV__) {
        console.log(
          '[DiagnosisContext] 注入活跃症候',
          activeProblems.length,
          '条',
        );
      }

      // L3 检索注入：根据锁定症候获取完整定义和对应技法详情
      const syndromeIds = activeProblems.map(p => p.syndrome_id) as import('@/assets/skills/skill-layers').SyndromeId[];
      const l3Content = injectL3({ activeSyndromeIds: syndromeIds });
      if (l3Content) {
        messages.push({
          role: 'system',
          content: l3Content,
        });
        if (__DEV__) {
          console.log(`[L3] 症候/技法详情已注入 (mode=${l2Mode}, syndromes=[${syndromeIds.join(', ')}])`);
        }
      }
    }

    // T-011: 4.3 FSRS 复习调度注入已移除（syndrome-scheduler 砍除）
    // 4.3 节原本调用 buildSchedulingText 把 FSRS 复习调度作为 system message 注入，
    // 现已确认 P1 阶段不需要间隔重复算法，移出 import 链避免死代码干扰

    messages.push(
      ...history.map((m) => ({ role: m.role, content: m.content })),
    );

    // P4-007 批 2：Reviewer PASS + needs_editor=true → 调 Editor LLM
    // 用 Editor 独立 system prompt（editor-observation skill），不走现有 streamChat
    // （避免双倍 LLM 调用）。
    // P4-008 批 5：Editor 完成后，条件触发 Teacher（追加教学反馈）
    // R1：Editor observation 总是入库（即使 Teacher 未触发），便于审计阈值校准
    if (reviewerPassed && reviewerNeedsEditor && chapterContent) {
      const editorResult = await callEditorStream(
        chapterContent,
        callbacks.onStream,
        options.abortSignal,
      );

      // R1：计算 Teacher 触发判断中间状态（pronounced/against 计数 + 触发标志）
      // 计数提到 shouldTriggerTeacherForEditor 外部，因为要存 DB 供审计
      let teacherTriggered = false;
      let pronouncedCount = 0;
      let againstCount = 0;
      if (editorResult.observation) {
        pronouncedCount = editorResult.observation.observations.filter(
          (o) => o.observation_visibility === 'pronounced',
        ).length;
        againstCount = editorResult.observation.observations.filter(
          (o) => o.intent_alignment === 'against',
        ).length;
        teacherTriggered = shouldTriggerTeacherForEditor(editorResult.observation);
      }

      // P4-008 批 5：Editor observation 满足条件时触发 Teacher
      let teacherDisplayContent = '';
      let teacherResult = null;
      if (teacherTriggered && editorResult.observation) {
        try {
          const teacherStream = await callTeacherStream(
            {
              source: 'editor',
              editorResult: editorResult.observation,
              chapterContent,
            },
            callbacks.onStream, // Teacher 输出追加流式展示
            options.abortSignal,
          );
          teacherDisplayContent = teacherStream.displayContent;
          teacherResult = teacherStream.teacher;
          if (teacherResult && __DEV__) {
            console.log(
              '[TeacherGate] Editor 分支触发教学:',
              teacherResult.teaching_decision,
            );
          }
        } catch (e) {
          // Teacher 失败不影响 Editor 已有输出（降级：teacherDisplayContent 保持为空）
          if (__DEV__) {
            console.warn('[TeacherGate] Teacher 失败, 不影响 Editor 输出', e);
          }
        }
      }

      // 合并 Editor + Teacher 输出
      const combinedContent =
        editorResult.displayContent +
        (teacherDisplayContent ? '\n\n' + teacherDisplayContent : '');

      if (combinedContent.trim()) {
        const messageId = await addMessage(sessionId, 'assistant', combinedContent);

        // R1：Editor observation 持久化（总是写入，即使 Teacher 未触发，便于审计阈值）
        if (editorResult.observation) {
          try {
            await insertEditorObservation({
              session_id: sessionId,
              message_id: messageId,
              editorResult: editorResult.observation,
              teacher_triggered: teacherTriggered,
              pronounced_count: pronouncedCount,
              against_count: againstCount,
            });
            if (__DEV__) {
              console.log(
                '[EditorGate] observation 写入 DB, teacher_triggered:',
                teacherTriggered,
              );
            }
          } catch (e) {
            // DB 写入失败不影响 Editor/Teacher 已有输出（降级：DEV warn + 跳过）
            if (__DEV__) {
              console.warn('[EditorGate] observation 写入 DB 失败, 不影响输出', e);
            }
          }
        }

        // P4-008 批 6a：Teacher 完成后，guide/train 档位且有 training_task 时写入 DB
        // DB 写入失败不影响 Teacher 输出（降级 + DEV warn）
        if (
          teacherResult &&
          (teacherResult.teaching_decision === 'guide' ||
            teacherResult.teaching_decision === 'train') &&
          teacherResult.training_task
        ) {
          try {
            await insertTeacherSuggestion({
              session_id: sessionId,
              message_id: messageId,
              source: 'editor',
              teaching_decision: teacherResult.teaching_decision,
              target_syndrome_id: teacherResult.training_task.target_syndrome_id ?? null,
              target_dimension: teacherResult.training_task.target_dimension ?? null,
              task_type: teacherResult.training_task.task_type,
              task_description: teacherResult.training_task.task_description,
              difficulty: teacherResult.training_task.difficulty,
              evaluation_criteria: teacherResult.training_task.evaluation_criteria,
            });
            if (__DEV__) console.log('[TeacherGate] suggestion 写入 DB');
          } catch (e) {
            if (__DEV__) console.warn('[TeacherGate] suggestion 写入 DB 失败', e);
          }
        }
        await callbacks.onComplete(combinedContent, messageId);
      } else {
        callbacks.onError('AI 返回为空');
      }
      return; // 提前结束 sendMessage，不走现有 streamChat
    }

    // 5. 流式调用 + 拦截诊断块
    let fullContent = '';
    let inDiagnosisBlock = false;
    let displayLength = 0; // 已转发给 onStream 的字符数

    await streamChat(messages, (response) => {
      if (response.isDone) return;
      if (!response.content) return;

      fullContent += response.content;

      if (inDiagnosisBlock) return;

      const markerIndex = fullContent.indexOf(DIAGNOSIS_START);
      if (markerIndex !== -1) {
        const newDisplay = fullContent.slice(displayLength, markerIndex);
        if (newDisplay) callbacks.onStream(newDisplay);
        displayLength = markerIndex;
        inDiagnosisBlock = true;
        return;
      }

      const pendingLen = getPendingMarkerPrefix(fullContent);
      const safeEnd =
        pendingLen > 0 ? fullContent.length - pendingLen : fullContent.length;
      if (safeEnd > displayLength) {
        const newDisplay = fullContent.slice(displayLength, safeEnd);
        if (newDisplay) callbacks.onStream(newDisplay);
        displayLength = safeEnd;
      }
    }, options.abortSignal);

    // 6. 解析 + 第二层后置校验
    const { displayContent: rawDisplay, diagnosis: rawDiagnosis } = parseDiagnosis(fullContent);

    // 第二层校验（JSON schema + V-03 编号泄漏 + V-01/V-02/V-04）
    let displayContent = rawDisplay;
    let diagnosis = rawDiagnosis;
    if (rawDiagnosis) {
      const validation = validateDiagnosisOutput(
        rawDisplay,
        JSON.parse(
          fullContent.slice(
            fullContent.indexOf('[YS_DIAGNOSIS]') + '[YS_DIAGNOSIS]'.length,
            fullContent.indexOf('[/YS_DIAGNOSIS]'),
          ).trim(),
        ),
        options.attitude,
      );
      displayContent = validation.displayContent;
      diagnosis = validation.diagnosis;

      if (!validation.passed && __DEV__) {
        console.warn('[Validator] 校验未通过:\n', formatValidationErrors(validation));
      }
    }

    // T-011: 6.5 态度节奏运行时校验已移除（attitude-rhythm-validator 砍除）
    // 6.5 节原本在 __DEV__ 模式下做 maxQuestionsPerRound 等节奏校验，纯开发期辅助，
    // 现已移出 import 链

    if (displayContent.trim()) {
      // P4-008 批 5：Diagnosis 完成后，条件触发 Teacher（追加教学反馈）
      let teacherDisplayContent = '';
      let teacherResult = null;
      if (diagnosis && shouldTriggerTeacherForDiagnosis(diagnosis)) {
        try {
          const teacherStream = await callTeacherStream(
            {
              source: 'diagnosis',
              diagnosis,
              chapterContent: chapterContent ?? '',
            },
            callbacks.onStream, // Teacher 输出追加流式展示
            options.abortSignal,
          );
          teacherDisplayContent = teacherStream.displayContent;
          teacherResult = teacherStream.teacher;
          if (teacherResult && __DEV__) {
            console.log(
              '[TeacherGate] Diagnosis 分支触发教学:',
              teacherResult.teaching_decision,
            );
          }
        } catch (e) {
          // Teacher 失败不影响 Diagnosis 已有输出（降级：teacherDisplayContent 保持为空）
          if (__DEV__) {
            console.warn('[TeacherGate] Teacher 失败, 不影响 Diagnosis 输出', e);
          }
        }
      }

      // 合并 Diagnosis + Teacher 输出
      const combinedContent =
        displayContent +
        (teacherDisplayContent ? '\n\n' + teacherDisplayContent : '');

      const messageId = await addMessage(
        sessionId,
        'assistant',
        combinedContent,
      );

      if (diagnosis) {
        // 注入主引用信息，确保诊断结果可追溯到具体章节/作品
        if (primaryRef) {
          diagnosis.target_ref_type = primaryRef.ref_type;
          diagnosis.target_ref_id = primaryRef.ref_id;
        }
        // commitDiagnosisWithHistory 基于原 diagnosis 对象（不含 Teacher 输出）
        await commitDiagnosisWithHistory(diagnosis, sessionId, messageId);

        // AUDIT-REF-5: 诊断完成后确定性插入诊断结果卡片
        try {
          const { insertDiagnosisResultCard } = await import('./message-card-service');
          await insertDiagnosisResultCard(sessionId, {
            syndromeCount: diagnosis.syndromes.length,
            syndromes: diagnosis.syndromes.map(s => ({
              syndrome_id: s.syndrome_id,
              name: s.name,
              severity: s.severity,
              evidence_count: s.evidence?.length ?? 0,
            })),
            suggestedActions: diagnosis.suggested_actions ?? [],
            confidence: diagnosis.confidence ?? 0.8,
            diagnosisId: messageId,
          });
        } catch (cardErr) {
          if (__DEV__) console.warn('[MessageCard] 插入诊断卡片失败', cardErr);
        }
      }

      // P4-008 批 6a：Teacher 完成后，guide/train 档位且有 training_task 时写入 DB
      // DB 写入失败不影响 Teacher 输出（降级 + DEV warn）
      if (
        teacherResult &&
        (teacherResult.teaching_decision === 'guide' ||
          teacherResult.teaching_decision === 'train') &&
        teacherResult.training_task
      ) {
        try {
          await insertTeacherSuggestion({
            session_id: sessionId,
            message_id: messageId,
            source: 'diagnosis',
            teaching_decision: teacherResult.teaching_decision,
            target_syndrome_id: teacherResult.training_task.target_syndrome_id ?? null,
            target_dimension: teacherResult.training_task.target_dimension ?? null,
            task_type: teacherResult.training_task.task_type,
            task_description: teacherResult.training_task.task_description,
            difficulty: teacherResult.training_task.difficulty,
            evaluation_criteria: teacherResult.training_task.evaluation_criteria,
          });
          if (__DEV__) console.log('[TeacherGate] suggestion 写入 DB');
        } catch (e) {
          if (__DEV__) console.warn('[TeacherGate] suggestion 写入 DB 失败', e);
        }
      }

      // trainingResult 基于原 displayContent（不含 Teacher 反馈，避免误触发训练结果解析）
      const trainingResult = parseTrainingResult(displayContent);
      if (trainingResult && subphase === 'FEEDBACK') {
        onTrainingResult?.(trainingResult);
      }

      await callbacks.onComplete(combinedContent, messageId);
    } else {
      callbacks.onError('AI 返回为空');
    }
  } catch (e) {
    callbacks.onError(e instanceof Error ? e.message : '发送失败');
  }
}

/** 构建已锁定症候的 system prompt 上下文（学员未确认，仅做自然语言讨论） */
function formatActiveProblemsDiagnosisOnly(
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

/** 加载会话的消息历史 */
export async function loadMessages(sessionId: string): Promise<Message[]> {
  return listMessages(sessionId);
}

export async function loadSubphase(sessionId: string): Promise<TeachingSubphase | null> {
  const ts = await getTeachingState(sessionId);
  const subphase = ts?.current_subphase;
  if (!subphase) return null;
  if (subphase === 'DIAGNOSIS' || subphase === 'PRACTICE' || subphase === 'FEEDBACK') {
    return subphase;
  }
  return null;
}

export async function setSubphase(sessionId: string, subphase: TeachingSubphase | null): Promise<void> {
  await updateSubphase(sessionId, subphase);
}

// ========== P0-2: 训练结果解析 ==========

const TRAINING_RESULT_PATTERNS = {
  passed: ['达标', '通过', '很好', '完成', '成功'],
  partial: ['部分达标', '部分正确', '方向对了', '还需要'],
  failed: ['未达标', '未通过', '需要重新', '不太对'],
};

/**
 * 从AI回复中解析训练结果
 */
export function parseTrainingResult(content: string): 'passed' | 'partial' | 'failed' | null {
  // 优先匹配精确短语
  if (content.includes('部分达标')) return 'partial';
  if (content.includes('未达标')) return 'failed';
  if (content.includes('达标')) return 'passed';

  // 其次匹配关键词
  for (const [result, keywords] of Object.entries(TRAINING_RESULT_PATTERNS)) {
    for (const kw of keywords) {
      if (content.includes(kw)) {
        return result as 'passed' | 'partial' | 'failed';
      }
    }
  }

  return null;
}

function smartTruncate(text: string, maxChars: number): string {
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

const TOTAL_BUDGET = CONTEXT_BUDGET.TOTAL_BUDGET;
const PRIMARY_RATIO = CONTEXT_BUDGET.PRIMARY_RATIO;
const SECONDARY_RATIO = CONTEXT_BUDGET.SECONDARY_RATIO;

/**
 * 附属文件上下文格式化（V3）。
 * 在 15K 字符预算内，将书籍下所有文件的完整内容注入 system prompt。
 * 超过预算时按文件数均分截断。
 */
function formatAttachedFilesContext(files: Array<{ file_name: string; file_role: string; content: string }>): string | null {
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

async function buildReferencesContext(
  refs: Array<{ ref_type: 'manuscript' | 'chapter' | 'file'; ref_id: string; title: string; is_primary?: number; manuscript_id?: string | null }>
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
      `次引用各 ${secondaryBudget} 字符 (${secondaryRefs.length}个)`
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

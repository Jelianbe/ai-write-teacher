import { streamChat, type ChatMessage } from './llm-client';
import { buildSystemPromptV2, validatePrompt } from './skill-dispatcher';
import { getTrainingContent } from '../assets/skills/training-templates-v2';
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
import { getTeachingState, persistAttitudeTx, updateSubphase, updatePhase, updateBeginnerLevel } from '../db/dao/teaching-state-dao';
import {
  listActiveProblems,
  getLatestEvidenceForSyndromes,
  getLatestTeachingFocus,
  getRecentFocusHistory,
} from '../db/dao/diagnosis-dao';
import { appendTeachingHistory, getTeachingHistory } from '../db/dao/student-model-dao';
import type { TrainingRecord } from '../db/dao/student-model-dao';
import { nowSec } from '../db/index';
import { listReferencesOfSession, getPrimaryReference } from '../db/dao/reference-dao';
import { buildStudentContext } from './student-profile';
import { validateDiagnosisOutput, formatValidationErrors } from './diagnosis-validator';
import { commitDiagnosisWithHistory } from './diagnosis-service';
import { callReviewer } from './reviewer-service';
import { callEditorStream } from './editor-service';
// P4-008 批 5：Teacher 路由接入主流程
import { callTeacherStream } from './teacher-service';
// R4+R5+R6：Teacher 触发条件判断 + suggestion 写入抽到 chat-gates.ts
import {
  shouldTriggerTeacherForEditor,
  shouldTriggerTeacherForDiagnosis,
  persistTeacherSuggestion,
} from './chat-gates';
// R1：Editor observation 持久化（总是写入，便于审计 Teacher 触发阈值）
import { insertEditorObservation } from '../db/dao/editor-observation-dao';
// P3 拆分：上下文构建 + 训练结果解析抽到独立模块
import { buildReferencesContext, formatAttachedFilesContext, buildStructuredSyndromeContext } from './chat-context-builder';
import { parseTrainingResult } from './chat-training-parser';
// P2-v3 B4：focus-resolver 接线
import {
  resolveTeachingFocus,
  FOCUS_SWITCH_THRESHOLD,
} from './focus-resolver';
// DESIGN-002 B3a：phase-mapper resolver 接线（4 条规则互斥校验）
import { resolvePhaseMapper } from './phase-mapper-resolver';
// DESIGN-002 B3b：training-evaluator 输出接入对话上下文
import { buildTrainingInputForActiveSyndrome } from './training-input-builder';
import { buildEvaluationSummary } from './training-evaluator';
// re-export 保持向后兼容（测试从 ./chat-service import parseTrainingResult）
export { parseTrainingResult };
import type { AttitudeLevel, Message, TeachingPhase, TeachingSubphase } from '../types/db';
import { REVIEWER_GATE } from '@/config/shared-constants';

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

/**
 * BEGINNER-PATH-ENHANCEMENT 批次1.1：大纲诊断模式关键词检测。
 *
 * 当用户消息包含大纲/结构/章节安排等关键词时，触发 outline L2 模式，
 * 加载 outline-diagnosis skill。无状态设计——仅当轮触发，下一轮恢复原模式。
 *
 * 关键词保守匹配：避免"结构"等宽泛词误触发，使用精确组合（故事结构/剧情结构/整体结构）。
 *
 * P2 修复（代码4.5 token 经济性）：命中 OUTLINE_KEYWORDS 后再做一层轻量意图排除——
 * 若同时命中「角色塑造类意图组合」（角色/人物/反派/主角 + 扁平/立体/怎么写/塑造等），
 * 说明用户核心诉求是角色写作技巧而非大纲结构诊断，此时返回 false，避免不必要的
 * outline L2 组 5 个 skill ≈15800 tokens 加载。
 */
const OUTLINE_KEYWORDS = [
  '大纲',
  '章节安排',
  '帮我看看故事',
  '故事结构',
  '剧情结构',
  '整体结构',
  '故事规划',
  '剧情规划',
];

/**
 * 角色塑造意图命中词（两两组合判定）。
 * 第一组：角色对象（主语角色），第二组：塑造诉求（谓语/形容词诉求）。
 * 当「角色对象 AND 塑造诉求」同时出现在同一条用户消息中时，视为角色塑造类意图，
 * 即使命中大纲关键词也不切 outline L2。
 */
const ROLE_INTENT_SUBJECTS = [
  '反派',
  '主角',
  '角色',
  '人物',
  '配角',
  '这个人',
];
const ROLE_INTENT_PREDICATES = [
  '写得扁平',
  '不立体',
  '怎么写',
  '塑造',
  '写得很',
  '写得太',
  '怎么才能',
  '怎么让',
  '怎么把',
  '写得有意思',
  '写得不',
];

function detectOutlineContext(content: string): boolean {
  const keywordHit = OUTLINE_KEYWORDS.some(keyword => content.includes(keyword));
  if (!keywordHit) return false;

  // 轻量意图排除：角色对象 + 塑造诉求 两两同时命中 → 视为角色写作，不切大纲模式
  const subjectHit = ROLE_INTENT_SUBJECTS.some(s => content.includes(s));
  if (subjectHit) {
    const predicateHit = ROLE_INTENT_PREDICATES.some(p => content.includes(p));
    if (predicateHit) {
      // 例："我搭了个小故事的大纲，里面有个反派角色总写得很扁平，你帮我看看这个角色该怎么写才更有意思呀？"
      // → 命中"大纲"（OUTLINE_KEYWORDS）+ 命中"反派/角色"（SUBJECT）+ 命中"写得很/怎么写"（PREDICATE）
      // → 核心诉求是角色塑造，返回 false
      return false;
    }
  }
  return true;
}

/**
 * P2-v3 B4：从用户消息解析 focus 切换意图（teaching-strategy §3.9 学员聚焦请求话术）。
 *
 * 只解析明确的 P\d+ 编号匹配（"我想练 P001"等），代词"这个"暂不实现（需上下文理解）。
 * 不持久化到 DB，每轮重新解析。
 *
 * @returns 匹配到的症候 ID（必须在 activeProblems 中），无匹配返回 null
 */
function parseUserFocusFromMessage(
  content: string,
  activeProblems: Array<{ syndrome_id: string; syndrome_name: string }>,
): string | null {
  // 关键词模式（初版保守，后续根据实测补充）
  const patterns = [
    /我想先?解决\s*(P\d+)/i,
    /我想先?练\s*(P\d+)/i,
    /先?(?:解决|练)\s*(P\d+)/i,
    /我想练这个/,
    /先解决这个问题/,
  ];

  const activeIds = new Set(activeProblems.map((p) => p.syndrome_id));

  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match) {
      // 若匹配到 P\d+，校验是否在活跃症候池中
      if (match[1]) {
        const id = match[1].toUpperCase();
        if (activeIds.has(id)) {
          return id;
        }
        // P\d+ 不在池中，继续尝试其他模式
      }
      // 代词"这个"等暂不实现（需上下文理解）
    }
  }
  return null;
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

    let trainingSyndromeId: string | undefined;
    if (activeProblems.length > 0) {
      trainingSyndromeId = activeProblems[0].syndrome_id;
    }

    // 3. 拼接 system prompt（三级加载：L1 常驻 + L2 按需）
    const { systemPrompt, l2Mode } = buildSystemPromptV2({
      phase: options.phase,
      attitude: options.attitude,
      subphase: currentSubphase,
      isBeginner,
      isOutlineContext: detectOutlineContext(content),
    });

    // 3.1 SK-8：生产路径 system prompt 验证（不阻断流程，仅记录问题）
    const promptValidation = validatePrompt(systemPrompt);
    if (!promptValidation.valid) {
      console.error('[SystemPrompt Validation Failed]', promptValidation.errors);
    } else if (promptValidation.warnings.length > 0) {
      console.warn('[SystemPrompt Warnings]', promptValidation.warnings);
    }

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
    //
    // R11 设计意图说明：FAIL 路由不走 Editor 的原因——
    // FAIL 表示文本已有明确写作技术问题，Diagnosis 技术层诊断会直接识别症候（P001-P019），
    // 无需 Editor 叙事层再做 9 维度观察（会与 Diagnosis 重复且增加 token 成本）。
    // PASS + needs_editor=true 时才走 Editor，因为文本整体合格但需叙事层优化建议。
    // 这种不对称是设计决策，不是遗漏。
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

    // 4.3 跨轮次诊断锁定注入（若有活跃症候）—— L3 合并呈现 + P2-v3 focus 接线
    if (activeProblems.length > 0) {
      // 查询每个活跃症候最近一次的原文证据，注入到上下文
      const syndromeIds = activeProblems.map(p => p.syndrome_id);
      const evidenceMap = await getLatestEvidenceForSyndromes(sessionId, syndromeIds);

      // P2-v3 B4：focus 接线
      // 1) 读取 AI 上一轮建议的 focus
      const aiSuggestedFocusId = await getLatestTeachingFocus(sessionId);
      // 2) 读取最近 N 轮 focus 历史（供频繁切换检测）
      const focusHistory = await getRecentFocusHistory(sessionId, FOCUS_SWITCH_THRESHOLD);
      // 3) 从当前轮用户消息解析 user_focus_override
      const userFocusOverride = parseUserFocusFromMessage(content, activeProblems);

      // 4) 调用 focus-resolver 6 项校验门控
      const focusResult = resolveTeachingFocus({
        problems: activeProblems.map(p => ({
          syndrome_id: p.syndrome_id,
          syndrome_name: p.syndrome_name,
          severity: p.severity,
          confirmation_status: p.confirmation_status,
          status: 'active' as const,
          confirmed_at: p.confirmed_at,
        })),
        aiSuggestedFocusId,
        userFocusOverride,
        subphase: currentSubphase,
        focusHistory,
      });

      // 5) 若有拒绝理由，注入提示给 AI
      if (focusResult.rejectReason) {
        messages.push({
          role: 'system',
          content: `# Focus 切换提示\n\n${focusResult.rejectReason}`,
        });
        if (__DEV__) {
          console.log(
            '[FocusResolver] 注入拒绝理由:',
            focusResult.source,
            'activated=',
            focusResult.activatedFocusId,
          );
        }
      }

      if (focusResult.activatedFocusId) {
        trainingSyndromeId = focusResult.activatedFocusId;
      }

      // 4.2.7 训练评估注入（B3b：让 training-evaluator 输出进入上下文）
      // 真源：src/services/training-evaluator.ts buildEvaluationSummary
      // 数据不足时跳过（minDataInput.diagnosisCount < 2）
      // 注入位置在 L3 结构化症候详情之前（先评估再注入详情）
      const focusSyndromeId = focusResult.activatedFocusId ?? activeProblems[0].syndrome_id;
      const focusProblem = activeProblems.find(p => p.syndrome_id === focusSyndromeId);
      if (focusProblem) {
        try {
          const trainingInput = await buildTrainingInputForActiveSyndrome(
            sessionId,
            focusSyndromeId,
            {
              currentSeverity: focusProblem.severity,
              // 注：listActiveProblems 当前不返回 created_at；3c 扩展时可补全
            },
          );
          if (trainingInput) {
            const summary = buildEvaluationSummary(focusSyndromeId, trainingInput);
            if (summary.contextInjection) {
              messages.push({
                role: 'system',
                content: summary.contextInjection,
              });
              if (__DEV__) {
                console.log(
                  '[TrainingEval] 训练评估已注入，症候:',
                  focusSyndromeId,
                  '判断:',
                  summary.comprehensiveJudgment,
                );
              }
            }
          } else if (__DEV__) {
            console.log('[TrainingEval] 数据不足，跳过注入，症候:', focusSyndromeId);
          }
        } catch (e) {
          // 失败不阻断主流程（§4.4 关键约束）
          if (__DEV__) console.warn('[TrainingEval] 注入失败', e);
        }
      }

      // 6) 按激活后的 focus 加载 L3（分级注入）
      const structuredContext = buildStructuredSyndromeContext(
        activeProblems,
        evidenceMap,
        {
          focusId: focusResult.activatedFocusId,
          source: focusResult.source,
          reason: focusResult.reason,
        },
      );
      messages.push({
        role: 'system',
        content: structuredContext,
      });
      if (__DEV__) {
        console.log(
          '[L3] 结构化症候详情已注入',
          activeProblems.length,
          '条症候（含证据',
          evidenceMap.size,
          '条），focus=',
          focusResult.activatedFocusId,
          'source=',
          focusResult.source,
        );
      }

      // 7) L3 训练知识注入：训练模式下，将焦点症候的完整教学知识注入
      // 真源：src/assets/skills/training-templates-v2.ts getTrainingContent
      // 含核心本质、教学要点、常见误区、严重度判断参考、教学素材库
      if (l2Mode === 'training' && focusResult.activatedFocusId) {
        const trainingL3 = getTrainingContent([focusResult.activatedFocusId]);
        if (trainingL3) {
          messages.push({ role: 'system', content: trainingL3 });
          if (__DEV__) {
            console.log(
              '[L3-Training] 焦点症候训练知识已注入，症候:',
              focusResult.activatedFocusId,
            );
          }
        }
      }
    }

    // T-011: 4.3 FSRS 复习调度注入已移除（syndrome-scheduler 砍除）
    // 4.3 节原本调用 buildSchedulingText 把 FSRS 复习调度作为 system message 注入，
    // 现已确认 P1 阶段不需要间隔重复算法，移出 import 链避免死代码干扰

    // 4.4 临场输出约束：在所有教学内容注入后、历史对话前追加
    // 利用 LLM recency bias 确保表达密度规则不被后面的详细教学内容覆盖
    messages.push({
      role: 'system',
      content: '# 临场输出约束（最高优先级）\n\n以上注入的教学知识、症候定义、训练素材是你的内部参考，不是让你一次性念给学员听。\n每次回复遵守当前态度档位的「表达密度」规则：一次只抛一个点，示范只给最小可感知的一例，删掉所有铺垫。\n学员问题多时按优先级分轮展开，不堆叠。',
    });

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

        // R6：Teacher suggestion 写入抽到 chat-gates.ts，消除两分支重复
        if (teacherResult) {
          await persistTeacherSuggestion(teacherResult, sessionId, messageId, 'editor');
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

        // DESIGN-002 B3a: resolver 已接入，互斥校验生效
        // 真源：src/assets/skills/phase-mapper.ts 4 条决策规则
        // 改造前（B1）：suggested_phase / suggested_beginner_level 各自独立写入，无互斥校验
        // 改造后（B3a）：通过 resolvePhaseMapper 进行 4 条规则校验，再按 effective 字段写入
        if (diagnosis.suggested_phase || diagnosis.suggested_beginner_level) {
          try {
            const currentState = await getTeachingState(sessionId);
            const currentBeginnerLevel = currentState?.beginner_level ?? null;

            let consecutiveFailedTrainings = 0;
            if (currentBeginnerLevel === 'N3_DIAGNOSE') {
              try {
                const allHistory = await getTeachingHistory(sessionId);
                const focusSyndromeId = diagnosis.current_teaching_focus_id
                  ?? activeProblems[0]?.syndrome_id;
                if (focusSyndromeId) {
                  const trainingRecords = allHistory
                    .filter((r): r is TrainingRecord =>
                      r.type === 'training' && r.syndromeId === focusSyndromeId
                    )
                    .sort((a, b) => a.timestamp - b.timestamp);
                  for (let i = trainingRecords.length - 1; i >= 0; i--) {
                    if (trainingRecords[i].result === 'failed') {
                      consecutiveFailedTrainings++;
                    } else {
                      break;
                    }
                  }
                }
              } catch (e) {
                if (__DEV__) console.warn('[PhaseMapper] consecutiveFailedTrainings 计算失败', e);
              }
            }

            const resolverResult = resolvePhaseMapper({
              currentPhase: currentState?.current_phase ?? null,
              currentBeginnerLevel,
              suggestedPhase: diagnosis.suggested_phase,
              suggestedBeginnerLevel: diagnosis.suggested_beginner_level,
              consecutiveFailedTrainings,
            });

            if (resolverResult.effectivePhase) {
              await updatePhase(sessionId, resolverResult.effectivePhase);
            }
            if (resolverResult.effectiveBeginnerLevel) {
              await updateBeginnerLevel(sessionId, resolverResult.effectiveBeginnerLevel);
            }
            if (resolverResult.ignoredFields.length > 0 && __DEV__) {
              console.warn(
                '[PhaseMapper] 忽略字段:',
                resolverResult.ignoredFields.join(', '),
                '原因:',
                resolverResult.reason,
                '规则:',
                `R${resolverResult.appliedRule}`,
              );
            }
          } catch (e) {
            if (__DEV__) {
              console.warn('[PhaseMapper] resolver 执行失败', e);
            }
          }
        }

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

      // R6：Teacher suggestion 写入抽到 chat-gates.ts，消除两分支重复
      if (teacherResult) {
        await persistTeacherSuggestion(teacherResult, sessionId, messageId, 'diagnosis');
      }

      // trainingResult 基于原 displayContent（不含 Teacher 反馈，避免误触发训练结果解析）
      const trainingResult = parseTrainingResult(displayContent);
      if (trainingResult && subphase === 'FEEDBACK') {
        try {
          if (trainingSyndromeId) {
            const trainingRecord = {
              type: 'training' as const,
              syndromeId: trainingSyndromeId,
              result: trainingResult,
              timestamp: nowSec(),
              sessionId,
            };
            await appendTeachingHistory(sessionId, trainingRecord);
            if (__DEV__) {
              console.log(
                '[TrainingRecord] 已写入 teaching_history',
                '症候:', trainingSyndromeId,
                '结果:', trainingResult,
              );
            }
          }
        } catch (e) {
          if (__DEV__) console.warn('[TrainingRecord] 写入失败', e);
        }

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

// parseTrainingResult 已拆至 chat-training-parser.ts（顶部 re-export 保持向后兼容）
// smartTruncate / formatAttachedFilesContext / buildReferencesContext 已拆至 chat-context-builder.ts

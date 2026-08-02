import { insertTeacherSuggestion } from '../db/dao/teacher-suggestion-dao';
import { insertTeacherSuggestionCard, type TeacherSuggestionCardPayload } from './message-card-service';
import { TEACHER_GATE } from '@/config/shared-constants';
import type { EditorResult } from './editor-validator';
import type { Severity } from '../types/db';
import type { TeacherResult } from './teacher-validator';

/**
 * 症候代号 → 症候名称映射（卡片显示症候名而非代号）。
 * 数据源：training-templates-v2.ts 的教学知识索引表（19 个症候）。
 */
const SYNDROME_ID_TO_NAME: Record<string, string> = {
  P003: '情绪标签化',
  P004: '信息倾泻症',
  P005: '视角漂移',
  P006: '节奏停滞',
  P007: '句式节奏单一',
  P008: '语言堆砌',
  P009: '角色空心化',
  P010: 'OC 平面化',
  P011: '对话疲劳症',
  P012: '张力不足症',
  P013: '开篇平庸症',
  P014: '结尾乏力症',
  P015: '高潮疲软症',
  P016: '情节巧合过多症',
  P017: '伏笔失效症',
  P018: '人设崩塌症',
  P019: '情感失真症',
  P020: '过渡生硬症',
  P021: '跳跃叙事/过度概括症',
};

/**
 * 判断 Editor observation 是否满足 Teacher 触发条件（方案 A）。
 * - pronounced visibility 观察数 >= EDITOR_PRONOUNCED_THRESHOLD
 * - 或 against alignment 观察数 >= EDITOR_AGAINST_THRESHOLD
 *
 * R5：从 chat-service.ts 抽出并导出，便于单元测试直接覆盖。
 */
export function shouldTriggerTeacherForEditor(observation: EditorResult): boolean {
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
 *
 * R5：从 chat-service.ts 抽出并导出，便于单元测试直接覆盖。
 */
export function shouldTriggerTeacherForDiagnosis(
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
 * 持久化 Teacher suggestion（guide/train 档位且有 training_task 时写入 DB）。
 *
 * R6：从 chat-service.ts 的 Editor/Diagnosis 两分支抽出，消除重复代码。
 * DB 写入失败不影响 Teacher 输出（降级 + DEV warn）。
 *
 * @param teacherResult Teacher 校验通过的结果
 * @param sessionId 当前会话 ID
 * @param messageId 关联消息 ID
 * @param source 来源分支（'editor' 或 'diagnosis'）
 * @returns 写入成功返回 suggestionId，失败或未写入返回 null
 */
export async function persistTeacherSuggestion(
  teacherResult: TeacherResult,
  sessionId: string,
  messageId: string,
  source: 'editor' | 'diagnosis',
): Promise<string | null> {
  // 只有 guide/train 档位（有 training_task）才写入；encourage/defer 不入库
  if (
    teacherResult.teaching_decision !== 'guide' &&
    teacherResult.teaching_decision !== 'train'
  ) {
    return null;
  }
  if (!teacherResult.training_task) {
    return null;
  }

  try {
    const suggestionId = await insertTeacherSuggestion({
      session_id: sessionId,
      message_id: messageId,
      source,
      teaching_decision: teacherResult.teaching_decision,
      target_syndrome_id: teacherResult.training_task.target_syndrome_id ?? null,
      target_dimension: teacherResult.training_task.target_dimension ?? null,
      task_type: teacherResult.training_task.task_type,
      task_description: teacherResult.training_task.task_description,
      difficulty: teacherResult.training_task.difficulty,
      evaluation_criteria: teacherResult.training_task.evaluation_criteria,
    });
    if (__DEV__) console.log('[TeacherGate] suggestion 写入 DB');

    // 同步向消息流插入 teacher_suggestion 卡片（三按钮：开始练习/跳过此建议/查看详情）
    try {
      const sid = teacherResult.training_task.target_syndrome_id ?? '';
      const payload: TeacherSuggestionCardPayload = {
        suggestionId,
        syndromeId: sid,
        syndromeName: sid ? (SYNDROME_ID_TO_NAME[sid] ?? teacherResult.training_task.target_dimension ?? '') : '',
        taskDescription: teacherResult.training_task.task_description,
        difficulty: teacherResult.training_task.difficulty,
        taskType: teacherResult.training_task.task_type,
        source,
      };
      await insertTeacherSuggestionCard(sessionId, payload);
      if (__DEV__) console.log('[TeacherGate] suggestion 卡片已插入消息流');
    } catch (cardErr) {
      if (__DEV__) console.warn('[TeacherGate] suggestion 卡片插入失败', cardErr);
    }

    return suggestionId;
  } catch (e) {
    if (__DEV__) console.warn('[TeacherGate] suggestion 写入 DB 失败', e);
    return null;
  }
}

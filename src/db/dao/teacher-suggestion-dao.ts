/**
 * Teacher Suggestion DAO
 *
 * teacher_suggestion 表的增删查改。表存 Teacher Agent 的教学建议（任务级），
 * 与 active_problem（症候级）正交：active_problem 记"学员有什么问题"，
 * teacher_suggestion 记"教练给学员布置了什么训练任务"。
 *
 * 设计依据: dev-docs/research/teacher-agent-design.md §七方案 A + §九已决策
 * 模式参考: diagnosis-dao.ts（getDb/uuid/nowSec/stringifyJson 用法）
 *
 * 关键策略:
 *  - 只有 guide/train 档位（有 training_task）才写入；encourage/defer 不入库
 *    （由调用方 chat-service 过滤，DAO 本身只接受 guide/train）
 *  - 二态 active/resolved（用户决策，不加 skipped/expired）
 *  - FIFO 淘汰：同 session active 数 >= MAX_ACTIVE_PER_SESSION 时最旧的自动 resolved
 *
 * 来源: P4-008 批 6a —— Teacher Suggestion 持久化层
 */

import { getDb, uuid, nowSec, stringifyJson } from '../index';
import type { TeacherSuggestionRow, TeacherSuggestion } from '../../types/db';

/** 最大同时 active 数（防堆积，用户决策） */
const MAX_ACTIVE_PER_SESSION = 3;

/**
 * 插入一条 teacher_suggestion。
 * 如果同 session 的 active 数已达 MAX_ACTIVE_PER_SESSION，
 * 自动将最旧的 active 标记为 resolved（FIFO 淘汰）。
 *
 * R3 修复：COUNT + 淘汰 UPDATE + INSERT 三步用 withTransactionAsync 包裹，
 * 防止并发场景下出现"淘汰成功但 INSERT 失败"或"两个并发写入都看到 COUNT=3"的不一致。
 */
export async function insertTeacherSuggestion(params: {
  session_id: string;
  message_id: string;
  source: 'editor' | 'diagnosis';
  teaching_decision: 'guide' | 'train';
  target_syndrome_id?: string | null;
  target_dimension?: string | null;
  task_type: 'rewrite' | 'analyze' | 'compare' | 'generate';
  task_description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  evaluation_criteria: string[];
}): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();

  // R3：事务包裹，保证 FIFO 淘汰 + INSERT 的原子性
  await db.withTransactionAsync(async () => {
    // FIFO 淘汰：如果 active 数已达上限，将最旧的 resolved
    const activeCount = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM teacher_suggestion WHERE session_id = ? AND status = 'active'`,
      [params.session_id],
    );
    if (activeCount && activeCount.count >= MAX_ACTIVE_PER_SESSION) {
      const oldest = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM teacher_suggestion WHERE session_id = ? AND status = 'active' ORDER BY created_at ASC LIMIT 1`,
        [params.session_id],
      );
      if (oldest) {
        await db.runAsync(
          `UPDATE teacher_suggestion SET status = 'resolved', resolved_at = ? WHERE id = ?`,
          [now, oldest.id],
        );
      }
    }

    await db.runAsync(
      `INSERT INTO teacher_suggestion
         (id, session_id, message_id, source, teaching_decision,
          target_syndrome_id, target_dimension, task_type, task_description,
          difficulty, evaluation_criteria, status, created_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, NULL)`,
      [
        id,
        params.session_id,
        params.message_id,
        params.source,
        params.teaching_decision,
        params.target_syndrome_id ?? null,
        params.target_dimension ?? null,
        params.task_type,
        params.task_description,
        params.difficulty,
        stringifyJson(params.evaluation_criteria),
        now,
      ],
    );
  });

  return id;
}

/** 获取 session 的所有 active suggestion（按创建时间倒序） */
export async function getActiveSuggestions(
  sessionId: string,
): Promise<TeacherSuggestion[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TeacherSuggestionRow>(
    `SELECT * FROM teacher_suggestion WHERE session_id = ? AND status = 'active' ORDER BY created_at DESC`,
    [sessionId],
  );
  return rows.map(rowToSuggestion);
}

/** 获取 session 的所有 suggestion（含 resolved，按创建时间倒序） */
export async function getAllSuggestions(
  sessionId: string,
): Promise<TeacherSuggestion[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TeacherSuggestionRow>(
    `SELECT * FROM teacher_suggestion WHERE session_id = ? ORDER BY created_at DESC`,
    [sessionId],
  );
  return rows.map(rowToSuggestion);
}

/** 标记 suggestion 为 resolved（仅 active → resolved，已 resolved 的不重复更新） */
export async function resolveSuggestion(id: string): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  await db.runAsync(
    `UPDATE teacher_suggestion SET status = 'resolved', resolved_at = ? WHERE id = ? AND status = 'active'`,
    [now, id],
  );
}

/** 行 → 业务对象（parse JSON 字段） */
function rowToSuggestion(row: TeacherSuggestionRow): TeacherSuggestion {
  return {
    ...row,
    evaluation_criteria: JSON.parse(row.evaluation_criteria || '[]'),
  };
}

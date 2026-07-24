/**
 * Editor Observation DAO
 *
 * editor_observation 表的增删查改。表存 Editor Agent 的叙事层观察（9 维度），
 * 与 diagnosis_results（技术层诊断）正交：diagnosis_results 记"学员有什么症候"，
 * editor_observation 记"Editor 观察到什么叙事现象 + Teacher 是否被触发"。
 *
 * 设计依据: dev-docs/handover/R1-editor-observation-persistence.md
 * 模式参考: teacher-suggestion-dao.ts + diagnosis-dao.ts（getDb/uuid/nowSec/stringifyJson 用法）
 *
 * 关键策略:
 *  - Editor 返回 observation 后总是写入（即使 Teacher 未触发），便于审计阈值校准
 *  - 记录 Teacher 触发判断中间状态（pronounced_count/against_count/teacher_triggered）
 *  - 同 (session_id, message_id) 用 INSERT OR REPLACE 覆盖（Editor 重试时保留最新）
 *  - target_ref 缺省时从 session 主引用解析（与 diagnosis-dao 一致）
 *
 * 来源: R1 —— Editor Observation 持久化层
 */

import { getDb, uuid, nowSec, stringifyJson } from '../index';
import { getPrimaryReference } from './reference-dao';
import type {
  EditorObservationRow,
  PersistedEditorObservation,
  RefType,
} from '../../types/db';
import type { EditorResult } from '../../services/editor-validator';

/**
 * 插入一条 editor_observation。
 * 同一 (session_id, message_id) 已存在时用 INSERT OR REPLACE 覆盖。
 *
 * @param params.editorResult Editor 校验通过的结果
 * @param params.teacher_triggered Teacher 是否被触发（0/1）
 * @param params.pronounced_count pronounced visibility 维度数
 * @param params.against_count against alignment 维度数
 * @param params.target_ref_type 可选，缺省时从 session 主引用解析
 * @param params.target_ref_id 可选，缺省时从 session 主引用解析
 * @returns 插入的 observation id
 */
export async function insertEditorObservation(params: {
  session_id: string;
  message_id: string;
  editorResult: EditorResult;
  teacher_triggered: boolean;
  pronounced_count: number;
  against_count: number;
  target_ref_type?: RefType | null;
  target_ref_id?: string | null;
}): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();

  // 解析 target_ref（缺省时从 session 主引用取）
  let targetType: RefType | null = params.target_ref_type ?? null;
  let targetId: string | null = params.target_ref_id ?? null;
  if (!targetType || !targetId) {
    const primary = await getPrimaryReference(params.session_id);
    targetType = primary?.ref_type ?? null;
    targetId = primary?.ref_id ?? null;
  }

  await db.runAsync(
    `INSERT OR REPLACE INTO editor_observation
       (id, session_id, message_id, possible_intent, intent_confidence,
        observations, overall_impression, strengths,
        teacher_triggered, pronounced_count, against_count,
        target_ref_type, target_ref_id, timestamp, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.session_id,
      params.message_id,
      params.editorResult.possible_intent,
      params.editorResult.intent_confidence,
      stringifyJson(params.editorResult.observations),
      params.editorResult.overall_impression,
      stringifyJson(params.editorResult.strengths),
      params.teacher_triggered ? 1 : 0,
      params.pronounced_count,
      params.against_count,
      targetType,
      targetId,
      now,
      now,
    ],
  );
  return id;
}

/** 获取 session 的最近 N 条 observation（默认 20） */
export async function getRecentObservations(
  sessionId: string,
  limit = 20,
): Promise<PersistedEditorObservation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE session_id = ? ORDER BY timestamp DESC LIMIT ?`,
    [sessionId, limit],
  );
  return rows.map(rowToObservation);
}

/** 获取 session 的全部 observation（含时间正序，用于审计） */
export async function getAllObservations(
  sessionId: string,
): Promise<PersistedEditorObservation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE session_id = ? ORDER BY timestamp ASC`,
    [sessionId],
  );
  return rows.map(rowToObservation);
}

/** 根据 message_id 获取单条 observation */
export async function getObservationByMessage(
  messageId: string,
): Promise<PersistedEditorObservation | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE message_id = ? LIMIT 1`,
    [messageId],
  );
  return row ? rowToObservation(row) : null;
}

/** 根据 id 获取单条 observation */
export async function getObservationById(
  id: string,
): Promise<PersistedEditorObservation | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation WHERE id = ? LIMIT 1`,
    [id],
  );
  return row ? rowToObservation(row) : null;
}

/** 按 target_ref 聚合查询（用于成长页按书/章聚合） */
export async function getObservationsByTarget(
  refType: RefType,
  refId: string,
  limit = 50,
): Promise<PersistedEditorObservation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<EditorObservationRow>(
    `SELECT * FROM editor_observation
     WHERE target_ref_type = ? AND target_ref_id = ?
     ORDER BY timestamp DESC LIMIT ?`,
    [refType, refId, limit],
  );
  return rows.map(rowToObservation);
}

/** 统计 session 的 observation 总数 */
export async function countObservations(sessionId: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM editor_observation WHERE session_id = ?`,
    [sessionId],
  );
  return row?.count ?? 0;
}

/** 统计 session 中 Teacher 触发的 observation 数 */
export async function countTriggeredObservations(
  sessionId: string,
): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM editor_observation
     WHERE session_id = ? AND teacher_triggered = 1`,
    [sessionId],
  );
  return row?.count ?? 0;
}

/** 删除 session 的所有 observation（级联删除由 FK 处理，此函数仅作显式清理用） */
export async function deleteObservationsBySession(
  sessionId: string,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `DELETE FROM editor_observation WHERE session_id = ?`,
    [sessionId],
  );
}

/** 行 → 业务对象（parse JSON 字段，空字符串降级为空数组） */
function rowToObservation(row: EditorObservationRow): PersistedEditorObservation {
  return {
    id: row.id,
    session_id: row.session_id,
    message_id: row.message_id,
    possible_intent: row.possible_intent,
    intent_confidence: row.intent_confidence,
    observations: JSON.parse(row.observations || '[]'),
    overall_impression: row.overall_impression,
    strengths: JSON.parse(row.strengths || '[]'),
    teacher_triggered: row.teacher_triggered === 1,
    pronounced_count: row.pronounced_count,
    against_count: row.against_count,
    target_ref_type: row.target_ref_type,
    target_ref_id: row.target_ref_id,
    timestamp: row.timestamp,
    created_at: row.created_at,
  };
}

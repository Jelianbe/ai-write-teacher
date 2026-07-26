import { getDb, nowSec, uuid } from '../index';
import type { TeachingState, TeachingPhase, AttitudeLevel, BeginnerLevel } from '../../types/db';

export async function getTeachingState(sessionId: string): Promise<TeachingState | null> {
  const db = await getDb();
  return db.getFirstAsync<TeachingState>(
    `SELECT * FROM teaching_state WHERE session_id = ? LIMIT 1`,
    [sessionId],
  );
}

export async function updatePhase(
  sessionId: string,
  phase: TeachingPhase,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE teaching_state SET current_phase = ?, updated_at = ? WHERE session_id = ?`,
    [phase, nowSec(), sessionId],
  );
}

export async function updateAttitude(
  sessionId: string,
  attitude: AttitudeLevel,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE teaching_state SET attitude_level = ?, updated_at = ? WHERE session_id = ?`,
    [attitude, nowSec(), sessionId],
  );
}

export async function updateSubphase(
  sessionId: string,
  subphase: string | null,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE teaching_state SET current_subphase = ?, updated_at = ? WHERE session_id = ?`,
    [subphase, nowSec(), sessionId],
  );
}

/**
 * 更新学员零基础教学路径阶段（N0-N4）。
 * 仅提供数据存储能力，实际触发场景由未来业务逻辑实现（属 DESIGN-002 范畴）。
 */
export async function updateBeginnerLevel(
  sessionId: string,
  level: BeginnerLevel,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE teaching_state SET beginner_level = ?, updated_at = ? WHERE session_id = ?`,
    [level, nowSec(), sessionId],
  );
}

/**
 * 事务性持久化态度切换：同时更新 teaching_state.attitude_level 和
 * student_model.attitude_preference，保证两表一致（任一失败则整体回滚）。
 * student_model 行不存在时自动创建。
 */
export async function persistAttitudeTx(
  sessionId: string,
  attitude: AttitudeLevel,
): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE teaching_state SET attitude_level = ?, updated_at = ? WHERE session_id = ?`,
      [attitude, now, sessionId],
    );
    // student_model 不存在则插入
    await db.runAsync(
      `INSERT INTO student_model (id, session_id, attitude_preference, teaching_history, created_at, updated_at)
       SELECT ?, ?, ?, '[]', ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM student_model WHERE session_id = ?)`,
      [uuid(), sessionId, attitude, now, now, sessionId],
    );
    await db.runAsync(
      `UPDATE student_model SET attitude_preference = ?, updated_at = ? WHERE session_id = ?`,
      [attitude, now, sessionId],
    );
  });
}

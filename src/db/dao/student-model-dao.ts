import { getDb, uuid, nowSec, stringifyJson, parseJson } from '../index';
import type { StudentModelRow, AttitudeLevel } from '../../types/db';

export async function getStudentModel(sessionId: string): Promise<StudentModelRow | null> {
  const db = await getDb();
  return db.getFirstAsync<StudentModelRow>(
    `SELECT * FROM student_model WHERE session_id = ? LIMIT 1`,
    [sessionId],
  );
}

export async function createStudentModel(sessionId: string): Promise<string> {
  const db = await getDb();
  const id = uuid();
  const now = nowSec();
  await db.runAsync(
    `INSERT INTO student_model (id, session_id, attitude_preference, teaching_history, created_at, updated_at)
     VALUES (?, ?, NULL, '[]', ?, ?)`,
    [id, sessionId, now, now],
  );
  return id;
}

export async function updateAttitudePreference(
  sessionId: string,
  attitude: AttitudeLevel,
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE student_model SET attitude_preference = ?, updated_at = ? WHERE session_id = ?`,
    [attitude, nowSec(), sessionId],
  );
}

export async function appendTeachingHistory(
  sessionId: string,
  record: unknown,
): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ teaching_history: string }>(
    `SELECT teaching_history FROM student_model WHERE session_id = ? LIMIT 1`,
    [sessionId],
  );
  const history = parseJson<unknown[]>(row?.teaching_history ?? '[]', []);
  history.push(record);
  await db.runAsync(
    `UPDATE student_model SET teaching_history = ?, updated_at = ? WHERE session_id = ?`,
    [stringifyJson(history), nowSec(), sessionId],
  );
}

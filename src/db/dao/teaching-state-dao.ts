import { getDb, nowSec } from '../index';
import type { TeachingState, TeachingPhase, AttitudeLevel } from '../../types/db';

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

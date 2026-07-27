import { getDb, uuid, nowSec, stringifyJson, parseJson } from '../index';
import type { StudentModelRow, AttitudeLevel } from '../../types/db';
import type { OnboardingData } from '../../types/profile';

export interface DiagnosisRecord {
  type: 'diagnosis';
  syndromes: string[];
  teaching_mode?: 'socratic' | 'mirror' | 'conflict' | 'direct';
  effectiveness?: 'improved' | 'no_change' | 'worsened';
  maxSeverity: string;
  timestamp: number;
  sessionId: string;
}

export interface ConfirmationRecord {
  type: 'confirmation';
  syndromes: string[];
  syndromeName: string;
  severity?: string;
  action: 'confirmed' | 'disputed';
  timestamp: number;
  sessionId: string;
}

export interface TrainingRecord {
  type: 'training';
  syndromeId: string;
  result: 'passed' | 'partial' | 'failed';
  difficulty?: 1 | 2 | 3;
  timestamp: number;
  sessionId: string;
}

export type TeachingHistoryRecord = DiagnosisRecord | ConfirmationRecord | TrainingRecord;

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

export async function ensureStudentModel(sessionId: string): Promise<string> {
  const existing = await getStudentModel(sessionId);
  if (existing) return existing.id;
  return createStudentModel(sessionId);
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

export async function getTeachingHistory(sessionId: string): Promise<TeachingHistoryRecord[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ teaching_history: string }>(
    `SELECT teaching_history FROM student_model WHERE session_id = ? LIMIT 1`,
    [sessionId],
  );
  return parseJson<TeachingHistoryRecord[]>(row?.teaching_history ?? '[]', []);
}

export async function updateOnboardingData(
  sessionId: string,
  data: OnboardingData,
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await ensureStudentModel(sessionId);
    await db.runAsync(
      `UPDATE student_model SET onboarding_data = ?, updated_at = ? WHERE session_id = ?`,
      [stringifyJson(data), nowSec(), sessionId],
    );
  });
}

export async function getOnboardingData(sessionId: string): Promise<OnboardingData | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ onboarding_data: string }>(
    `SELECT onboarding_data FROM student_model WHERE session_id = ? LIMIT 1`,
    [sessionId],
  );
  if (!row?.onboarding_data) return null;
  return parseJson<OnboardingData | null>(row.onboarding_data, null);
}

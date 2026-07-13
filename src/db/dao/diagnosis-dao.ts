import { getDb, uuid, nowSec, stringifyJson } from '../index';
import { getPrimaryReference } from './reference-dao';
import { updateChapterDiagnosedAt } from './basic-dao';
import { validatePhaseTransition } from '../../services/phase-validator';
import type {
  DiagnosisResult,
  DiagnosisRow,
  DiagnosisSummary,
  RefType,
  Severity,
  Syndrome,
  TeachingPhase,
} from '../../types/db';

/**
 * ★ 诊断落库事务（PRD-V2.1 第 10 节，含 V2.1.1 的 target_ref）
 * 一次诊断 = 一个事务，任一步失败整体回滚：
 *   0) 解析本次诊断针对的引用（target_ref）：优先用传入值，缺省取会话主引用
 *   1) INSERT diagnosis_results（含 target_ref_type / target_ref_id）
 *   2) UPSERT active_problem（新症候→active）
 *   3) UPDATE sessions.diagnosis_summary（重算分子分母 + top_syndromes）
 *   4) UPDATE teaching_state.current_phase（若本轮有阶段迁移）
 *
 * target_ref 让成长页可按「章节 / 作品」聚合诊断（M:N 下的关键）。
 */
export async function commitDiagnosis(result: DiagnosisResult): Promise<string> {
  const db = await getDb();
  const now = nowSec();
  const diagnosisId = uuid();

  // ---------- 0. 解析 target_ref ----------
  let targetType: RefType | null = result.target_ref_type ?? null;
  let targetId: string | null = result.target_ref_id ?? null;
  if (!targetType || !targetId) {
    const primary = await getPrimaryReference(result.session_id);
    targetType = primary?.ref_type ?? null;
    targetId = primary?.ref_id ?? null;
  }

  await db.withTransactionAsync(async () => {
    // ---------- 1. INSERT diagnosis_results ----------
    await db.runAsync(
      `INSERT OR REPLACE INTO diagnosis_results
       (id, session_id, message_id, syndromes, suggested_actions,
        root_cause_analysis, next_focus, confidence, teaching_progress,
        target_ref_type, target_ref_id, timestamp, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        diagnosisId,
        result.session_id,
        result.message_id,
        stringifyJson(result.syndromes),
        stringifyJson(result.suggested_actions),
        result.root_cause_analysis ?? null,
        result.next_focus ?? null,
        result.confidence,
        null, // teaching_progress 在算完 summary 后回填
        targetType,
        targetId,
        now,
        now,
      ],
    );

    // ---------- 2. UPSERT active_problem ----------
    for (const s of result.syndromes) {
      await db.runAsync(
        `INSERT INTO active_problem
           (id, session_id, syndrome_id, syndrome_name, severity, status, created_at, resolved_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, NULL)
         ON CONFLICT(session_id, syndrome_id) DO UPDATE SET
           syndrome_name = excluded.syndrome_name,
           severity      = excluded.severity,
           status        = 'active',
           resolved_at   = NULL`,
        [uuid(), result.session_id, s.syndrome_id, s.name, s.severity, now],
      );
    }

    // ---------- 3. UPDATE sessions.diagnosis_summary ----------
    const counts = await db.getFirstAsync<{ total: number; resolved: number }>(
      `SELECT
         COUNT(*)                                             AS total,
         SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved
       FROM active_problem WHERE session_id = ?`,
      [result.session_id],
    );
    const total = counts?.total ?? 0;
    const resolved = counts?.resolved ?? 0;

    const currentPhase = await getPhase(result.session_id);
    let phase: TeachingPhase = currentPhase;
    if (result.suggested_phase) {
      if (validatePhaseTransition(currentPhase, result.suggested_phase)) {
        phase = result.suggested_phase;
      } else {
        if (__DEV__) {
          console.warn(
            `[commitDiagnosis] 拒绝不合法阶段迁移: ${currentPhase} → ${result.suggested_phase}`,
          );
        }
        // phase 保持 currentPhase，不合法迁移不写入
      }
    }

    const summary: DiagnosisSummary = {
      latest_diagnosed_at: now,
      current_phase: phase,
      total_problems: total,
      resolved_problems: resolved,
      top_syndromes: pickTopSyndromes(result.syndromes),
    };

    await db.runAsync(
      `UPDATE sessions SET diagnosis_summary = ?, updated_at = ? WHERE id = ?`,
      [stringifyJson(summary), now, result.session_id],
    );

    await db.runAsync(
      `UPDATE diagnosis_results SET teaching_progress = ? WHERE id = ?`,
      [
        stringifyJson({ currentStage: phase, resolvedIssues: resolved, totalIssues: total }),
        diagnosisId,
      ],
    );

    // ---------- 4. UPDATE teaching_state.current_phase（仅合法迁移才写）----------
    if (result.suggested_phase && phase !== currentPhase) {
      await db.runAsync(
        `UPDATE teaching_state SET current_phase = ?, updated_at = ? WHERE session_id = ?`,
        [phase, now, result.session_id],
      );
    }

    // ---------- 5. UPDATE chapters.last_diagnosed_at（仅章节引用时）----------
    if (targetType === 'chapter' && targetId) {
      await updateChapterDiagnosedAt(targetId);
    }
  });

  return diagnosisId;
}

/** 取当前阶段；teaching_state 不存在则默认 P0_ENGAGE */
async function getPhase(sessionId: string): Promise<TeachingPhase> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ current_phase: TeachingPhase }>(
    `SELECT current_phase FROM teaching_state WHERE session_id = ?`,
    [sessionId],
  );
  return row?.current_phase ?? 'P0_ENGAGE';
}

/** 取严重度最高的前 3 个症候，喂给 summary.top_syndromes */
function pickTopSyndromes(syndromes: Syndrome[]) {
  const rank: Record<string, number> = { L3: 3, L2: 2, L1: 1 };
  return [...syndromes]
    .sort((a, b) => (rank[b.severity] ?? 0) - (rank[a.severity] ?? 0))
    .slice(0, 3)
    .map((s) => ({ syndrome_id: s.syndrome_id, name: s.name, severity: s.severity }));
}

/** 把某症候标记为已解决（供后续对话判定"这个问题改好了"时调用） */
export async function resolveProblem(sessionId: string, syndromeId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE active_problem SET status = 'resolved', resolved_at = ?
     WHERE session_id = ? AND syndrome_id = ?`,
    [nowSec(), sessionId, syndromeId],
  );
}

/** 成长页：某书/章被诊断出的历史症候（按 target_ref 聚合，M:N 用）*/
export async function listDiagnosesForRef(refType: RefType, refId: string) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT id, session_id, message_id, syndromes, confidence, timestamp
       FROM diagnosis_results
      WHERE target_ref_type = ? AND target_ref_id = ?
      ORDER BY timestamp DESC`,
    [refType, refId],
  );
}

/** 跨轮次诊断锁定：取当前会话活跃症候列表（status='active'） */
export async function listActiveProblems(
  sessionId: string,
): Promise<
  Array<{ syndrome_id: string; syndrome_name: string; severity: Severity }>
> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT syndrome_id, syndrome_name, severity
       FROM active_problem
      WHERE session_id = ? AND status = 'active'
      ORDER BY severity DESC`,
    [sessionId],
  );
}

/** 取当前会话最新一条诊断结果 */
export async function getLatestDiagnosis(
  sessionId: string,
): Promise<DiagnosisRow | null> {
  const db = await getDb();
  return db.getFirstAsync<DiagnosisRow>(
    `SELECT * FROM diagnosis_results
       WHERE session_id = ?
       ORDER BY timestamp DESC
       LIMIT 1`,
    [sessionId],
  );
}

/** 取会话的诊断历史列表（按时间倒序） */
export async function listDiagnosisHistory(
  sessionId: string,
): Promise<DiagnosisRow[]> {
  const db = await getDb();
  return db.getAllAsync<DiagnosisRow>(
    `SELECT * FROM diagnosis_results
       WHERE session_id = ?
       ORDER BY timestamp DESC`,
    [sessionId],
  );
}

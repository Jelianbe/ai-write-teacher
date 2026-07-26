import { getDb, uuid, nowSec, stringifyJson } from '../index';
import { getPrimaryReference } from './reference-dao';
import { updateChapterDiagnosedAt } from './basic-dao';
import { validatePhaseTransition } from '../../utils/phase-transition';
import type {
  ConfirmationStatus,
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
 *
 * 包含记忆合并策略（Mem0 风格）：
 * - ADD:    全新症候 → 正常写入
 * - UPDATE: 同症候但严重度变化 → 正常写入（新的严重度记录）
 * - NO_OP:  同症候同严重度 → 跳过 INSERT（不追加重复记录），但 active_problem 仍更新
 *
 * 一次诊断 = 一个事务，任一步失败整体回滚：
 *   0) 解析本次诊断针对的引用（target_ref）：优先用传入值，缺省取会话主引用
 *   1) INSERT diagnosis_results（跳过 NO_OP 症候）
 *   2) UPSERT active_problem（全部症候，含 NO_OP）
 *   3) UPDATE sessions.diagnosis_summary（重算分子分母 + top_syndromes）
 *   4) UPDATE teaching_state.current_phase（若本轮有阶段迁移）
 *
 * target_ref 让成长页可按「章节 / 作品」聚合诊断（M:N 下的关键）。
 */
export async function commitDiagnosis(result: DiagnosisResult): Promise<string> {
  const db = await getDb();
  const now = nowSec();
  const diagnosisId = uuid();

  // ---------- 0. 记忆合并：识别 NO_OP 症候 ----------
  const latestRow = await db.getFirstAsync<Pick<DiagnosisRow, 'syndromes'>>(
    `SELECT syndromes FROM diagnosis_results WHERE session_id = ? ORDER BY timestamp DESC LIMIT 1`,
    [result.session_id],
  );
  const latestSyndromes: Syndrome[] = latestRow
    ? safeParseSyndromes(latestRow.syndromes)
    : [];
  const noOpSyndromeIds = new Set<string>();
  for (const s of result.syndromes) {
    const match = latestSyndromes.find(ls => ls.syndrome_id === s.syndrome_id);
    if (match && match.severity === s.severity) {
      noOpSyndromeIds.add(s.syndrome_id);
    }
  }
  const filteredSyndromes = result.syndromes.filter(
    s => !noOpSyndromeIds.has(s.syndrome_id),
  );
  if (__DEV__ && noOpSyndromeIds.size > 0) {
    console.log(
      '[MemMerge] NO_OP 症候（同症候同严重度，跳过 INSERT）:',
      [...noOpSyndromeIds].join(', '),
    );
  }

  // ---------- 0. 解析 target_ref ----------
  let targetType: RefType | null = result.target_ref_type ?? null;
  let targetId: string | null = result.target_ref_id ?? null;
  if (!targetType || !targetId) {
    const primary = await getPrimaryReference(result.session_id);
    targetType = primary?.ref_type ?? null;
    targetId = primary?.ref_id ?? null;
  }

  await db.withTransactionAsync(async () => {
    // ---------- 1. INSERT diagnosis_results（仅非 NO_OP 的症候）----------
    await db.runAsync(
      `INSERT OR REPLACE INTO diagnosis_results
       (id, session_id, message_id, syndromes, suggested_actions,
        root_cause_analysis, next_focus, feedback_summary, confidence, teaching_progress,
        target_ref_type, target_ref_id, timestamp, created_at,
        current_teaching_focus_id, focus_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        diagnosisId,
        result.session_id,
        result.message_id,
        stringifyJson(filteredSyndromes),
        stringifyJson(result.suggested_actions),
        result.root_cause_analysis ?? null,
        result.next_focus ?? null,
        result.feedback_summary ?? null,
        result.confidence,
        null,
        targetType,
        targetId,
        now,
        now,
        result.current_teaching_focus_id ?? null,
        result.focus_reason ?? null,
      ],
    );

    // ---------- 2. UPSERT active_problem（全部症候，含 NO_OP）----------
    // 注意：不强制 status='active' / resolved_at=NULL。
    // 若症候已 resolved，LLM 重诊不应自动复活——需要专门的 reactivate 流程。
    // 否则症候永远无法真正"已解决"。
    for (const s of result.syndromes) {
      await db.runAsync(
        `INSERT INTO active_problem
           (id, session_id, syndrome_id, syndrome_name, severity, status, confirmation_status, confirmed_at, created_at, resolved_at)
         VALUES (?, ?, ?, ?, ?, 'active', 'suspected', NULL, ?, NULL)
         ON CONFLICT(session_id, syndrome_id) DO UPDATE SET
           syndrome_name = excluded.syndrome_name,
           severity      = excluded.severity`,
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

/** 安全解析 syndromes JSON 字段 */
function safeParseSyndromes(raw: string): Syndrome[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * 批量把症候标记为已解决（统一 resolved_at 字段写入入口）。
 *
 * ★ Wave 6 单一 owner 重构：所有对 active_problem.resolved_at 的写入都必须经过本方法，
 *   防止 diagnosis-lock / diagnosis-service / 业务层各写各的造成 dual truth source。
 *
 * ★ T-004 修复：
 *   - 去掉 `updated_at = ?`：active_problem 表无此字段（schema.ts 中无定义），原 SQL 必抛错
 *   - 加 sessions.diagnosis_summary 重算：原代码只更新 active_problem，不重算 summary，
 *     导致前端展示的"已解决数 / 总数"长期不一致
 *
 * @returns 实际更新的行数
 */
export async function resolveSyndromesBatch(
  sessionId: string,
  syndromeIds: string[],
  resolvedAt: number = nowSec(),
): Promise<number> {
  if (syndromeIds.length === 0) return 0;
  const db = await getDb();
  const placeholders = syndromeIds.map(() => '?').join(',');
  const result = await db.runAsync(
    `UPDATE active_problem
       SET status = 'resolved', resolved_at = ?
     WHERE session_id = ? AND syndrome_id IN (${placeholders})`,
    [resolvedAt, sessionId, ...syndromeIds],
  );

  // 重算 sessions.diagnosis_summary 的 resolved_problems / total_problems
  const counts = await db.getFirstAsync<{ total: number; resolved: number }>(
    `SELECT
       COUNT(*)                                             AS total,
       SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved
     FROM active_problem WHERE session_id = ?`,
    [sessionId],
  );
  const total = counts?.total ?? 0;
  const resolved = counts?.resolved ?? 0;

  const sessionRow = await db.getFirstAsync<{ diagnosis_summary: string }>(
    `SELECT diagnosis_summary FROM sessions WHERE id = ?`,
    [sessionId],
  );
  let summary: DiagnosisSummary;
  try {
    summary = JSON.parse(sessionRow?.diagnosis_summary ?? '{}') as DiagnosisSummary;
  } catch {
    summary = {
      latest_diagnosed_at: resolvedAt,
      current_phase: 'P0_ENGAGE',
      total_problems: 0,
      resolved_problems: 0,
      top_syndromes: [],
    };
  }
  summary.total_problems = total;
  summary.resolved_problems = resolved;

  await db.runAsync(
    `UPDATE sessions SET diagnosis_summary = ?, updated_at = ? WHERE id = ?`,
    [stringifyJson(summary), resolvedAt, sessionId],
  );

  return result.changes;
}

/** 把某症候标记为已解决（供后续对话判定"这个问题改好了"时调用） */
export async function resolveProblem(sessionId: string, syndromeId: string): Promise<void> {
  await resolveSyndromesBatch(sessionId, [syndromeId]);
}

/** 学员确认诊断：记录到 teaching_history，强化症候置信度 */
export async function confirmDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
  severity: Severity,
): Promise<void> {
  const db = await getDb();
  const now = nowSec();
  await db.runAsync(
    `UPDATE active_problem SET
       severity = CASE WHEN severity < ? THEN ? ELSE severity END,
       status = 'active',
       confirmation_status = 'confirmed',
       confirmed_at = ?
     WHERE session_id = ? AND syndrome_id = ?`,
    [severity, severity, now, sessionId, syndromeId],
  );
  const { appendTeachingHistory } = await import('./student-model-dao');
  await appendTeachingHistory(sessionId, {
    type: 'confirmation',
    syndromes: [syndromeId],
    syndromeName,
    severity,
    action: 'confirmed',
    timestamp: now,
    sessionId,
  });
}

/** 学员质疑诊断：标记已解决，记录到 teaching_history */
export async function disputeDiagnosis(
  sessionId: string,
  syndromeId: string,
  syndromeName: string,
): Promise<void> {
  await resolveProblem(sessionId, syndromeId);
  const db = await getDb();
  await db.runAsync(
    `UPDATE active_problem SET
       confirmation_status = 'rejected'
     WHERE session_id = ? AND syndrome_id = ?`,
    [sessionId, syndromeId],
  );
  const { appendTeachingHistory } = await import('./student-model-dao');
  await appendTeachingHistory(sessionId, {
    type: 'confirmation',
    syndromes: [syndromeId],
    syndromeName,
    action: 'disputed',
    timestamp: nowSec(),
    sessionId,
  });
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
  Array<{ syndrome_id: string; syndrome_name: string; severity: Severity; confirmation_status: ConfirmationStatus; confirmed_at: number | null }>
> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT syndrome_id, syndrome_name, severity, confirmation_status, confirmed_at
       FROM active_problem
      WHERE session_id = ? AND status = 'active'
      ORDER BY severity DESC`,
    [sessionId],
  ) as Promise<
    Array<{ syndrome_id: string; syndrome_name: string; severity: Severity; confirmation_status: ConfirmationStatus; confirmed_at: number | null }>
  >;
}

/** 扁平化症候条目（供跨会话画像聚合使用） */
export interface SyndromeFlatEntry {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  timestamp: number;
  sessionId: string;
}

/** 获取所有诊断记录的扁平化症候列表（跨所有会话）。不传 sessionId 则全量 */
export async function getAllDiagnoses(sessionId?: string): Promise<SyndromeFlatEntry[]> {
  const db = await getDb();
  const rows = sessionId
    ? await db.getAllAsync<Pick<DiagnosisRow, 'syndromes' | 'session_id' | 'timestamp'>>(
        `SELECT syndromes, session_id, timestamp FROM diagnosis_results WHERE session_id = ? ORDER BY timestamp ASC`,
        [sessionId],
      )
    : await db.getAllAsync<Pick<DiagnosisRow, 'syndromes' | 'session_id' | 'timestamp'>>(
        `SELECT syndromes, session_id, timestamp FROM diagnosis_results ORDER BY timestamp ASC`,
      );

  const result: SyndromeFlatEntry[] = [];
  for (const row of rows) {
    let syndromes: Syndrome[] = [];
    try {
      syndromes = JSON.parse(row.syndromes);
      if (!Array.isArray(syndromes)) syndromes = [];
    } catch {
      continue;
    }
    for (const s of syndromes) {
      result.push({
        syndromeId: s.syndrome_id,
        syndromeName: s.name,
        severity: s.severity,
        timestamp: row.timestamp,
        sessionId: row.session_id,
      });
    }
  }
  return result;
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

/** 单个症候的最近一次原文证据 */
export interface SyndromeEvidence {
  /** 原文片段数组 */
  evidence: string[];
  /** 为什么是问题的解释 */
  explanation: string;
  /** 诊断时间戳（unix 秒） */
  diagnosedAt: number;
}

/**
 * 批量查询多个症候的最近一次原文证据。
 *
 * 用于跨轮次上下文注入：active_problem 表只存症候名+严重度，
 * 不存原文证据。本函数从 diagnosis_results 表联查，
 * 为每个症候找最近一条含该症候的诊断记录，取出 evidence。
 *
 * 实现：一次查询最近 20 条诊断记录（足够覆盖所有活跃症候），
 * 在 JS 层遍历匹配，避免 N 次 DB 查询。
 *
 * @returns Map<syndromeId, SyndromeEvidence>，未找到的症候不在 Map 中
 */
export async function getLatestEvidenceForSyndromes(
  sessionId: string,
  syndromeIds: string[],
): Promise<Map<string, SyndromeEvidence>> {
  if (syndromeIds.length === 0) return new Map();

  const db = await getDb();
  const rows = await db.getAllAsync<
    Pick<DiagnosisRow, 'syndromes' | 'timestamp'>
  >(
    `SELECT syndromes, timestamp FROM diagnosis_results
       WHERE session_id = ?
       ORDER BY timestamp DESC
       LIMIT 20`,
    [sessionId],
  );

  const result = new Map<string, SyndromeEvidence>();
  const remaining = new Set(syndromeIds);

  for (const row of rows) {
    if (remaining.size === 0) break;
    const syndromes = safeParseSyndromes(row.syndromes);
    for (const s of syndromes) {
      if (remaining.has(s.syndrome_id) && !result.has(s.syndrome_id)) {
        result.set(s.syndrome_id, {
          evidence: s.evidence ?? [],
          explanation: s.explanation ?? '',
          diagnosedAt: row.timestamp,
        });
        remaining.delete(s.syndrome_id);
      }
    }
  }

  return result;
}

/**
 * 取当前会话最新一条诊断的 teaching_focus_id。
 * 用于跨轮次 focus 接线：读取 AI 上一轮建议的 focus，供 focus-resolver 校验。
 *
 * @returns 最新非 null 的 current_teaching_focus_id，无则 null
 */
export async function getLatestTeachingFocus(
  sessionId: string,
): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ current_teaching_focus_id: string | null }>(
    `SELECT current_teaching_focus_id FROM diagnosis_results
      WHERE session_id = ? AND current_teaching_focus_id IS NOT NULL
      ORDER BY timestamp DESC LIMIT 1`,
    [sessionId],
  );
  return row?.current_teaching_focus_id ?? null;
}

/**
 * 取最近 N 条诊断的 teaching_focus_id（供频繁切换检测用）。
 *
 * @returns 数组，每项 { focus_id, timestamp }，按 timestamp DESC 排序
 */
export async function getRecentFocusHistory(
  sessionId: string,
  limit: number = 3,
): Promise<Array<{ focus_id: string; timestamp: number }>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    current_teaching_focus_id: string;
    timestamp: number;
  }>(
    `SELECT current_teaching_focus_id, timestamp FROM diagnosis_results
      WHERE session_id = ? AND current_teaching_focus_id IS NOT NULL
      ORDER BY timestamp DESC LIMIT ?`,
    [sessionId, limit],
  );
  return rows.map((r) => ({
    focus_id: r.current_teaching_focus_id,
    timestamp: r.timestamp,
  }));
}

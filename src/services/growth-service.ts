/**
 * 成长页面数据服务：跨会话聚合写作成长数据
 * 包括能力维度评分、写作曲线、症候历史
 */
import { getDb } from '../db';
import type { Severity, TeachingPhase } from '../types/db';

// ────────────────────────────────────────────────────────────
// 类型定义
// ────────────────────────────────────────────────────────────

/** 能力维度评分（0-100） */
export interface AbilityScore {
  dimension: string;
  score: number;
  trend: 'up' | 'down' | 'stable';
  description: string;
}

/** 写作曲线数据点 */
export interface WritingDataPoint {
  date: string;       // YYYY-MM-DD
  timestamp: number;
  wordCount: number;
  diagnosisCount: number;
}

/** 症候历史事件 */
export interface SyndromeHistoryEvent {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  eventType: 'detected' | 'resolved';
  timestamp: number;
  sessionId: string;
}

/** 成长页面总览 */
export interface GrowthOverview {
  totalWords: number;
  totalDiagnoses: number;
  totalResolved: number;
  totalActive: number;
  currentPhase: TeachingPhase;
  writingDays: number;
  firstWritingAt: number | null;
  lastWritingAt: number | null;
}

// ────────────────────────────────────────────────────────────
// 服务实现
// ────────────────────────────────────────────────────────────

/** 6 大能力维度 */
const ABILITY_DIMENSIONS = [
  { key: 'plot', label: '情节构建', description: '故事结构、节奏与冲突' },
  { key: 'character', label: '人物塑造', description: '角色立体度与动机' },
  { key: 'language', label: '语言表达', description: '用词、句式与节奏' },
  { key: 'logic', label: '逻辑连贯', description: '因果关系与衔接' },
  { key: 'emotion', label: '情感共鸣', description: '代入感与情绪传递' },
  { key: 'theme', label: '主题深度', description: '思想性与立意' },
] as const;

/**
 * 计算能力维度评分
 * 基于各维度相关症候的出现频次与解决率（0-100）
 */
export async function getAbilityScores(): Promise<AbilityScore[]> {
  const db = await getDb();

  // 按症候名分组统计：总次数、已解决次数
  const rows = await db.getAllAsync<{
    syndrome_name: string;
    total: number;
    resolved: number;
  }>(
    `SELECT
       syndrome_name,
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved
     FROM active_problem
     WHERE syndrome_name != ''
     GROUP BY syndrome_name`,
  );

  // 简化版映射：根据症候名关键词归类到 6 大维度
  const dimensionMap: Record<string, { detected: number; resolved: number }> = {};
  for (const dim of ABILITY_DIMENSIONS) {
    dimensionMap[dim.key] = { detected: 0, resolved: 0 };
  }

  // 新用户无诊断记录时返回空数组，触发 UI 空态引导文案
  if (rows.length === 0) return [];

  const classifyDimension = (syndromeName: string): string => {
    if (/情节|结构|节奏|冲突|大纲/.test(syndromeName)) return 'plot';
    if (/人物|角色|动机|心理/.test(syndromeName)) return 'character';
    if (/语言|用词|句式|描写|文风/.test(syndromeName)) return 'language';
    if (/逻辑|因果|衔接|跳跃/.test(syndromeName)) return 'logic';
    if (/情感|情绪|代入|共鸣/.test(syndromeName)) return 'emotion';
    if (/主题|立意|深度|思想/.test(syndromeName)) return 'theme';
    // 默认归入语言表达
    return 'language';
  };

  for (const row of rows) {
    const dimKey = classifyDimension(row.syndrome_name);
    dimensionMap[dimKey].detected += row.total;
    dimensionMap[dimKey].resolved += row.resolved;
  }

  return ABILITY_DIMENSIONS.map((dim) => {
    const { detected, resolved } = dimensionMap[dim.key];
    // 评分公式：基础分 80 - 检测次数 × 5 + 已解决 × 3，钳制在 [30, 95]
    let score = 80 - detected * 5 + resolved * 3;
    score = Math.max(30, Math.min(95, score));
    // 若无数据，给 70 分基线
    if (detected === 0) score = 70;

    const trend: AbilityScore['trend'] =
      resolved > 0 && resolved >= detected * 0.5 ? 'up' :
      detected > resolved ? 'down' : 'stable';

    return {
      dimension: dim.label,
      score: Math.round(score),
      trend,
      description: dim.description,
    };
  });
}

/**
 * 获取最近 14 天写作曲线
 */
export async function getWritingCurve(days = 14): Promise<WritingDataPoint[]> {
  const db = await getDb();
  const cutoff = Math.floor(Date.now() / 1000) - days * 86400;

  // 按日期聚合章节字数（chapters.updated_at）与诊断次数（diagnosis_results.timestamp）
  const chapterRows = await db.getAllAsync<{ date: string; ts: number; words: number }>(
    `SELECT
       strftime('%Y-%m-%d', updated_at, 'unixepoch') AS date,
       updated_at AS ts,
       word_count AS words
     FROM chapters
     WHERE updated_at >= ? AND word_count > 0
     ORDER BY updated_at ASC`,
    [cutoff],
  );

  const diagnosisRows = await db.getAllAsync<{ date: string; ts: number }>(
    `SELECT
       strftime('%Y-%m-%d', timestamp, 'unixepoch') AS date,
       timestamp AS ts
     FROM diagnosis_results
     WHERE timestamp >= ?
     ORDER BY timestamp ASC`,
    [cutoff],
  );

  // 按日期合并
  const byDate = new Map<string, WritingDataPoint>();

  // 新用户无写作和诊断记录时返回空数组，触发 UI 空态引导文案
  if (chapterRows.length === 0 && diagnosisRows.length === 0) return [];

  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    byDate.set(dateStr, {
      date: dateStr,
      timestamp: Math.floor(d.getTime() / 1000),
      wordCount: 0,
      diagnosisCount: 0,
    });
  }

  for (const row of chapterRows) {
    const point = byDate.get(row.date);
    if (point) point.wordCount += row.words;
  }

  for (const row of diagnosisRows) {
    const point = byDate.get(row.date);
    if (point) point.diagnosisCount += 1;
  }

  return Array.from(byDate.values());
}

/**
 * 获取症候历史事件流（最近 30 天）
 */
export async function getSyndromeHistory(days = 30): Promise<SyndromeHistoryEvent[]> {
  const db = await getDb();
  const cutoff = Math.floor(Date.now() / 1000) - days * 86400;

  const detected = await db.getAllAsync<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    ts: number;
    session_id: string;
  }>(
    `SELECT syndrome_id, syndrome_name, severity, created_at AS ts, session_id
     FROM active_problem
     WHERE created_at >= ?
     ORDER BY created_at DESC`,
    [cutoff],
  );

  const resolved = await db.getAllAsync<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    ts: number;
    session_id: string;
  }>(
    `SELECT syndrome_id, syndrome_name, severity, resolved_at AS ts, session_id
     FROM active_problem
     WHERE resolved_at IS NOT NULL AND resolved_at >= ?
     ORDER BY resolved_at DESC`,
    [cutoff],
  );

  return [
    ...detected.map((r) => ({
      syndromeId: r.syndrome_id,
      syndromeName: r.syndrome_name,
      severity: r.severity,
      eventType: 'detected' as const,
      timestamp: r.ts,
      sessionId: r.session_id,
    })),
    ...resolved.map((r) => ({
      syndromeId: r.syndrome_id,
      syndromeName: r.syndrome_name,
      severity: r.severity,
      eventType: 'resolved' as const,
      timestamp: r.ts,
      sessionId: r.session_id,
    })),
  ].sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * 获取成长总览数据
 */
export async function getGrowthOverview(): Promise<GrowthOverview> {
  const db = await getDb();

  const wordRow = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(word_count), 0) AS total FROM chapters`,
  );

  const diagRow = await db.getFirstAsync<{
    total: number;
    resolved: number;
    active: number;
  }>(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
       SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active
     FROM active_problem`,
  );

  const phaseRow = await db.getFirstAsync<{ phase: TeachingPhase }>(
    `SELECT current_phase AS phase FROM teaching_state ORDER BY updated_at DESC LIMIT 1`,
  );

  const daysRow = await db.getFirstAsync<{ days: number }>(
    `SELECT COUNT(DISTINCT strftime('%Y-%m-%d', updated_at, 'unixepoch')) AS days
     FROM chapters
     WHERE word_count > 0`,
  );

  const timeRow = await db.getFirstAsync<{ first: number | null; last: number | null }>(
    `SELECT MIN(updated_at) AS first, MAX(updated_at) AS last FROM chapters WHERE word_count > 0`,
  );

  return {
    totalWords: wordRow?.total ?? 0,
    totalDiagnoses: diagRow?.total ?? 0,
    totalResolved: diagRow?.resolved ?? 0,
    totalActive: diagRow?.active ?? 0,
    currentPhase: phaseRow?.phase ?? 'P0_ENGAGE',
    writingDays: daysRow?.days ?? 0,
    firstWritingAt: timeRow?.first ?? null,
    lastWritingAt: timeRow?.last ?? null,
  };
}
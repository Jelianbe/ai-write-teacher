import { colors } from '@/config/theme';
import { listDiagnosisHistory } from '../db/dao/diagnosis-dao';
import { getDb } from '../db/index';
import type { Syndrome, Severity } from '../types/db';

export interface SyndromeTrendPoint {
  timestamp: number;
  severity: Severity;
  diagnosisId: string;
}

export interface SyndromeTracked {
  syndrome_id: string;
  name: string;
  currentSeverity: Severity;
  firstSeen: number;
  lastSeen: number;
  occurrenceCount: number;
  trend: 'improving' | 'stable' | 'worsening';
  recentPoints: SyndromeTrendPoint[];
}

/** 跨轮次锁定的症候，用于在 diagnostic context 中注入上一轮已锁定的症候信息 */
export interface LockedSyndrome {
  syndrome_id: string;
  name: string;
  severity: Severity;
  locked_at: number;
  lock_status: 'active' | 'resolved';
}

const SEVERITY_SCORE: Record<Severity, number> = {
  L1: 1,
  L2: 2,
  L3: 3,
};

export async function loadSyndromeTrends(
  sessionId: string,
): Promise<SyndromeTracked[]> {
  const rows = await listDiagnosisHistory(sessionId);
  if (rows.length === 0) return [];

  const syndromeMap = new Map<string, SyndromeTracked>();

  for (const row of rows) {
    let syndromes: Syndrome[] = [];
    try {
      syndromes = row.syndromes ? JSON.parse(row.syndromes) : [];
    } catch {
      continue;
    }

    for (const syndrome of syndromes) {
      const key = syndrome.syndrome_id;
      const point: SyndromeTrendPoint = {
        timestamp: row.timestamp,
        severity: syndrome.severity,
        diagnosisId: row.id,
      };

      const existing = syndromeMap.get(key);
      if (existing) {
        existing.recentPoints.push(point);
        existing.occurrenceCount += 1;
        if (row.timestamp > existing.lastSeen) {
          existing.lastSeen = row.timestamp;
          existing.currentSeverity = syndrome.severity;
        }
        if (row.timestamp < existing.firstSeen) {
          existing.firstSeen = row.timestamp;
        }
      } else {
        syndromeMap.set(key, {
          syndrome_id: syndrome.syndrome_id,
          name: syndrome.name,
          currentSeverity: syndrome.severity,
          firstSeen: row.timestamp,
          lastSeen: row.timestamp,
          occurrenceCount: 1,
          trend: 'stable',
          recentPoints: [point],
        });
      }
    }
  }

  const result: SyndromeTracked[] = [];
  for (const tracked of syndromeMap.values()) {
    tracked.recentPoints.sort((a, b) => a.timestamp - b.timestamp);
    if (tracked.recentPoints.length > 5) {
      tracked.recentPoints = tracked.recentPoints.slice(-5);
    }
    tracked.trend = computeTrend(tracked.recentPoints);
    result.push(tracked);
  }

  result.sort((a, b) => {
    const sevDiff = SEVERITY_SCORE[b.currentSeverity] - SEVERITY_SCORE[a.currentSeverity];
    if (sevDiff !== 0) return sevDiff;
    return b.occurrenceCount - a.occurrenceCount;
  });

  return result;
}

function computeTrend(points: SyndromeTrendPoint[]): 'improving' | 'stable' | 'worsening' {
  if (points.length < 2) return 'stable';

  const firstHalf = points.slice(0, Math.ceil(points.length / 2));
  const secondHalf = points.slice(Math.floor(points.length / 2));

  const firstAvg = avgSeverity(firstHalf);
  const secondAvg = avgSeverity(secondHalf);
  const diff = secondAvg - firstAvg;

  if (diff <= -0.3) return 'improving';
  if (diff >= 0.3) return 'worsening';
  return 'stable';
}

function avgSeverity(points: SyndromeTrendPoint[]): number {
  if (points.length === 0) return 0;
  const sum = points.reduce((s, p) => s + SEVERITY_SCORE[p.severity], 0);
  return sum / points.length;
}

const SYNDROME_TREND_LABEL: Record<string, string> = {
  improving: '好转',
  stable: '稳定',
  worsening: '加重',
};

const SYNDROME_TREND_COLOR: Record<string, string> = {
  improving: colors.success,
  stable: colors.textTertiary,
  worsening: colors.danger,
};

export function getTrendLabel(trend: 'improving' | 'stable' | 'worsening'): string {
  return SYNDROME_TREND_LABEL[trend];
}

export function getTrendColor(trend: 'improving' | 'stable' | 'worsening'): string {
  return SYNDROME_TREND_COLOR[trend];
}

/**
 * 从 active_problem 表读取当前未解决的症候作为"锁定症候"。
 * 这些症候应在下一轮诊断的 system prompt 中被注入，维持跨轮次诊断一致性。
 */
export async function getLockedSyndromes(sessionId: string): Promise<LockedSyndrome[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    created_at: number;
    status: 'active' | 'resolved';
  }>(
    `SELECT syndrome_id, syndrome_name, severity, created_at, status
     FROM active_problem WHERE session_id = ? AND status = 'active'
     ORDER BY created_at DESC`,
    [sessionId],
  );

  return rows.map((row) => ({
    syndrome_id: row.syndrome_id,
    name: row.syndrome_name,
    severity: row.severity,
    locked_at: row.created_at,
    lock_status: row.status,
  }));
}

/**
 * 将锁定症候格式化为 system prompt 可注入的文本段落。
 * 在构建下一轮对话 context 时调用，帮助 AI 记住已在追踪的症候。
 */
export function formatLockedSyndromesForPrompt(locked: LockedSyndrome[]): string {
  if (locked.length === 0) return '';
  const lines = locked.map((s) =>
    `- ${s.syndrome_id} ${s.name} (${s.severity}) — 锁定于 ${new Date(s.locked_at * 1000).toLocaleDateString('zh-CN')}`,
  );
  return `## 已锁定症候（跨轮次一致）

以下症候已在之前的对话中被诊断并锁定。在本轮对话中你必须继续围绕这些症候展开教学，而不是重新扫描新问题。

${lines.join('\n')}

锁定规则：初始诊断完成→锁定；学员进步明显→解锁已完成症候；学员主动提出全新问题→解锁旧症候重新诊断。
`;
}

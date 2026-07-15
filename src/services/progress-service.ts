import { listActiveProblems } from '../db/dao/diagnosis-dao';
import { getTeachingState } from '../db/dao/teaching-state-dao';
import { getLockedSyndromes, type LockedSyndrome } from './syndrome-tracker.service';
import { getDb } from '../db/index';
import type { TeachingPhase, Severity, DiagnosisRow, BeginnerLevel } from '../types/db';

const beginnerLevelNames: Record<BeginnerLevel, string> = {
  N0_ENGAGE: '建立投入（零基础）',
  N1_ELEMENTS: '基础元件练习',
  N2_SCENE: '场景构建',
  N3_DIAGNOSE: '问题诊断',
  N4_INDEPENDENT: '独立创作',
};

export interface ProgressSummary {
  currentPhase: TeachingPhase;
  beginnerLevel?: BeginnerLevel | null;
  totalProblems: number;
  resolvedProblems: number;
  activeProblems: number;
  totalDiagnoses: number;
  firstDiagnosisAt: number | null;
  lastDiagnosisAt: number | null;
  lockedSyndromes: LockedSyndrome[];
}

export interface DiagnosisRecord {
  id: string;
  timestamp: number;
  syndromeCount: number;
  confidence: number;
  suggestedPhase?: TeachingPhase;
}

export interface ProblemStat {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  status: 'active' | 'resolved';
  firstDetectedAt: number;
  resolvedAt: number | null;
}

export async function getProgressSummary(sessionId: string): Promise<ProgressSummary> {
  const [teachingState, activeProblems, diagnosisStats, lockedSyndromes] = await Promise.all([
    getTeachingState(sessionId),
    listActiveProblems(sessionId),
    getDiagnosisStats(sessionId),
    getLockedSyndromes(sessionId),
  ]);

  const db = await getDb();
  const resolvedCount = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM active_problem WHERE session_id = ? AND status = 'resolved'`,
    [sessionId],
  );

  return {
    currentPhase: teachingState?.current_phase ?? 'P0_ENGAGE',
    beginnerLevel: teachingState?.beginner_level ?? null,
    totalProblems: diagnosisStats.totalProblems,
    resolvedProblems: resolvedCount?.count ?? 0,
    activeProblems: activeProblems.length,
    totalDiagnoses: diagnosisStats.totalDiagnoses,
    firstDiagnosisAt: diagnosisStats.firstDiagnosisAt,
    lastDiagnosisAt: diagnosisStats.lastDiagnosisAt,
    lockedSyndromes,
  };
}

async function getDiagnosisStats(sessionId: string): Promise<{
  totalDiagnoses: number;
  totalProblems: number;
  firstDiagnosisAt: number | null;
  lastDiagnosisAt: number | null;
}> {
  const db = await getDb();
  const stats = await db.getFirstAsync<{
    total_diagnoses: number;
    first_at: number | null;
    last_at: number | null;
  }>(
    `SELECT
       COUNT(*) AS total_diagnoses,
       MIN(timestamp) AS first_at,
       MAX(timestamp) AS last_at
     FROM diagnosis_results WHERE session_id = ?`,
    [sessionId],
  );

  const problemCount = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(DISTINCT syndrome_id) AS count FROM active_problem WHERE session_id = ?`,
    [sessionId],
  );

  return {
    totalDiagnoses: stats?.total_diagnoses ?? 0,
    totalProblems: problemCount?.count ?? 0,
    firstDiagnosisAt: stats?.first_at ?? null,
    lastDiagnosisAt: stats?.last_at ?? null,
  };
}

export async function getDiagnosisHistory(sessionId: string): Promise<DiagnosisRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<DiagnosisRow>(
    `SELECT id, timestamp, syndromes, confidence
     FROM diagnosis_results WHERE session_id = ? ORDER BY timestamp DESC`,
    [sessionId],
  );

  return rows.map((row) => {
    let syndromeCount = 0;
    try {
      const syndromes = JSON.parse(row.syndromes);
      syndromeCount = Array.isArray(syndromes) ? syndromes.length : 0;
    } catch {
      syndromeCount = 0;
    }

    return {
      id: row.id,
      timestamp: row.timestamp,
      syndromeCount,
      confidence: row.confidence,
    };
  });
}

export async function getProblemStats(sessionId: string): Promise<ProblemStat[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    syndrome_id: string;
    syndrome_name: string;
    severity: Severity;
    status: 'active' | 'resolved';
    created_at: number;
    resolved_at: number | null;
  }>(
    `SELECT syndrome_id, syndrome_name, severity, status, created_at, resolved_at
     FROM active_problem WHERE session_id = ? ORDER BY created_at DESC`,
    [sessionId],
  );

  return rows.map((row) => ({
    syndromeId: row.syndrome_id,
    syndromeName: row.syndrome_name,
    severity: row.severity,
    status: row.status,
    firstDetectedAt: row.created_at,
    resolvedAt: row.resolved_at,
  }));
}

export async function generateReport(sessionId: string): Promise<string> {
  const summary = await getProgressSummary(sessionId);
  const problemStats = await getProblemStats(sessionId);

  const phaseNames: Record<TeachingPhase, string> = {
    P0_ENGAGE: '建立投入',
    P1_WORLD: '暴露问题',
    P2_PRACTICE_LOOP: '训练循环',
    P3_TRAINING: '深度训练',
    P4_REVIEW: '复盘阶段',
  };

  const severityLabels: Record<Severity, string> = {
    L1: '轻微',
    L2: '中等',
    L3: '严重',
  };

  const formatDate = (timestamp: number | null): string => {
    if (!timestamp) return '未记录';
    return new Date(timestamp * 1000).toLocaleDateString('zh-CN');
  };

  const activeProblems = problemStats.filter((p) => p.status === 'active');
  const resolvedProblems = problemStats.filter((p) => p.status === 'resolved');

  let report = `📝 悦生写作教练 - 学习报告\n\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n\n`;
  report += `📊 学习概览\n\n`;
  report += `当前阶段：${phaseNames[summary.currentPhase]}\n`;
  if (summary.beginnerLevel) {
    report += `零基础路径：${beginnerLevelNames[summary.beginnerLevel]}\n`;
  }
  if (summary.lockedSyndromes.length > 0) {
    report += `已锁定症候：${summary.lockedSyndromes.map((s) => s.name).join('、')}\n`;
  }
  report += `诊断次数：${summary.totalDiagnoses} 次\n`;
  report += `首次诊断：${formatDate(summary.firstDiagnosisAt)}\n`;
  report += `最近诊断：${formatDate(summary.lastDiagnosisAt)}\n\n`;
  report += `━━━━━━━━━━━━━━━━━━━━\n\n`;
  report += `🎯 问题统计\n\n`;
  report += `总问题数：${summary.totalProblems}\n`;
  report += `已解决：${summary.resolvedProblems}\n`;
  report += `待改进：${summary.activeProblems}\n`;
  report += `解决率：${summary.totalProblems > 0 ? Math.round((summary.resolvedProblems / summary.totalProblems) * 100) : 0}%\n\n`;

  if (activeProblems.length > 0) {
    report += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    report += `🔴 待改进问题（${activeProblems.length}个）\n\n`;
    activeProblems.forEach((p, i) => {
      report += `${i + 1}. ${p.syndromeName}（${severityLabels[p.severity]}）\n`;
      report += `   发现时间：${formatDate(p.firstDetectedAt)}\n\n`;
    });
  }

  if (resolvedProblems.length > 0) {
    report += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    report += `🟢 已解决问题（${resolvedProblems.length}个）\n\n`;
    resolvedProblems.forEach((p, i) => {
      report += `${i + 1}. ${p.syndromeName}（${severityLabels[p.severity]}）\n`;
      report += `   发现：${formatDate(p.firstDetectedAt)}\n`;
      report += `   解决：${formatDate(p.resolvedAt)}\n\n`;
    });
  }

  report += `━━━━━━━━━━━━━━━━━━━━\n`;
  report += `✨ 继续加油，坚持写作！`;

  return report;
}
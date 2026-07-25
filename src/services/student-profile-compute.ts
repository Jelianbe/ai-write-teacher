/**
 * 学员画像 — 纯计算函数
 *
 * 从 student-profile.ts 拆出，无 IO 依赖，便于单测。
 */
import type { SyndromeFlatEntry } from '../db/dao/diagnosis-dao';
import type { Severity, Trend, ProficiencyLevel, TeachingState, SyndromeAggregation } from '../types/profile';
import { PROFICIENCY_THRESHOLDS, SYNDROME_PRIORITY_WEIGHTS } from '@/config/shared-constants';

export function severityToNumber(s: Severity): number {
  switch (s) {
    case 'L3': return 3;
    case 'L2': return 2;
    case 'L1': return 1;
  }
}

export function computeSyndromeProfile(entries: SyndromeFlatEntry[]): Record<string, SyndromeAggregation> {
  const grouped: Record<string, {
    name: string;
    severities: Severity[];
    lastSeen: number;
    sessionIds: Set<string>;
  }> = {};

  for (const e of entries) {
    if (!grouped[e.syndromeId]) {
      grouped[e.syndromeId] = {
        name: e.syndromeName,
        severities: [],
        lastSeen: 0,
        sessionIds: new Set(),
      };
    }
    grouped[e.syndromeId].severities.push(e.severity);
    grouped[e.syndromeId].lastSeen = Math.max(grouped[e.syndromeId].lastSeen, e.timestamp);
    grouped[e.syndromeId].sessionIds.add(e.sessionId);
  }

  const result: Record<string, SyndromeAggregation> = {};
  for (const [id, g] of Object.entries(grouped)) {
    const severityHistory = g.severities;
    const latestSeverity = severityHistory[severityHistory.length - 1];
    const trend = computeTrend(severityHistory);
    const teachingState = inferTeachingState(
      severityHistory.length, severityHistory, trend, latestSeverity,
    );
    result[id] = {
      syndromeId: id,
      syndromeName: g.name,
      occurrenceCount: severityHistory.length,
      severityHistory,
      latestSeverity,
      trend,
      lastSeenAt: g.lastSeen,
      sessionCount: g.sessionIds.size,
      teachingState,
    };
  }
  return result;
}

export function computeTrend(history: Severity[]): Trend {
  if (history.length < 2) return 'unknown';
  if (history.length < 4) return 'stable';

  const recent = history.slice(-2);
  const earlier = history.slice(-4, -2);
  const recentAvg = (severityToNumber(recent[0]) + severityToNumber(recent[1])) / 2;
  const earlierAvg = (severityToNumber(earlier[0]) + severityToNumber(earlier[1])) / 2;

  if (recentAvg < earlierAvg) return 'improving';
  if (recentAvg > earlierAvg) return 'worsening';
  return 'stable';
}

export function inferTeachingState(
  occurrenceCount: number,
  severityHistory: Severity[],
  trend: Trend,
  latestSeverity: Severity,
): TeachingState {
  // student-profile 输出基线状态（identified/in_progress/consolidating 三态）。
  // mastered 需要 FSRS + 训练达标率数据（由 training-evaluation.ts 覆盖深度判断）。
  if (occurrenceCount <= 2 && trend === 'unknown') {
    return 'identified';
  }

  const recent5 = severityHistory.slice(-5);
  if (recent5.length >= 3 && recent5.every(s => s === 'L1') && trend === 'improving') {
    return 'consolidating';
  }

  if (trend === 'improving' && latestSeverity === 'L1' && occurrenceCount >= 3) {
    return 'consolidating';
  }

  return 'in_progress';
}

export function inferProficiency(history: Severity[]): { level: ProficiencyLevel; confidence: number } {
  const total = history.length;

  if (total === 0) return { level: 'beginner', confidence: 0 };

  const l3Count = history.filter(s => s === 'L3').length;
  const l2Count = history.filter(s => s === 'L2').length;

  if (l3Count >= PROFICIENCY_THRESHOLDS.BEGINNER_L3_COUNT_THRESHOLD) return { level: 'beginner', confidence: Math.min(PROFICIENCY_THRESHOLDS.MAX_BEGINNER_L3_CONFIDENCE, PROFICIENCY_THRESHOLDS.BASE_BEGINNER_L3_CONFIDENCE + l3Count / total) };
  if (l2Count >= PROFICIENCY_THRESHOLDS.BEGINNER_L2_COUNT_THRESHOLD) return { level: 'beginner', confidence: Math.min(PROFICIENCY_THRESHOLDS.MAX_BEGINNER_L2_CONFIDENCE, PROFICIENCY_THRESHOLDS.BASE_BEGINNER_L2_CONFIDENCE + l2Count / total) };

  const recent5 = history.slice(-PROFICIENCY_THRESHOLDS.ADVANCED_RECENT_WINDOW);
  if (recent5.length >= PROFICIENCY_THRESHOLDS.ADVANCED_RECENT_MIN && recent5.every(s => s === 'L1')) {
    return { level: 'advanced', confidence: PROFICIENCY_THRESHOLDS.ADVANCED_CONFIDENCE };
  }

  let confidence = 0;
  if (total < PROFICIENCY_THRESHOLDS.INTERMEDIATE_LOW_SAMPLE_THRESHOLD) confidence = PROFICIENCY_THRESHOLDS.LOW_SAMPLE_CONFIDENCE;
  else if (total < PROFICIENCY_THRESHOLDS.INTERMEDIATE_MID_SAMPLE_THRESHOLD) confidence = PROFICIENCY_THRESHOLDS.MID_SAMPLE_CONFIDENCE;
  else confidence = PROFICIENCY_THRESHOLDS.HIGH_SAMPLE_CONFIDENCE;

  return { level: 'intermediate', confidence };
}

export function prioritizeSyndromes(profile: Record<string, SyndromeAggregation>): Array<{ id: string; name: string; score: number }> {
  const entries = Object.values(profile).map(agg => {
    const severityWeight = severityToNumber(agg.latestSeverity);
    const frequencyWeight = agg.occurrenceCount * SYNDROME_PRIORITY_WEIGHTS.FREQUENCY_FACTOR;
    let trendWeight = 0;
    if (agg.trend === 'worsening') trendWeight = SYNDROME_PRIORITY_WEIGHTS.TREND_WORSENING;
    else if (agg.trend === 'improving') trendWeight = SYNDROME_PRIORITY_WEIGHTS.TREND_IMPROVING;

    let teachingStateWeight = 0;
    if (agg.teachingState === 'in_progress') teachingStateWeight = SYNDROME_PRIORITY_WEIGHTS.STATE_IN_PROGRESS;
    else if (agg.teachingState === 'identified') teachingStateWeight = SYNDROME_PRIORITY_WEIGHTS.STATE_IDENTIFIED;
    else if (agg.teachingState === 'mastered') teachingStateWeight = SYNDROME_PRIORITY_WEIGHTS.STATE_MASTERED;

    const score = severityWeight * SYNDROME_PRIORITY_WEIGHTS.SEVERITY_FACTOR + frequencyWeight + trendWeight + teachingStateWeight;
    return { id: agg.syndromeId, name: agg.syndromeName, score };
  });

  return entries.sort((a, b) => b.score - a.score);
}

export function detectStagnation(
  profile: Record<string, SyndromeAggregation>,
  totalSessions: number,
): { stagnated: boolean; reason?: string } {
  if (totalSessions < PROFICIENCY_THRESHOLDS.STAGNATION_MIN_SESSIONS) return { stagnated: false };

  const totalDiagnoses = Object.values(profile).reduce(
    (sum, agg) => sum + agg.occurrenceCount, 0,
  );
  if (totalDiagnoses < PROFICIENCY_THRESHOLDS.STAGNATION_MIN_DIAGNOSES) return { stagnated: false };

  const hasImproving = Object.values(profile).some(agg => agg.trend === 'improving');
  if (hasImproving) return { stagnated: false };

  const allSeverities = Object.values(profile)
    .flatMap(agg => agg.severityHistory)
    .map(s => severityToNumber(s));
  if (allSeverities.length < PROFICIENCY_THRESHOLDS.STAGNATION_MIN_SEVERITY_HISTORY) return { stagnated: false };

  const recent2 = allSeverities.slice(-2);
  const earlier2 = allSeverities.slice(-4, -2);
  const recentAvg = (recent2[0] + recent2[1]) / 2;
  const earlierAvg = (earlier2[0] + earlier2[1]) / 2;

  if (recentAvg >= earlierAvg) {
    return { stagnated: true, reason: '连续 2 次对话无明显改善，建议调整教学方式' };
  }

  return { stagnated: false };
}

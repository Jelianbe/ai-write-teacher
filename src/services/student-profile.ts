import { getAllDiagnoses, type SyndromeFlatEntry } from '../db/dao/diagnosis-dao';
import { getDb } from '../db/index';
import { getTeachingHistory, getOnboardingData } from '../db/dao/student-model-dao';
import type { Severity, Trend, ProficiencyLevel, CognitiveStyle, SyndromeAggregation, StudentProfile, ProfileTextResult, TeachingState, OnboardingData } from '../types/profile';
import { PROFICIENCY_THRESHOLDS, SYNDROME_PRIORITY_WEIGHTS, COGNITIVE_STYLE_THRESHOLDS } from '@/config/shared-constants';

function severityToNumber(s: Severity): number {
  switch (s) {
    case 'L3': return 3;
    case 'L2': return 2;
    case 'L1': return 1;
  }
}

function computeSyndromeProfile(entries: SyndromeFlatEntry[]): Record<string, SyndromeAggregation> {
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

function computeTrend(history: Severity[]): Trend {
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


function inferTeachingState(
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

function inferProficiency(history: Severity[]): { level: ProficiencyLevel; confidence: number } {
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

function prioritizeSyndromes(profile: Record<string, SyndromeAggregation>): Array<{ id: string; name: string; score: number }> {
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

const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '轻微',
  L2: '中等',
  L3: '严重',
};

const PROFICIENCY_LABELS: Record<ProficiencyLevel, string> = {
  beginner: '初级写手',
  intermediate: '中级写手',
  advanced: '高级写手',
};

const ANALYTICAL_KEYWORDS = ['逻辑', '结构', '因果', '框架', '规则', '分析', '合理', '层次', '关系', '对比'];
const INTUITIVE_KEYWORDS = ['感觉', '体会', '画面', '共鸣', '氛围', '情绪', '感染', '代入', '味道'];

const TEACHING_STATE_LABELS: Record<TeachingState, string> = {
  identified: '刚识别',
  in_progress: '训练中',
  consolidating: '趋稳中',
  mastered: '已掌握',
};

const COGNITIVE_STYLE_LABELS: Record<CognitiveStyle, string> = {
  analytical: '分析型思维',
  intuitive: '直觉型思维',
  mixed: '混合型思维',
};

async function inferCognitiveStyle(): Promise<{ style: CognitiveStyle; confidence: number } | undefined> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ content: string }>(
    "SELECT content FROM messages WHERE role = 'user' ORDER BY timestamp, id",
  );

  if (rows.length < 2) return undefined;

  const allText = rows.map(r => r.content).join(' ');
  let analyticalCount = 0;
  let intuitiveCount = 0;

  for (const kw of ANALYTICAL_KEYWORDS) {
    const regex = new RegExp(kw, 'g');
    const matches = allText.match(regex);
    if (matches) analyticalCount += matches.length;
  }
  for (const kw of INTUITIVE_KEYWORDS) {
    const regex = new RegExp(kw, 'g');
    const matches = allText.match(regex);
    if (matches) intuitiveCount += matches.length;
  }

  const total = analyticalCount + intuitiveCount;
  if (total === 0) return undefined;

  const ratio = analyticalCount / Math.max(intuitiveCount, 1);
  let style: CognitiveStyle;
  let confidence: number;

  if (ratio >= COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_RATIO) {
    style = 'analytical';
    confidence = Math.min(COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_MAX_CONFIDENCE, COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_BASE_CONFIDENCE + total * COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_STEP_FACTOR);
  } else if (ratio <= COGNITIVE_STYLE_THRESHOLDS.INTUITIVE_RATIO) {
    style = 'intuitive';
    confidence = Math.min(COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_MAX_CONFIDENCE, COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_BASE_CONFIDENCE + total * COGNITIVE_STYLE_THRESHOLDS.ANALYTICAL_STEP_FACTOR);
  } else {
    style = 'mixed';
    confidence = Math.min(COGNITIVE_STYLE_THRESHOLDS.MIXED_MAX_CONFIDENCE, COGNITIVE_STYLE_THRESHOLDS.MIXED_BASE_CONFIDENCE + total * COGNITIVE_STYLE_THRESHOLDS.MIXED_STEP_FACTOR);
  }

  return { style, confidence };
}

function detectStagnation(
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

function formatProfileText(
  profile: StudentProfile,
  stagnation?: { stagnated: boolean; reason?: string },
  effectivenessText?: string,
  onboarding?: OnboardingData | null,
): string {
  const sections: string[] = [];
  sections.push('# 学员画像（三步推理，内部使用，不可对用户暴露编号）');
  sections.push('');

  // ── 学员初始画像 ──
  if (onboarding) {
    sections.push('【学员初始画像】');
    const profLabel = PROFICIENCY_LABELS[onboarding.proficiency];
    sections.push(`- 写作经验：${profLabel}`);
    if (onboarding.focusAreas.length > 0) {
      sections.push(`- 关注领域：${onboarding.focusAreas.join('、')}`);
    }
    const styleLabel = COGNITIVE_STYLE_LABELS[onboarding.cognitiveStyle];
    const styleDesc = onboarding.cognitiveStyle === 'analytical' ? '偏好深度讲解' : onboarding.cognitiveStyle === 'intuitive' ? '偏好快速迭代' : '边练边讲';
    sections.push(`- 学习偏好：${styleLabel}（${styleDesc}）`);
    sections.push(`- 写作目标：${onboarding.writingGoal}`);
    sections.push('');
  }

  // ── 第一步：症候演化分析 ──
  sections.push('## 第一步：症候演化分析');
  sections.push('');
  const totalSyndromes = Object.keys(profile.syndromeProfile).length;
  const totalDiagnoses = Object.values(profile.syndromeProfile)
    .reduce((sum, agg) => sum + agg.occurrenceCount, 0);
  sections.push(`从诊断历史来看，共识别 ${totalSyndromes} 个症候问题（累计 ${totalDiagnoses} 次诊断，跨 ${profile.totalSessions} 次对话）。`);
  sections.push('');

  const byState: Record<string, typeof profile.syndromeProfile[string][]> = {
    in_progress: [], consolidating: [], mastered: [], identified: [],
  };
  for (const agg of Object.values(profile.syndromeProfile)) {
    (byState[agg.teachingState] ?? byState.identified).push(agg);
  }

  for (const [state, items] of Object.entries(byState)) {
    if (items.length === 0) continue;
    sections.push(`${TEACHING_STATE_LABELS[state as TeachingState]}的症候：`);
    for (const agg of items) {
      const trail = agg.severityHistory.length >= 2
        ? `，严重度轨迹 ${agg.severityHistory.map(s => SEVERITY_LABELS[s]).join('→')}`
        : `，当前 ${SEVERITY_LABELS[agg.latestSeverity]}`;
      let trendDesc = '';
      if (agg.trend === 'improving') trendDesc = '（改善趋势）';
      else if (agg.trend === 'worsening') trendDesc = '（恶化趋势，需关注）';
      else if (agg.trend === 'stable') trendDesc = '（稳定）';
      else trendDesc = '（初现）';
      sections.push(`  - ${agg.syndromeName}：${trail}${trendDesc}`);
    }
    sections.push('');
  }

  // ── 第二步：能力等级评估 ──
  sections.push('## 第二步：能力等级评估');
  sections.push('');

  const profLabel = PROFICIENCY_LABELS[profile.proficiency];
  const profReason = buildProficiencyReason(profile);
  sections.push(`综合判断：${profLabel}（置信度 ${(profile.confidence * 100).toFixed(0)}%）`);
  sections.push(`依据：${profReason}`);
  sections.push('');

  if (profile.cognitiveStyle) {
    const styleLabel = COGNITIVE_STYLE_LABELS[profile.cognitiveStyle.style];
    sections.push(`认知风格：${styleLabel}（置信度 ${(profile.cognitiveStyle.confidence * 100).toFixed(0)}%）`);
    sections.push(`依据：基于用户历史 ${profile.cognitiveStyle.style === 'analytical' ? '分析型' : profile.cognitiveStyle.style === 'intuitive' ? '直觉型' : '混合型'} 关键词使用频率推断`);
    sections.push('');
  }

  if (stagnation?.stagnated) {
    sections.push('状态评估：停滞预警');
    sections.push(`依据：${stagnation.reason}`);
  } else if (totalDiagnoses >= 3) {
    const improvingCount = Object.values(profile.syndromeProfile)
      .filter(agg => agg.trend === 'improving').length;
    sections.push('状态评估：正常推进');
    sections.push(`依据：${improvingCount > 0 ? `${improvingCount} 个症候有改善趋势` : '已有教学记录，尚未出现停滞信号'}`);
  } else {
    sections.push('状态评估：初始阶段，数据不足');
  }
  sections.push('');

  // ── 第三步：教学策略建议 ──
  sections.push('## 第三步：教学策略建议');
  sections.push('');

  const prioritized = prioritizeSyndromes(profile.syndromeProfile);
  if (prioritized.length > 0) {
    sections.push('按优先级排序：');
    prioritized.slice(0, 3).forEach((p, i) => {
      const agg = profile.syndromeProfile[p.id];
      const reason = buildPriorityReason(agg);
      sections.push(`  ${i + 1}. ${p.name}（得分 ${p.score.toFixed(1)}）— ${reason}`);
    });
    sections.push('');
  }

  if (effectivenessText) {
    const effLines = effectivenessText.split('\n').filter(l => !l.startsWith('#') && !l.startsWith('---'));
    if (effLines.length > 0) {
      sections.push('历史策略效果参考（过去尝试的教学方式）：');
      for (const line of effLines) {
        if (line.trim()) sections.push(`  ${line}`);
      }
      sections.push('');
    }
  }

  sections.push('注意：以上三步推理由系统自动生成，仅供参考。实际教学方式请结合学员本轮的具体反馈灵活选择。');

  return sections.join('\n');
}

function buildProficiencyReason(profile: StudentProfile): string {
  const allSeverities = Object.values(profile.syndromeProfile)
    .flatMap(agg => agg.severityHistory);
  const l3Count = allSeverities.filter(s => s === 'L3').length;
  const l2Count = allSeverities.filter(s => s === 'L2').length;
  const l1Count = allSeverities.filter(s => s === 'L1').length;
  const total = allSeverities.length;

  const parts: string[] = [];
  if (total > 0) parts.push(`共 ${total} 次诊断`);
  if (l3Count > 0) parts.push(`L3（严重）${l3Count} 次`);
  if (l2Count > 0) parts.push(`L2（中等）${l2Count} 次`);
  if (l1Count > 0) parts.push(`L1（轻微）${l1Count} 次`);

  if (profile.proficiency === 'beginner') {
    return `${parts.join('，')}。频繁出现 L2/L3 严重度，判定为初级写手`;
  }
  if (profile.proficiency === 'advanced') {
    return `${parts.join('，')}。最近 3+ 次均为 L1 轻微，判定为高级写手`;
  }
  return `${parts.join('，')}。处于过渡阶段，判定为中级写手`;
}

function buildPriorityReason(agg: SyndromeAggregation): string {
  const parts: string[] = [];
  parts.push(`当前 ${SEVERITY_LABELS[agg.latestSeverity]}`);
  if (agg.trend === 'worsening') parts.push('恶化趋势');
  else if (agg.trend === 'improving') parts.push('改善趋势');
  else if (agg.trend === 'stable') parts.push('稳定');
  if (agg.teachingState === 'in_progress') parts.push('训练中');
  else if (agg.teachingState === 'consolidating') parts.push('趋稳中');
  return parts.join('，');
}

const MODE_LABELS: Record<string, string> = {
  socratic: '苏格拉底追问',
  mirror: '镜像反馈',
  conflict: '认知冲突',
  direct: '直接告知',
};

const EFFECT_LABELS: Record<string, string> = {
  improved: '有效',
  no_change: '无变化',
  worsened: '恶化',
};

export async function buildStrategyEffectiveness(sessionId: string): Promise<string> {
  const history = await getTeachingHistory(sessionId);
  const modeRecords = history.filter(
    (r): r is import('../db/dao/student-model-dao').DiagnosisRecord => r.type === 'diagnosis' && !!r.teaching_mode && !!r.effectiveness,
  );

  if (modeRecords.length < 2) return '';

  const grouped: Record<string, Array<{ mode: string; eff: string; attempts: number }>> = {};
  for (const r of modeRecords) {
    if (!r.teaching_mode) continue;
    for (const sid of r.syndromes) {
      if (!grouped[sid]) grouped[sid] = [];
      const existing = grouped[sid].find(g => g.mode === r.teaching_mode);
      if (existing) {
        existing.attempts++;
        if (r.effectiveness !== 'no_change') existing.eff = r.effectiveness!;
      } else {
        grouped[sid].push({ mode: r.teaching_mode, eff: r.effectiveness!, attempts: 1 });
      }
    }
  }

  const lines: string[] = [];
  for (const [sid, entries] of Object.entries(grouped)) {
    const tried = entries.map(e => {
      const modeLabel = MODE_LABELS[e.mode] ?? e.mode;
      const effLabel = EFFECT_LABELS[e.eff] ?? e.eff;
      return `${modeLabel} × ${e.attempts} 次（${effLabel}）`;
    });
    if (tried.length > 0) {
      const staleModes = entries.filter(e => e.attempts >= 2 && e.eff === 'no_change');
      const tip = staleModes.length > 0
        ? ` ⚠️ ${staleModes.map(s => MODE_LABELS[s.mode] ?? s.mode).join('、')} 连续无效，建议切换`
        : '';
      lines.push(`- ${sid}：${tried.join('；')}${tip}`);
    }
  }

  return lines.join('\n');
}

export async function buildStudentContext(sessionId?: string): Promise<ProfileTextResult> {
  const entries = await getAllDiagnoses(sessionId);
  const onboarding = sessionId ? await getOnboardingData(sessionId) : null;

  if (entries.length === 0 && !onboarding) {
    return {
      text: '',
      profile: {
        proficiency: 'beginner',
        confidence: 0,
        syndromeProfile: {},
        totalSessions: 0,
      },
    };
  }

  const syndromeProfile = computeSyndromeProfile(entries);

  const allSeverities = Object.values(syndromeProfile)
    .flatMap(agg => agg.severityHistory);

  const proficiency = onboarding
    ? { level: onboarding.proficiency, confidence: 0.5 }
    : inferProficiency(allSeverities);

  const cognitiveStyle = onboarding
    ? { style: onboarding.cognitiveStyle, confidence: 0.5 }
    : await inferCognitiveStyle();

  const allSessionIds = new Set(entries.map(e => e.sessionId));

  const profile: StudentProfile = {
    proficiency: proficiency.level,
    confidence: proficiency.confidence,
    cognitiveStyle: cognitiveStyle ?? undefined,
    syndromeProfile,
    totalSessions: allSessionIds.size,
  };

  const stagnation = detectStagnation(syndromeProfile, allSessionIds.size);

  // 合并策略效果到第三步
  let effectivenessText: string | undefined;
  try {
    effectivenessText = sessionId ? await buildStrategyEffectiveness(sessionId) : undefined;
  } catch { /* 效果追踪非关键，失败不阻断 */ }

  const text = formatProfileText(profile, stagnation, effectivenessText, onboarding);

  return { text, profile };
}

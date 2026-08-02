/**
 * 学员画像 — 文本格式化
 *
 * 从 student-profile.ts 拆出，负责将结构化 profile 格式化为三步推理文本。
 */
import type { Severity, ProficiencyLevel, CognitiveStyle, TeachingState, SyndromeAggregation, StudentProfile, OnboardingData } from '../types/profile';
import { prioritizeSyndromes } from './student-profile-compute';

const SEVERITY_LABELS: Record<Severity, string> = {
  L1: '轻微',
  L2: '中等',
  L3: '严重',
};

const PROFICIENCY_LABELS: Record<ProficiencyLevel, string> = {
  beginner: '零基础',
  elementary: '初级写手',
  intermediate: '中级写手',
  advanced: '高级写手',
};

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

export function formatProfileText(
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

/**
 * 学员画像 — 主入口（IO 层）
 *
 * 拆分后职责：
 * - buildStudentContext：聚合诊断历史 → 结构化 profile + 三步推理文本
 * - buildStrategyEffectiveness：聚合历史教学方式效果
 * - inferCognitiveStyle：基于历史消息推断认知风格（DB IO）
 *
 * 纯计算逻辑见 student-profile-compute.ts，文本格式化见 student-profile-format.ts。
 */
import { getAllDiagnoses } from '../db/dao/diagnosis-dao';
import { getDb } from '../db/index';
import { getTeachingHistory, getOnboardingData } from '../db/dao/student-model-dao';
import type { CognitiveStyle, ProfileTextResult, StudentProfile } from '../types/profile';
import { COGNITIVE_STYLE_THRESHOLDS } from '@/config/shared-constants';
import { computeSyndromeProfile, inferProficiency, detectStagnation } from './student-profile-compute';
import { formatProfileText } from './student-profile-format';

const ANALYTICAL_KEYWORDS = ['逻辑', '结构', '因果', '框架', '规则', '分析', '合理', '层次', '关系', '对比'];
const INTUITIVE_KEYWORDS = ['感觉', '体会', '画面', '共鸣', '氛围', '情绪', '感染', '代入', '味道'];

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
  const effectiveOnboarding = onboarding?.skipped ? null : onboarding;

  if (entries.length === 0 && !effectiveOnboarding) {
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

  const proficiency = effectiveOnboarding
    ? { level: effectiveOnboarding.proficiency, confidence: 0.5 }
    : inferProficiency(allSeverities);

  const cognitiveStyle = effectiveOnboarding
    ? { style: effectiveOnboarding.cognitiveStyle, confidence: 0.5 }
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

  const text = formatProfileText(profile, stagnation, effectivenessText, effectiveOnboarding);

  return { text, profile };
}

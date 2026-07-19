import type { AttitudeLevel, DiagnosisResult, TeachingPhase } from '../types/db';
import type { AttitudeSuggestion } from '../store/modal-store';
import { ATTITUDE_THRESHOLDS } from '@/config/shared-constants';

const ATTITUDE_ORDER: AttitudeLevel[] = ['doubao', 'yuesheng', 'sensei'];

interface AdvisorInput {
  currentAttitude: AttitudeLevel;
  currentPhase: TeachingPhase;
  diagnosis?: DiagnosisResult | null;
  messageCount: number;
  consecutivePositiveFeedback?: number;
  consecutiveNegativeFeedback?: number;
  lastSuggestionTime?: number | null;
  now?: number;
}

const COOLDOWN_MS = ATTITUDE_THRESHOLDS.SUGGESTION_COOLDOWN_MS;

export function suggestAttitudeAdjustment(input: AdvisorInput): AttitudeSuggestion | null {
  const {
    currentAttitude,
    currentPhase,
    diagnosis,
    messageCount,
    consecutivePositiveFeedback = 0,
    consecutiveNegativeFeedback = 0,
    lastSuggestionTime,
    now = Date.now(),
  } = input;

  if (messageCount < ATTITUDE_THRESHOLDS.MIN_MESSAGE_COUNT) return null;

  if (lastSuggestionTime && now - lastSuggestionTime < COOLDOWN_MS) {
    return null;
  }

  const currentIndex = ATTITUDE_ORDER.indexOf(currentAttitude);

  const avgSeverity = diagnosis && diagnosis.syndromes.length > 0
    ? diagnosis.syndromes.reduce((sum, s) => {
        const sev = s.severity === 'L3' ? 3 : s.severity === 'L2' ? 2 : 1;
        return sum + sev;
      }, 0) / diagnosis.syndromes.length
    : 0;

  const isHighPhase = currentPhase === 'P2_PRACTICE_LOOP' || currentPhase === 'P3_TRAINING';

  if (currentIndex < ATTITUDE_ORDER.length - 1) {
    const canUpgrade =
      (isHighPhase && avgSeverity >= ATTITUDE_THRESHOLDS.UPGRADE_SEVERITY_THRESHOLD && diagnosis && diagnosis.syndromes.length >= ATTITUDE_THRESHOLDS.UPGRADE_SYNDROME_COUNT) ||
      consecutiveNegativeFeedback >= ATTITUDE_THRESHOLDS.UPGRADE_NEGATIVE_FEEDBACK_COUNT ||
      (messageCount >= ATTITUDE_THRESHOLDS.UPGRADE_MESSAGE_COUNT_HIGH && isHighPhase && avgSeverity >= ATTITUDE_THRESHOLDS.UPGRADE_SEVERITY_THRESHOLD_HIGH);

    if (canUpgrade) {
      const target = ATTITUDE_ORDER[currentIndex + 1];
      return {
        direction: 'upgrade',
        targetLevel: target,
        reason: generateUpgradeReason(target, diagnosis, avgSeverity, isHighPhase),
      };
    }
  }

  if (currentIndex > 0) {
    const canDowngrade =
      consecutivePositiveFeedback >= ATTITUDE_THRESHOLDS.DOWNGRADE_POSITIVE_FEEDBACK_COUNT ||
      (avgSeverity <= ATTITUDE_THRESHOLDS.DOWNGRADE_SEVERITY_THRESHOLD && diagnosis && diagnosis.syndromes.length <= ATTITUDE_THRESHOLDS.DOWNGRADE_SYNDROME_COUNT && messageCount >= ATTITUDE_THRESHOLDS.DOWNGRADE_MESSAGE_COUNT);

    if (canDowngrade) {
      const target = ATTITUDE_ORDER[currentIndex - 1];
      return {
        direction: 'downgrade',
        targetLevel: target,
        reason: generateDowngradeReason(target, diagnosis, avgSeverity),
      };
    }
  }

  return null;
}

function generateUpgradeReason(
  target: AttitudeLevel,
  diagnosis: DiagnosisResult | null | undefined,
  avgSeverity: number,
  isHighPhase: boolean,
): string {
  const targetLabel = target === 'doubao' ? '豆包' : target === 'yuesheng' ? '月笙' : '老师';
  const reasons: string[] = [];

  if (diagnosis && diagnosis.syndromes.length >= 2) {
    reasons.push(`当前发现 ${diagnosis.syndromes.length} 个写作问题`);
  }
  if (avgSeverity >= 2) {
    reasons.push('问题严重度偏高');
  }
  if (isHighPhase) {
    reasons.push('已进入训练阶段');
  }

  const reasonText = reasons.length > 0 ? reasons.join('，') : '学习状态良好';
  return `${reasonText}，建议切换到「${targetLabel}」模式，获得更${target === 'sensei' ? '严格专业' : '有针对性'}的指导。`;
}

function generateDowngradeReason(
  target: AttitudeLevel,
  diagnosis: DiagnosisResult | null | undefined,
  avgSeverity: number,
): string {
  const targetLabel = target === 'doubao' ? '豆包' : target === 'yuesheng' ? '月笙' : '老师';
  const reasons: string[] = [];

  if (diagnosis && diagnosis.syndromes.length <= 1) {
    reasons.push('当前问题较少');
  }
  if (avgSeverity <= 1.2) {
    reasons.push('严重度较低');
  }

  const reasonText = reasons.length > 0 ? reasons.join('，') : '状态不错';
  return `${reasonText}，建议切换到「${targetLabel}」模式，保持轻松学习氛围。`;
}

export function getAttitudeLabel(level: AttitudeLevel): string {
  switch (level) {
    case 'doubao':
      return '豆包';
    case 'yuesheng':
      return '月笙';
    case 'sensei':
      return '老师';
    default:
      return '未知';
  }
}

/**
 * P1 展示层类型定义
 * 参考：dev-docs/artifacts/plans/p1-display-layer-plan.md
 */

import type { Severity, TeachingPhase } from './db';
import type { TeachingState } from './profile';

// ========== P1-1 多轮评估面板 ==========

export type EvaluationTrend = 'improving' | 'stable' | 'worsening';

export interface SyndromeEvaluationDetail {
  syndromeId: string;
  syndromeName: string;
  currentSeverity: Severity;
  previousSeverity?: Severity;
  teachingState: TeachingState;
  passCount: number;
  totalCount: number;
  trend: EvaluationTrend;
}

export interface EvaluationData {
  /** 所属评估轮次 */
  round: number;
  /** 整体趋势 */
  trend: EvaluationTrend;
  /** 本轮有效练习次数 */
  trainingCount: number;
  /** 达标率 0~1 */
  passRate: number;
  /** 相对上一轮的整体严重度变化，例如 -1 / 0 / +1 */
  severityDelta?: number;
  /** 趋势说明文案 */
  summaryText: string;
  /** 症候维度明细 */
  syndromeDetails?: SyndromeEvaluationDetail[];
  /** 报告生成时间 */
  generatedAt: number;
}

// ========== P1-2 学员画像面板 ==========

export interface SyndromeProfileItem {
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  teachingState: TeachingState;
}

export interface StudentProfileView {
  /** L1 ~ L5 */
  writerLevel: number;
  levelLabel: string;
  levelProgress?: number;
  primaryCognitiveStyle: string;
  cognitiveStyleDescription: string;
  auxiliaryStyles: string[];
  syndromeGroups: {
    in_progress: SyndromeProfileItem[];
    identified: SyndromeProfileItem[];
    consolidating: SyndromeProfileItem[];
    mastered: SyndromeProfileItem[];
  };
  recentTrends: EvaluationTrend[];
}

// ========== P1-3 ~ P1-7 弹窗 Props ==========

/** 通用 Modal Props */
export interface ModalBaseProps {
  visible: boolean;
  onClose: () => void;
}

/** P1-3 阶段升级祝贺弹窗 */
export interface PhaseUpgradeModalProps extends ModalBaseProps {
  fromPhase: TeachingPhase;
  toPhase: TeachingPhase;
  onContinue: () => void;
  onViewProfile?: () => void;
}

/** P1-4 放弃训练确认弹窗 */
export interface AbandonPracticeModalProps {
  visible: boolean;
  onContinue: () => void;
  onConfirmSkip: () => void;
}

/** P1-5 部分认同引导弹窗 */
export interface PartialAgreementModalProps {
  visible: boolean;
  syndromeId: string;
  syndromeName: string;
  severity: Severity;
  onSubmit: (feedback: string, quickOption?: string) => void;
  onSkip: () => void;
  onClose: () => void;
}

/** P1-6 阶段总结弹窗 */
export interface PhaseSummaryModalProps extends ModalBaseProps {
  result: 'passed' | 'partial' | 'failed';
  resolvedSyndromeCount: number;
  trainingCount: number;
  trend: EvaluationTrend;
  syndromeChanges?: SyndromeEvaluationDetail[];
  onContinueTraining: () => void;
  onViewProfile: () => void;
  onBackToChat: () => void;
}

/** P1-7 诊断失败提示弹窗 */
export interface DiagnosisFailedModalProps extends ModalBaseProps {
  failureCount: number;
  suggestions?: string[];
  onAddContent: () => void;
  onContinueChat: () => void;
}
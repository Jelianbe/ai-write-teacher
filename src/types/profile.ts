export type Severity = 'L1' | 'L2' | 'L3';
export type Trend = 'improving' | 'worsening' | 'stable' | 'unknown';
export type ProficiencyLevel = 'beginner' | 'elementary' | 'intermediate' | 'advanced';
export type CognitiveStyle = 'analytical' | 'intuitive' | 'mixed';
export type TeachingState = 'identified' | 'in_progress' | 'consolidating' | 'mastered';

export interface SyndromeAggregation {
  syndromeId: string;
  syndromeName: string;
  occurrenceCount: number;
  severityHistory: Severity[];
  latestSeverity: Severity;
  trend: Trend;
  lastSeenAt: number;
  sessionCount: number;
  teachingState: TeachingState;
}

export interface StudentProfile {
  proficiency: ProficiencyLevel;
  confidence: number;
  cognitiveStyle?: { style: CognitiveStyle; confidence: number };
  syndromeProfile: Record<string, SyndromeAggregation>;
  totalSessions: number;
}

export interface ProfileTextResult {
  text: string;
  profile: StudentProfile;
}

export interface OnboardingData {
  proficiency: 'beginner' | 'elementary' | 'intermediate' | 'advanced';
  focusAreas: string[];
  cognitiveStyle: 'analytical' | 'intuitive' | 'mixed';
  writingGoal: string;
  completedAt: number;
  skipped?: boolean;
}

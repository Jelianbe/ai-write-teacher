import type { TeachingPhase, AttitudeLevel } from '@/types/db';

/** Skill group classification */
export type SkillGroup = 'core' | 'attitude' | 'diagnosis' | 'coaching' | 'reference' | 'advanced' | 'teaching' | 'training';

export interface SkillMeta {
  id: string;
  group: SkillGroup;
  estimatedTokens: number;
  tokenPriority?: number;
  loadWhen: { phases: TeachingPhase[]; attitudes: AttitudeLevel[] };
}

export interface Skill {
  meta: SkillMeta;
  content: string;
}

import { meta as coreIronTriangleMeta, content as coreIronTriangleContent } from './core-iron-triangle';
import { meta as coreProductIdentityMeta, content as coreProductIdentityContent } from './core-product-identity';
import { meta as teachingStrategyMeta, content as teachingStrategyContent } from './teaching-strategy';
import { meta as phaseMapperMeta, content as phaseMapperContent } from './phase-mapper';
import { meta as scenarioRulesMeta, content as scenarioRulesContent } from './scenario-rules';
import { meta as validationRulesMeta, content as validationRulesContent } from './validation-rules';
import { meta as attitudeDoubaoMeta, content as attitudeDoubaoContent } from './attitude-doubao';
import { meta as attitudeYueshengMeta, content as attitudeYueshengContent } from './attitude-yuesheng';
import { meta as attitudeSenseiMeta, content as attitudeSenseiContent } from './attitude-sensei';
import { meta as trainingTemplatesMeta, content as trainingTemplatesContent } from './training-templates';
import { meta as trainingLoopMeta, content as trainingLoopContent } from './training-loop';
import { meta as trainingEvaluationMeta, content as trainingEvaluationContent } from './training-evaluation';
import { meta as beginnerPathMeta, content as beginnerPathContent } from './beginner-path';
import { meta as diagnosisConfirmationMeta, content as diagnosisConfirmationContent } from './diagnosis-confirmation';
import { meta as referenceDrawerMeta, content as referenceDrawerContent } from './reference-drawer';
import { meta as syndromeDiagnosisMeta, content as syndromeDiagnosisContent } from './syndrome-diagnosis';
import { meta as coachingActionsMeta, content as coachingActionsContent } from './coaching-actions';
import { meta as advancedPhasesMeta, content as advancedPhasesContent } from './advanced-phases';
import { meta as techniqueLibraryMeta, content as techniqueLibraryContent } from './technique-library';
import { meta as gapDetectorMeta, content as gapDetectorContent } from './gap-detector';
import { meta as feedbackCognitionMeta, content as feedbackCognitionContent } from './feedback-cognition';

export const SKILL_REGISTRY: Record<string, Skill> = {
  'core-iron-triangle': { meta: coreIronTriangleMeta, content: coreIronTriangleContent },
  'core-product-identity': { meta: coreProductIdentityMeta, content: coreProductIdentityContent },
  'teaching-strategy': { meta: teachingStrategyMeta, content: teachingStrategyContent },
  'phase-mapper': { meta: phaseMapperMeta, content: phaseMapperContent },
  'scenario-rules': { meta: scenarioRulesMeta, content: scenarioRulesContent },
  'validation-rules': { meta: validationRulesMeta, content: validationRulesContent },
  'attitude-doubao': { meta: attitudeDoubaoMeta, content: attitudeDoubaoContent },
  'attitude-yuesheng': { meta: attitudeYueshengMeta, content: attitudeYueshengContent },
  'attitude-sensei': { meta: attitudeSenseiMeta, content: attitudeSenseiContent },
  'training-templates': { meta: trainingTemplatesMeta, content: trainingTemplatesContent },
  'training-loop': { meta: trainingLoopMeta, content: trainingLoopContent },
  'training-evaluation': { meta: trainingEvaluationMeta, content: trainingEvaluationContent },
  'beginner-path': { meta: beginnerPathMeta, content: beginnerPathContent },
  'diagnosis-confirmation': { meta: diagnosisConfirmationMeta, content: diagnosisConfirmationContent },
  'reference-drawer': { meta: referenceDrawerMeta, content: referenceDrawerContent },
  'feedback-cognition': { meta: feedbackCognitionMeta, content: feedbackCognitionContent },
  'syndrome-diagnosis': { meta: syndromeDiagnosisMeta, content: syndromeDiagnosisContent },
  'coaching-actions': { meta: coachingActionsMeta, content: coachingActionsContent },
  'advanced-phases': { meta: advancedPhasesMeta, content: advancedPhasesContent },
  'technique-library': { meta: techniqueLibraryMeta, content: techniqueLibraryContent },
  'gap-detector': { meta: gapDetectorMeta, content: gapDetectorContent },
};

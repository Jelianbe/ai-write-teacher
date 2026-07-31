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

// ─── 三级加载相关类型（re-export from skill-layers）────────────

export {
  L1_SKILL_IDS,
  L2_SKILL_MAP,
  getL2SkillIds,
  USE_TRAINING_V2_PILOT,
  resolveL2Mode,
  SYNDROME_IDS,
  TECHNIQUE_IDS,
  type L2Mode,
  type L1SkillId,
  type SkillLoadContext,
  type L3RetrievalContext,
  type L3RetrievalResult,
  type SyndromeId,
  type TechniqueId,
} from './skill-layers';

import { meta as coreIronTriangleMeta, content as coreIronTriangleContent } from './core-iron-triangle';
import { meta as coreProductIdentityMeta, content as coreProductIdentityContent } from './core-product-identity';
import { meta as writingAnchorsMeta, content as writingAnchorsContent } from './writing-anchors';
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
import { meta as syndromeDiagnosisMeta, content as syndromeDiagnosisContent } from './syndrome-diagnosis';
import { meta as coachingActionsMeta, content as coachingActionsContent } from './coaching-actions';
import { meta as advancedPhasesMeta, content as advancedPhasesContent } from './advanced-phases';
import { meta as techniqueLibraryMeta, content as techniqueLibraryContent } from './technique-library';
import { meta as gapDetectorMeta, content as gapDetectorContent } from './gap-detector';
import { meta as feedbackCognitionMeta, content as feedbackCognitionContent } from './feedback-cognition';
import { meta as teachingModesMeta, content as teachingModesContent } from './teaching-modes';
import { meta as demonstrationMeta, content as demonstrationContent } from './demonstration';
import { meta as comparisonMeta, content as comparisonContent } from './comparison';
import { meta as textSurgeryMeta, content as textSurgeryContent } from './text-surgery';
import { meta as coachingRhythmMeta, content as coachingRhythmContent } from './coaching-rhythm';
import { meta as narrativeDesignMeta, content as narrativeDesignContent } from './narrative-design';
import { meta as plotDesignMeta, content as plotDesignContent } from './plot-design';
import { meta as revisionMethodMeta, content as revisionMethodContent } from './revision-methodology';
import { meta as readerAwarenessMeta, content as readerAwarenessContent } from './reader-awareness';
import { meta as writingStyleMeta, content as writingStyleContent } from './writing-style';
import { meta as genreGuideMeta, content as genreGuideContent } from './genre-guide';
import { meta as writerPsychologyMeta, content as writerPsychologyContent } from './writer-psychology';
import { meta as outlineDiagnosisMeta, content as outlineDiagnosisContent } from './outline-diagnosis';
import { meta as editorObservationMeta, content as editorObservationContent } from './editor-observation';
import { meta as reviewerMeta, content as reviewerContent } from './reviewer';
import { meta as teacherMeta, content as teacherContent } from './teacher';

// V2 试点 skill（默认不加载，由 USE_TRAINING_V2_PILOT 开关控制）
import { meta as trainingTemplatesV2Meta, content as trainingTemplatesV2Content } from './training-templates-v2';
import { meta as trainingLoopV2Meta, content as trainingLoopV2Content } from './training-loop-v2';
import { meta as textSurgeryV2Meta, content as textSurgeryV2Content } from './text-surgery-v2';
import { meta as coachingActionsV2Meta, content as coachingActionsV2Content } from './coaching-actions-v2';
import { meta as trainingEvaluationV2Meta, content as trainingEvaluationV2Content } from './training-evaluation-v2';

export const SKILL_REGISTRY: Record<string, Skill> = {
  'core-iron-triangle': { meta: coreIronTriangleMeta, content: coreIronTriangleContent },
  'core-product-identity': { meta: coreProductIdentityMeta, content: coreProductIdentityContent },
  'writing-anchors': { meta: writingAnchorsMeta, content: writingAnchorsContent },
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
  'feedback-cognition': { meta: feedbackCognitionMeta, content: feedbackCognitionContent },
  'syndrome-diagnosis': { meta: syndromeDiagnosisMeta, content: syndromeDiagnosisContent },
  'coaching-actions': { meta: coachingActionsMeta, content: coachingActionsContent },
  'advanced-phases': { meta: advancedPhasesMeta, content: advancedPhasesContent },
  'technique-library': { meta: techniqueLibraryMeta, content: techniqueLibraryContent },
  'teaching-modes': { meta: teachingModesMeta, content: teachingModesContent },
  'gap-detector': { meta: gapDetectorMeta, content: gapDetectorContent },
  'demonstration': { meta: demonstrationMeta, content: demonstrationContent },
  'comparison': { meta: comparisonMeta, content: comparisonContent },
  'text-surgery': { meta: textSurgeryMeta, content: textSurgeryContent },
  'coaching-rhythm': { meta: coachingRhythmMeta, content: coachingRhythmContent },
  'narrative-design': { meta: narrativeDesignMeta, content: narrativeDesignContent },
  'plot-design': { meta: plotDesignMeta, content: plotDesignContent },
  'revision-methodology': { meta: revisionMethodMeta, content: revisionMethodContent },
  'reader-awareness': { meta: readerAwarenessMeta, content: readerAwarenessContent },
  'writing-style': { meta: writingStyleMeta, content: writingStyleContent },
  'genre-guide': { meta: genreGuideMeta, content: genreGuideContent },
  'writer-psychology': { meta: writerPsychologyMeta, content: writerPsychologyContent },
  'outline-diagnosis': { meta: outlineDiagnosisMeta, content: outlineDiagnosisContent },
  'editor-observation': { meta: editorObservationMeta, content: editorObservationContent },
  'reviewer': { meta: reviewerMeta, content: reviewerContent },
  'teacher': { meta: teacherMeta, content: teacherContent },
  // V2 试点 skill（注册但默认不加载；开启 USE_TRAINING_V2_PILOT 时由 getL2SkillIds 替换 v1）
  'training-templates-v2': { meta: trainingTemplatesV2Meta, content: trainingTemplatesV2Content },
  'training-loop-v2': { meta: trainingLoopV2Meta, content: trainingLoopV2Content },
  'text-surgery-v2': { meta: textSurgeryV2Meta, content: textSurgeryV2Content },
  'coaching-actions-v2': { meta: coachingActionsV2Meta, content: coachingActionsV2Content },
  'training-evaluation-v2': { meta: trainingEvaluationV2Meta, content: trainingEvaluationV2Content },
};

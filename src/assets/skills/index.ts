export interface SkillMeta {
  id: string;
  estimatedTokens: number;
  tokenPriority?: number;
  isCoreSubset?: boolean;
  loadWhen: { phases: string[]; attitudes: string[] };
}

export interface Skill {
  meta: SkillMeta;
  content: string;
}

import { meta as coreIronTriangleMeta, content as coreIronTriangleContent } from './core-iron-triangle';
import { meta as coreProductIdentityMeta, content as coreProductIdentityContent } from './core-product-identity';
import { meta as teachingStrategyMeta, content as teachingStrategyContent } from './teaching-strategy';
import { meta as scenarioRulesMeta, content as scenarioRulesContent } from './scenario-rules';
import { meta as validationRulesMeta, content as validationRulesContent } from './validation-rules';
import { meta as attitudeDoubaoMeta, content as attitudeDoubaoContent } from './attitude-doubao';
import { meta as attitudeYueshengMeta, content as attitudeYueshengContent } from './attitude-yuesheng';
import { meta as attitudeSenseiMeta, content as attitudeSenseiContent } from './attitude-sensei';
import { meta as feedbackCognitionMeta, content as feedbackCognitionContent } from './feedback-cognition';
import { meta as referenceDrawerMeta, content as referenceDrawerContent } from './reference-drawer';

export const SKILL_REGISTRY: Record<string, Skill> = {
  'core-iron-triangle': { meta: coreIronTriangleMeta, content: coreIronTriangleContent },
  'core-product-identity': { meta: coreProductIdentityMeta, content: coreProductIdentityContent },
  'teaching-strategy': { meta: teachingStrategyMeta, content: teachingStrategyContent },
  'scenario-rules': { meta: scenarioRulesMeta, content: scenarioRulesContent },
  'validation-rules': { meta: validationRulesMeta, content: validationRulesContent },
  'attitude-doubao': { meta: attitudeDoubaoMeta, content: attitudeDoubaoContent },
  'attitude-yuesheng': { meta: attitudeYueshengMeta, content: attitudeYueshengContent },
  'attitude-sensei': { meta: attitudeSenseiMeta, content: attitudeSenseiContent },
  'feedback-cognition': { meta: feedbackCognitionMeta, content: feedbackCognitionContent },
  'reference-drawer': { meta: referenceDrawerMeta, content: referenceDrawerContent },
};

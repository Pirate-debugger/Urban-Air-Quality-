import { Type } from '@google/genai';

/**
 * Strict Gemini structured-output JSON schema for tailored 24-hour winter smog plans.
 */
export const ADVISORY_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: { type: Type.STRING },
    inversionScienceExplainer: { type: Type.STRING },
    familyProtectionAlerts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    routineBlocks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          timeWindow: { type: Type.STRING },
          phase: {
            type: Type.STRING,
            enum: ['morning_inversion', 'midday_mixing', 'evening_commute', 'overnight_sealing'],
          },
          activity: { type: Type.STRING },
          lowEmissionAction: { type: Type.STRING },
          whyItWorks: { type: Type.STRING },
          exposureReductionPct: { type: Type.NUMBER },
          priority: {
            type: Type.STRING,
            enum: ['critical', 'recommended', 'optional'],
          },
        },
        required: [
          'id',
          'timeWindow',
          'phase',
          'activity',
          'lowEmissionAction',
          'whyItWorks',
          'exposureReductionPct',
          'priority',
        ],
      },
    },
    indoorHacks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'filtration',
              'source_control',
              'sealing',
              'ventilation_timing',
              'safety_warning',
            ],
          },
          costTier: {
            type: Type.STRING,
            enum: ['zero_cost', 'low_cost', 'moderate'],
          },
          estimatedCostUsd: { type: Type.STRING },
          steps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          pm25ReductionPct: { type: Type.NUMBER },
          directImpactExplanation: { type: Type.STRING },
        },
        required: [
          'id',
          'title',
          'category',
          'costTier',
          'estimatedCostUsd',
          'steps',
          'pm25ReductionPct',
          'directImpactExplanation',
        ],
      },
    },
  },
  required: [
    'executiveSummary',
    'inversionScienceExplainer',
    'familyProtectionAlerts',
    'routineBlocks',
    'indoorHacks',
  ],
};

/**
 * Strict Gemini structured-output JSON schema for conversational Q&A replies.
 */
export const ASSISTANT_REPLY_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: { type: Type.STRING },
    keyTakeaways: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    estimatedImpactNote: { type: Type.STRING },
    suggestedFollowUps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['answer', 'keyTakeaways', 'estimatedImpactNote', 'suggestedFollowUps'],
};

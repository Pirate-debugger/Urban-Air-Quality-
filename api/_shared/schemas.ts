import { z } from 'zod';

export const SensitivityGroupSchema = z.enum([
  'general',
  'children',
  'elderly',
  'asthma_copd',
  'pregnant',
  'outdoor_worker',
]);

export const HousingTypeSchema = z.enum([
  'apartment',
  'townhouse',
  'detached_house',
  'shared_building',
]);

export const CommuteModeSchema = z.enum([
  'petrol_car',
  'diesel_car',
  'two_wheeler',
  'public_transit',
  'bicycle_walk',
  'remote_wfh',
]);

export const CookingFuelSchema = z.enum([
  'gas_lpg',
  'piped_gas',
  'induction_electric',
  'biomass_wood',
]);

export const HeatingSourceSchema = z.enum([
  'wood_fireplace',
  'coal_stove',
  'gas_furnace',
  'electric_heat_pump',
  'district_heating',
]);

export const BudgetTierSchema = z.enum(['zero_cost', 'low_cost', 'moderate']);

/** Strict request validation schema for household location, envelope, and lifestyle configuration. */
export const HouseholdProfileSchema = z
  .object({
    cityId: z.string().trim().min(1).max(64).regex(/^[a-z0-9_-]+$/),
    customLat: z.number().min(-90).max(90).optional(),
    customLon: z.number().min(-180).max(180).optional(),
    customLocationName: z.string().trim().min(1).max(80).optional(),
    householdSize: z.number().int().min(1).max(12),
    sensitivities: z.array(SensitivityGroupSchema).min(1).max(6),
    housingType: HousingTypeSchema,
    roomAreaM2: z.number().min(8).max(300),
    ceilingHeightM: z.number().min(2.0).max(5.0),
    commuteMode: CommuteModeSchema,
    dailyCommuteKm: z.number().min(0).max(150),
    cookingFuel: CookingFuelSchema,
    heatingSource: HeatingSourceSchema,
    budgetTier: BudgetTierSchema,
    lifestyleNote: z.string().trim().max(320).optional(),
  })
  .strict()
  .refine((val) => (val.customLat === undefined) === (val.customLon === undefined), {
    error: 'customLat and customLon must be provided together.',
  });

/** Strict query parameter schema for live or fallback air-quality lookups. */
export const AirQualityQuerySchema = z
  .object({
    cityId: z.string().trim().min(1).max(64).regex(/^[a-z0-9_-]+$/).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    name: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .refine((val) => (val.lat === undefined) === (val.lon === undefined), {
    error: 'lat and lon must be provided together.',
  });

/** Validation schema for plan generation requests. */
export const GeneratePlanRequestSchema = z
  .object({
    profile: HouseholdProfileSchema,
  })
  .strict();

/** Validation schema for interactive choice-impact & CADR simulations. */
export const ImpactSimulateRequestSchema = z
  .object({
    profile: HouseholdProfileSchema,
    selectedSwapIds: z.array(z.string().trim().min(1).max(64)).max(24),
    filterCadrCfm: z.number().min(0).max(800),
    weatherSealed: z.boolean(),
    indoorSourceActive: z.boolean(),
  })
  .strict();

/** Validation schema for neighborhood community-scale impact calculations. */
export const CommunityEstimateRequestSchema = z
  .object({
    cityId: z.string().trim().min(1).max(64).regex(/^[a-z0-9_-]+$/),
    participatingHouseholds: z.number().int().min(5).max(50000),
    adoptionRatePct: z.number().min(5).max(100),
    avgCommuteKmShifted: z.number().min(0).max(60),
    woodHeatingHoursAvoidedPerDay: z.number().min(0).max(12),
    sharedCleanAirRooms: z.number().int().min(1).max(200),
  })
  .strict();

export const AssistantMessageSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(1200),
    timestampIso: z.string().trim().min(1).max(40),
  })
  .strict();

export const AssistantAskRequestSchema = z
  .object({
    profile: HouseholdProfileSchema,
    question: z.string().trim().min(2).max(500),
    history: z.array(AssistantMessageSchema).max(12).default([]),
    mode: z.enum(['fast', 'detailed']).default('detailed'),
  })
  .strict();

export const GeminiRoutineBlockSchema = z
  .object({
    id: z.string().min(1).max(64),
    timeWindow: z.string().min(1).max(48),
    phase: z.enum(['morning_inversion', 'midday_mixing', 'evening_commute', 'overnight_sealing']),
    activity: z.string().min(1).max(160),
    lowEmissionAction: z.string().min(1).max(300),
    whyItWorks: z.string().min(1).max(360),
    exposureReductionPct: z.number().min(0).max(95),
    priority: z.enum(['critical', 'recommended', 'optional']),
  })
  .strict();

export const GeminiIndoorHackSchema = z
  .object({
    id: z.string().min(1).max(64),
    title: z.string().min(1).max(120),
    category: z.enum([
      'filtration',
      'source_control',
      'sealing',
      'ventilation_timing',
      'safety_warning',
    ]),
    costTier: BudgetTierSchema,
    estimatedCostUsd: z.string().min(1).max(48),
    steps: z.array(z.string().min(1).max(220)).min(1).max(5),
    pm25ReductionPct: z.number().min(0).max(95),
    directImpactExplanation: z.string().min(1).max(360),
  })
  .strict();

export const GeminiAdvisoryPayloadSchema = z
  .object({
    executiveSummary: z.string().min(10).max(600),
    inversionScienceExplainer: z.string().min(10).max(600),
    familyProtectionAlerts: z.array(z.string().min(5).max(260)).min(1).max(6),
    routineBlocks: z.array(GeminiRoutineBlockSchema).min(3).max(6),
    indoorHacks: z.array(GeminiIndoorHackSchema).min(3).max(6),
  })
  .strict();

export const GeminiAssistantReplySchema = z
  .object({
    answer: z.string().min(10).max(1800),
    keyTakeaways: z.array(z.string().min(4).max(220)).min(1).max(5),
    estimatedImpactNote: z.string().min(4).max(320),
    suggestedFollowUps: z.array(z.string().min(4).max(160)).min(1).max(4),
  })
  .strict();

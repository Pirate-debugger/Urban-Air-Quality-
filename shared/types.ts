export type AqiCategory =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous';

export type SensitivityGroup =
  | 'general'
  | 'children'
  | 'elderly'
  | 'asthma_copd'
  | 'pregnant'
  | 'outdoor_worker';

export type HousingType =
  | 'apartment'
  | 'townhouse'
  | 'detached_house'
  | 'shared_building';

export type CommuteMode =
  | 'petrol_car'
  | 'diesel_car'
  | 'two_wheeler'
  | 'public_transit'
  | 'bicycle_walk'
  | 'remote_wfh';

export type CookingFuel =
  | 'gas_lpg'
  | 'piped_gas'
  | 'induction_electric'
  | 'biomass_wood';

export type HeatingSource =
  | 'wood_fireplace'
  | 'coal_stove'
  | 'gas_furnace'
  | 'electric_heat_pump'
  | 'district_heating';

export type BudgetTier = 'zero_cost' | 'low_cost' | 'moderate';

export type InversionRisk = 'low' | 'moderate' | 'severe';

export interface HouseholdProfile {
  cityId: string;
  customLat?: number | undefined;
  customLon?: number | undefined;
  customLocationName?: string | undefined;
  householdSize: number;
  sensitivities: SensitivityGroup[];
  housingType: HousingType;
  roomAreaM2: number;
  ceilingHeightM: number;
  commuteMode: CommuteMode;
  dailyCommuteKm: number;
  cookingFuel: CookingFuel;
  heatingSource: HeatingSource;
  budgetTier: BudgetTier;
  lifestyleNote?: string | undefined;
}

export interface HourlyReading {
  hour: number;
  isoTime: string;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co: number;
  usAqi: number;
  tempC: number;
  humidityPct: number;
  windKmh: number;
  boundaryLayerM: number;
  inversionRisk: InversionRisk;
}

export interface VentilationWindow {
  startHour: number;
  endHour: number;
  avgPm25: number;
  avgBoundaryLayerM: number;
  reason: string;
}

export interface InversionWindow {
  startHour: number;
  endHour: number;
  peakPm25: number;
  minBoundaryLayerM: number;
  reason: string;
}

export interface AirQualitySnapshot {
  locationName: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: 'open_meteo_live' | 'regional_winter_profile';
  fetchedAtIso: string;
  current: HourlyReading & {
    category: AqiCategory;
    whoPm25Multiple: number;
    dominantPollutant: 'PM2.5' | 'PM10' | 'NO2' | 'O3';
  };
  hourly: HourlyReading[];
  bestVentilationWindow: VentilationWindow;
  peakInversionWindow: InversionWindow;
  winterSmogDriverSummary: string;
}

export interface CityPreset {
  id: string;
  name: string;
  country: string;
  regionLabel: string;
  latitude: number;
  longitude: number;
  timezone: string;
  typicalWinterDriver: string;
  baselinePm25: number;
  baselinePm10: number;
  baselineNo2: number;
  baselineO3: number;
  baselineCoMgM3: number;
  tempC: number;
  humidityPct: number;
  windKmh: number;
  minBoundaryLayerM: number;
  maxBoundaryLayerM: number;
}

export interface RoutineBlock {
  id: string;
  timeWindow: string;
  phase: 'morning_inversion' | 'midday_mixing' | 'evening_commute' | 'overnight_sealing';
  activity: string;
  lowEmissionAction: string;
  whyItWorks: string;
  exposureReductionPct: number;
  priority: 'critical' | 'recommended' | 'optional';
}

export interface IndoorHackRecommendation {
  id: string;
  title: string;
  category: 'filtration' | 'source_control' | 'sealing' | 'ventilation_timing' | 'safety_warning';
  costTier: BudgetTier;
  estimatedCostUsd: string;
  steps: string[];
  pm25ReductionPct: number;
  directImpactExplanation: string;
}

export interface SustainableSwap {
  id: string;
  domain: 'commute' | 'cooking' | 'heating' | 'indoor_air' | 'community';
  currentPractice: string;
  alternative: string;
  feasibilityTier: BudgetTier;
  dailyPm25AvoidedGrams: number;
  dailyNoxAvoidedGrams: number;
  dailyCo2eAvoidedKg: number;
  dailyInhaledPm25SavedUg: number;
  monthlyCostDeltaUsd: number;
  directImpactExplanation: string;
  defaultSelected: boolean;
}

export interface IndoorDecayPoint {
  minute: number;
  baselinePm25: number;
  withHackPm25: number;
  whoGuidelinePm25: number;
}

export interface ImpactLedger {
  baselineDailyInhaledUg: number;
  optimizedDailyInhaledUg: number;
  inhaledReductionUg: number;
  inhaledReductionPct: number;
  cigaretteEquivBefore: number;
  cigaretteEquivAfter: number;
  cigaretteEquivAvoided: number;
  dailyPm25EmissionsAvoidedG: number;
  dailyNoxEmissionsAvoidedG: number;
  dailyCo2eAvoidedKg: number;
  winterSeasonCo2eAvoidedKg: number;
  monthlyNetSavingsUsd: number;
  minutesToWhoSafeIndoor: number | null;
  decayCurve: IndoorDecayPoint[];
}

export interface IndoorSimulationParams {
  outdoorPm25: number;
  roomAreaM2: number;
  ceilingHeightM: number;
  filterCadrCfm: number;
  weatherSealed: boolean;
  indoorSourceActive: boolean;
}

export interface CommunityEstimateInput {
  cityId: string;
  participatingHouseholds: number;
  adoptionRatePct: number;
  avgCommuteKmShifted: number;
  woodHeatingHoursAvoidedPerDay: number;
  sharedCleanAirRooms: number;
}

export interface CommunityActionItem {
  id: string;
  title: string;
  organizerRole: string;
  directCommunityImpact: string;
}

export interface CommunityEstimate {
  participatingHouseholds: number;
  effectiveHouseholds: number;
  adoptionRatePct: number;
  dailyNeighborhoodPm25AvoidedKg: number;
  winterSeasonPm25AvoidedKg: number;
  dailyNeighborhoodNoxAvoidedKg: number;
  winterSeasonCo2eAvoidedTons: number;
  estimatedAmbientPm25DropPct: number;
  schoolRecessAdvisory: string;
  cleanAirRefugeCapacityPeople: number;
  communityActions: CommunityActionItem[];
}

export type AdvisoryEngineKind = 'gemini-3.8-flash' | 'gemini-3.5-flash-lite' | 'physics_fallback';

export interface TailoredAdvisoryPlan {
  generatedAtIso: string;
  engine: AdvisoryEngineKind;
  modelLabel: string;
  cacheHit: boolean;
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
  };
  executiveSummary: string;
  inversionScienceExplainer: string;
  familyProtectionAlerts: string[];
  routineBlocks: RoutineBlock[];
  indoorHacks: IndoorHackRecommendation[];
  sustainableSwaps: SustainableSwap[];
  impactLedger: ImpactLedger;
}

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
  timestampIso: string;
}

export interface AssistantReply {
  answer: string;
  keyTakeaways: string[];
  estimatedImpactNote: string;
  suggestedFollowUps: string[];
  engine: AdvisoryEngineKind;
  safetyFlagged: boolean;
}

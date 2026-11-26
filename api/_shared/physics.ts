import type {
  AirQualitySnapshot,
  AqiCategory,
  CityPreset,
  HourlyReading,
  HouseholdProfile,
  ImpactLedger,
  IndoorDecayPoint,
  IndoorSimulationParams,
  InversionRisk,
  InversionWindow,
  SustainableSwap,
  VentilationWindow,
} from './types.js';

export const WHO_PM25_24H_GUIDELINE_UG_M3 = 15;
export const CIGARETTE_PM25_24H_EQUIV_UG_M3 = 22;
export const WINTER_SEASON_DAYS = 90;

interface Breakpoint {
  readonly cLow: number;
  readonly cHigh: number;
  readonly iLow: number;
  readonly iHigh: number;
}

/**
 * Official US EPA 2024 Revised PM2.5 AQI breakpoints (ug/m3).
 */
const PM25_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 400 },
  { cLow: 325.5, cHigh: 500.4, iLow: 401, iHigh: 500 },
];

/**
 * US EPA PM10 AQI breakpoints (ug/m3).
 */
const PM10_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 504, iLow: 301, iHigh: 400 },
  { cLow: 505, cHigh: 604, iLow: 401, iHigh: 500 },
];

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function interpolateBreakpoints(
  concentration: number,
  breakpoints: readonly Breakpoint[],
  precision: number,
): number {
  const clamped = Math.max(0, concentration);
  const rounded = roundTo(clamped, precision);

  for (const bp of breakpoints) {
    if (rounded <= bp.cHigh) {
      const spanC = bp.cHigh - bp.cLow;
      if (spanC <= 0) return bp.iLow;
      const ratio = (rounded - bp.cLow) / spanC;
      return Math.round(ratio * (bp.iHigh - bp.iLow) + bp.iLow);
    }
  }

  const last = breakpoints.at(-1) ?? { cLow: 325.5, cHigh: 500.4, iLow: 401, iHigh: 500 };
  const extra = Math.round(((rounded - last.cHigh) / 100) * 90);
  return Math.min(999, last.iHigh + Math.max(1, extra));
}

export function calculatePm25Aqi(pm25UgM3: number): number {
  return interpolateBreakpoints(pm25UgM3, PM25_BREAKPOINTS, 1);
}

export function calculatePm10Aqi(pm10UgM3: number): number {
  return interpolateBreakpoints(pm10UgM3, PM10_BREAKPOINTS, 0);
}

export function calculateCompositeUsAqi(pm25: number, pm10: number, no2: number, o3: number): number {
  const pm25Index = calculatePm25Aqi(pm25);
  const pm10Index = calculatePm10Aqi(pm10);
  const no2Ppb = no2 * 0.532;
  const no2Index =
    no2Ppb <= 53
      ? Math.round((no2Ppb / 53) * 50)
      : Math.round(51 + ((no2Ppb - 54) / 46) * 49);
  const o3Ppb = o3 * 0.51;
  const o3Index =
    o3Ppb <= 54
      ? Math.round((o3Ppb / 54) * 50)
      : Math.round(51 + ((o3Ppb - 55) / 15) * 49);
  return Math.max(pm25Index, pm10Index, no2Index, o3Index);
}

export function classifyUsAqi(usAqi: number): AqiCategory {
  if (usAqi <= 50) return 'good';
  if (usAqi <= 100) return 'moderate';
  if (usAqi <= 150) return 'sensitive';
  if (usAqi <= 200) return 'unhealthy';
  if (usAqi <= 300) return 'very_unhealthy';
  return 'hazardous';
}

export function assessInversionRisk(boundaryLayerM: number, windKmh: number): InversionRisk {
  if (boundaryLayerM < 200 && windKmh < 8) return 'severe';
  if (boundaryLayerM < 360 || windKmh < 10) return 'moderate';
  return 'low';
}

export function detectDominantPollutant(
  pm25: number,
  pm10: number,
  no2: number,
  o3: number,
): 'PM2.5' | 'PM10' | 'NO2' | 'O3' {
  const pm25Idx = calculatePm25Aqi(pm25);
  const pm10Idx = calculatePm10Aqi(pm10);
  const no2Idx = Math.round(no2 * 0.65);
  const o3Idx = Math.round(o3 * 0.52);

  if (pm25Idx >= pm10Idx && pm25Idx >= no2Idx && pm25Idx >= o3Idx) return 'PM2.5';
  if (pm10Idx >= no2Idx && pm10Idx >= o3Idx) return 'PM10';
  if (no2Idx >= o3Idx) return 'NO2';
  return 'O3';
}

/**
 * Finds the safest 2-hour daytime ventilation window (highest atmospheric mixing + lowest PM2.5).
 */
export function findBestVentilationWindow(hourly: readonly HourlyReading[]): VentilationWindow {
  const fallbackFirst = hourly.at(0);
  if (hourly.length < 2 || !fallbackFirst) {
    return {
      startHour: 13,
      endHour: 15,
      avgPm25: fallbackFirst?.pm25 ?? 25,
      avgBoundaryLayerM: fallbackFirst?.boundaryLayerM ?? 450,
      reason: 'Midday solar warming typically lifts the boundary layer.',
    };
  }

  let bestFirst = fallbackFirst;
  let bestSecond = hourly.at(1) ?? fallbackFirst;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < hourly.length - 1; i += 1) {
    const first = hourly.at(i);
    const second = hourly.at(i + 1);
    if (!first || !second) continue;

    const avgPm25 = (first.pm25 + second.pm25) / 2;
    const avgPbl = (first.boundaryLayerM + second.boundaryLayerM) / 2;
    const daylightBonus = first.hour >= 11 && first.hour <= 16 ? 0.88 : 1.0;
    const score = (avgPm25 / Math.max(120, avgPbl / 3)) * daylightBonus;
    if (score < bestScore) {
      bestScore = score;
      bestFirst = first;
      bestSecond = second;
    }
  }

  const avgPm25 = roundTo((bestFirst.pm25 + bestSecond.pm25) / 2, 1);
  const avgBoundaryLayerM = Math.round((bestFirst.boundaryLayerM + bestSecond.boundaryLayerM) / 2);

  return {
    startHour: bestFirst.hour,
    endHour: (bestSecond.hour + 1) % 24,
    avgPm25,
    avgBoundaryLayerM,
    reason: `Solar heating expands the boundary layer to ~${avgBoundaryLayerM}m, diluting PM2.5 to ~${avgPm25} ug/m3 for brief cross-ventilation.`,
  };
}

/**
 * Finds the worst 3-hour winter smog inversion trapping peak.
 */
export function findPeakInversionWindow(hourly: readonly HourlyReading[]): InversionWindow {
  const fallbackFirst = hourly.at(0);
  if (hourly.length < 3 || !fallbackFirst) {
    return {
      startHour: 20,
      endHour: 23,
      peakPm25: fallbackFirst?.pm25 ?? 50,
      minBoundaryLayerM: fallbackFirst?.boundaryLayerM ?? 150,
      reason: 'Nocturnal cooling compresses the boundary layer near ground level.',
    };
  }

  let worstStart = fallbackFirst;
  let worstEnd = hourly.at(2) ?? fallbackFirst;
  let worstPeakPm25 = fallbackFirst.pm25;
  let worstMinPbl = fallbackFirst.boundaryLayerM;
  let worstScore = -1;

  for (let i = 0; i <= hourly.length - 3; i += 1) {
    const h0 = hourly.at(i);
    const h1 = hourly.at(i + 1);
    const h2 = hourly.at(i + 2);
    if (!h0 || !h1 || !h2) continue;

    const peakPm25 = Math.max(h0.pm25, h1.pm25, h2.pm25);
    const minPbl = Math.min(h0.boundaryLayerM, h1.boundaryLayerM, h2.boundaryLayerM);
    const score = peakPm25 * (1 + 220 / Math.max(80, minPbl));
    if (score > worstScore) {
      worstScore = score;
      worstStart = h0;
      worstEnd = h2;
      worstPeakPm25 = peakPm25;
      worstMinPbl = minPbl;
    }
  }

  const peakPm25 = roundTo(worstPeakPm25, 1);
  const minBoundaryLayerM = Math.round(worstMinPbl);

  return {
    startHour: worstStart.hour,
    endHour: (worstEnd.hour + 1) % 24,
    peakPm25,
    minBoundaryLayerM,
    reason: `Shallow boundary layer (${minBoundaryLayerM}m) traps heating & traffic plumes near street level, pushing PM2.5 to ${peakPm25} ug/m3.`,
  };
}

/**
 * Generates a realistic 24-hour winter diurnal smog curve based on thermal inversion physics.
 */
export function buildRegionalWinterSnapshot(preset: CityPreset, now = new Date()): AirQualitySnapshot {
  const diurnalFactors: readonly number[] = [
    1.18, 1.15, 1.12, 1.10, 1.08, 1.14, 1.24, 1.32, 1.26, 1.05, 0.84, 0.72,
    0.64, 0.61, 0.65, 0.72, 0.84, 1.02, 1.21, 1.34, 1.38, 1.35, 1.28, 1.22,
  ];
  const pblCurve: readonly number[] = [
    0.05, 0.03, 0.02, 0.0, 0.01, 0.04, 0.08, 0.14, 0.28, 0.52, 0.76, 0.92,
    1.0, 0.98, 0.88, 0.70, 0.44, 0.22, 0.12, 0.08, 0.05, 0.04, 0.04, 0.05,
  ];

  const baseDate = new Date(now);
  baseDate.setMinutes(0, 0, 0);

  const hourly: HourlyReading[] = diurnalFactors.map((factor, hour) => {
    const pblFactor = pblCurve.at(hour) ?? 0.2;
    const boundaryLayerM = Math.round(
      preset.minBoundaryLayerM + pblFactor * (preset.maxBoundaryLayerM - preset.minBoundaryLayerM),
    );
    const windKmh = roundTo(preset.windKmh * (0.75 + 0.55 * pblFactor), 1);
    const pm25 = roundTo(preset.baselinePm25 * factor, 1);
    const pm10 = roundTo(preset.baselinePm10 * (0.95 * factor + 0.05), 1);
    const no2 = roundTo(preset.baselineNo2 * (hour >= 7 && hour <= 22 ? 0.85 + 0.35 * (factor - 0.6) : 0.72), 1);
    const o3 = roundTo(preset.baselineO3 * (0.65 + 0.75 * pblFactor), 1);
    const co = roundTo(preset.baselineCoMgM3 * factor, 2);
    const tempC = roundTo(preset.tempC - 3.5 + 7.0 * pblFactor, 1);
    const humidityPct = Math.min(96, Math.max(32, Math.round(preset.humidityPct + 8 - 18 * pblFactor)));
    const usAqi = calculateCompositeUsAqi(pm25, pm10, no2, o3);
    const readingDate = new Date(baseDate);
    readingDate.setHours(hour);

    return {
      hour,
      isoTime: readingDate.toISOString(),
      pm25,
      pm10,
      no2,
      o3,
      co,
      usAqi,
      tempC,
      humidityPct,
      windKmh,
      boundaryLayerM,
      inversionRisk: assessInversionRisk(boundaryLayerM, windKmh),
    };
  });

  const currentHourIdx = Math.min(23, Math.max(0, now.getHours()));
  const fallbackReading: HourlyReading = {
    hour: currentHourIdx,
    isoTime: now.toISOString(),
    pm25: preset.baselinePm25,
    pm10: preset.baselinePm10,
    no2: preset.baselineNo2,
    o3: preset.baselineO3,
    co: preset.baselineCoMgM3,
    usAqi: calculateCompositeUsAqi(preset.baselinePm25, preset.baselinePm10, preset.baselineNo2, preset.baselineO3),
    tempC: preset.tempC,
    humidityPct: preset.humidityPct,
    windKmh: preset.windKmh,
    boundaryLayerM: preset.minBoundaryLayerM,
    inversionRisk: assessInversionRisk(preset.minBoundaryLayerM, preset.windKmh),
  };
  const currentReading = hourly.at(currentHourIdx) ?? fallbackReading;
  const bestVentilationWindow = findBestVentilationWindow(hourly);
  const peakInversionWindow = findPeakInversionWindow(hourly);

  return {
    locationName: preset.name,
    country: preset.country,
    latitude: preset.latitude,
    longitude: preset.longitude,
    timezone: preset.timezone,
    source: 'regional_winter_profile',
    fetchedAtIso: now.toISOString(),
    current: {
      ...currentReading,
      category: classifyUsAqi(currentReading.usAqi),
      whoPm25Multiple: roundTo(currentReading.pm25 / WHO_PM25_24H_GUIDELINE_UG_M3, 1),
      dominantPollutant: detectDominantPollutant(
        currentReading.pm25,
        currentReading.pm10,
        currentReading.no2,
        currentReading.o3,
      ),
    },
    hourly,
    bestVentilationWindow,
    peakInversionWindow,
    winterSmogDriverSummary: preset.typicalWinterDriver,
  };
}

/**
 * Well-mixed indoor box-model PM2.5 decay simulation for Corsi-Rosenthal / HEPA filtration.
 * C(t) = Css + (C0 - Css) * exp(-lambda_total * t)
 */
export function simulateIndoorDecay(params: IndoorSimulationParams): {
  curve: IndoorDecayPoint[];
  minutesToWhoSafe: number | null;
  steadyStateWithHack: number;
  steadyStateBaseline: number;
} {
  const roomVolumeM3 = Math.max(18, params.roomAreaM2 * params.ceilingHeightM);
  const cadrM3PerHr = Math.max(0, params.filterCadrCfm) * 1.699;
  const lambdaFilter = cadrM3PerHr / roomVolumeM3;

  const lambdaNatBaseline = 0.82;
  const penetrationBaseline = 0.72;
  const lambdaNatSealed = params.weatherSealed ? 0.34 : 0.78;
  const penetrationSealed = params.weatherSealed ? 0.44 : 0.70;
  const kDeposition = 0.25;

  const indoorSourceRate = params.indoorSourceActive ? 28 : 0;

  const steadyStateBaseline =
    (penetrationBaseline * lambdaNatBaseline * params.outdoorPm25 + indoorSourceRate) /
    (lambdaNatBaseline + kDeposition);

  const totalLossHack = lambdaNatSealed + kDeposition + lambdaFilter;
  const steadyStateWithHack =
    (penetrationSealed * lambdaNatSealed * params.outdoorPm25 + indoorSourceRate) /
    Math.max(0.1, totalLossHack);

  const initialPm25 = Math.max(steadyStateBaseline, params.outdoorPm25 * 0.65);

  const sampleMinutes = [0, 10, 20, 30, 45, 60, 90, 120, 150, 180];
  const curve: IndoorDecayPoint[] = sampleMinutes.map((minute) => {
    const tHr = minute / 60;
    const baseVal =
      steadyStateBaseline +
      (initialPm25 - steadyStateBaseline) * Math.exp(-(lambdaNatBaseline + kDeposition) * tHr);
    const hackVal =
      steadyStateWithHack +
      (initialPm25 - steadyStateWithHack) * Math.exp(-totalLossHack * tHr);

    return {
      minute,
      baselinePm25: roundTo(baseVal, 1),
      withHackPm25: roundTo(hackVal, 1),
      whoGuidelinePm25: WHO_PM25_24H_GUIDELINE_UG_M3,
    };
  });

  let minutesToWhoSafe: number | null = null;
  if (initialPm25 <= WHO_PM25_24H_GUIDELINE_UG_M3) {
    minutesToWhoSafe = 0;
  } else if (steadyStateWithHack < WHO_PM25_24H_GUIDELINE_UG_M3) {
    const ratio =
      (WHO_PM25_24H_GUIDELINE_UG_M3 - steadyStateWithHack) /
      Math.max(0.01, initialPm25 - steadyStateWithHack);
    if (ratio > 0 && ratio < 1) {
      const hoursNeeded = -Math.log(ratio) / totalLossHack;
      minutesToWhoSafe = Math.max(1, Math.round(hoursNeeded * 60));
    }
  }

  return {
    curve,
    minutesToWhoSafe,
    steadyStateWithHack: roundTo(steadyStateWithHack, 1),
    steadyStateBaseline: roundTo(steadyStateBaseline, 1),
  };
}

/**
 * Generates tailored sustainable swaps with transparent, physics-grounded emission & dose deltas.
 */
export function generateSustainableSwaps(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): SustainableSwap[] {
  const avgOutdoorPm25 =
    snapshot.hourly.reduce((acc, h) => acc + h.pm25, 0) / Math.max(1, snapshot.hourly.length);
  const swaps: SustainableSwap[] = [];

  if (profile.commuteMode === 'petrol_car' || profile.commuteMode === 'diesel_car') {
    const isDiesel = profile.commuteMode === 'diesel_car';
    const km = Math.max(4, profile.dailyCommuteKm);
    const pm25G = roundTo(km * (isDiesel ? 0.055 : 0.018), 2);
    const noxG = roundTo(km * (isDiesel ? 0.82 : 0.24), 1);
    const co2eKg = roundTo(km * (isDiesel ? 0.19 : 0.21) * 0.72, 2);
    const inhaledSaved = Math.round(avgOutdoorPm25 * 0.42 + (isDiesel ? 32 : 18));
    swaps.push({
      id: 'swap_transit_commute',
      domain: 'commute',
      currentPractice: `${km} km/day solo ${isDiesel ? 'diesel' : 'petrol'} commute during rush-hour inversion`,
      alternative: 'Shift 3 days/week to metro/bus transit or carpool + trip-chain errands into midday mixing',
      feasibilityTier: 'zero_cost',
      dailyPm25AvoidedGrams: pm25G,
      dailyNoxAvoidedGrams: noxG,
      dailyCo2eAvoidedKg: co2eKg,
      dailyInhaledPm25SavedUg: inhaledSaved,
      monthlyCostDeltaUsd: -Math.round(km * 2.1),
      directImpactExplanation: `Avoids cold-engine catalytic lag (where winter exhaust emits 3-5x more NOx and fine soot) and cuts in-cabin/street-canyon exposure by ~${inhaledSaved} ug/day.`,
      defaultSelected: true,
    });
  } else if (profile.commuteMode === 'two_wheeler') {
    const km = Math.max(4, profile.dailyCommuteKm);
    const inhaledSaved = Math.round(avgOutdoorPm25 * 1.15);
    swaps.push({
      id: 'swap_ebike_transit_mask',
      domain: 'commute',
      currentPractice: `${km} km/day exposed two-wheeler riding in street traffic`,
      alternative: 'Use fitted N95/FFP2 respirator + shift non-essential trips to electric transit or carpool',
      feasibilityTier: 'low_cost',
      dailyPm25AvoidedGrams: roundTo(km * 0.032, 2),
      dailyNoxAvoidedGrams: roundTo(km * 0.34, 1),
      dailyCo2eAvoidedKg: roundTo(km * 0.08, 2),
      dailyInhaledPm25SavedUg: inhaledSaved,
      monthlyCostDeltaUsd: -14,
      directImpactExplanation: `Two-wheeler riders inhale 2-3x street-level PM2.5 due to proximity to tailpipes. Switching to transit plus a fit-checked N95 filters >94% of particles.`,
      defaultSelected: true,
    });
  }

  if (profile.cookingFuel === 'biomass_wood') {
    swaps.push({
      id: 'swap_clean_cooking',
      domain: 'cooking',
      currentPractice: 'Indoor biomass/wood cooking releasing extreme smoke pulses',
      alternative: 'Transition primary meals to electric induction/pressure cooker + cross-ventilate at midday',
      feasibilityTier: 'low_cost',
      dailyPm25AvoidedGrams: 18.5,
      dailyNoxAvoidedGrams: 6.4,
      dailyCo2eAvoidedKg: 2.8,
      dailyInhaledPm25SavedUg: 380,
      monthlyCostDeltaUsd: -12,
      directImpactExplanation:
        'Indoor biomass combustion spikes kitchen PM2.5 above 500 ug/m3. Electric pressure/induction cooking eliminates indoor smoke immediately.',
      defaultSelected: true,
    });
  } else if (profile.cookingFuel === 'gas_lpg' || profile.cookingFuel === 'piped_gas') {
    swaps.push({
      id: 'swap_induction_kettle',
      domain: 'cooking',
      currentPractice: 'Unvented or open-flame gas simmering during closed-window smog hours',
      alternative: 'Use electric kettle, induction hotplate, or lid-on pressure cooking + exhaust fan',
      feasibilityTier: 'low_cost',
      dailyPm25AvoidedGrams: 0.45,
      dailyNoxAvoidedGrams: 4.8,
      dailyCo2eAvoidedKg: 0.65,
      dailyInhaledPm25SavedUg: 46,
      monthlyCostDeltaUsd: -6,
      directImpactExplanation:
        'Gas burners produce indoor NO2 and ultrafine aerosols when windows are sealed against winter smog. Induction + lid cooking removes flame NO2 by 80-95%.',
      defaultSelected: true,
    });
  }

  if (profile.heatingSource === 'wood_fireplace' || profile.heatingSource === 'coal_stove') {
    const isCoal = profile.heatingSource === 'coal_stove';
    swaps.push({
      id: 'swap_clean_heating',
      domain: 'heating',
      currentPractice: isCoal
        ? 'Solid coal heating emitting heavy PM2.5, SO2, and CO'
        : 'Wood fireplace/stove combustion during stagnant inversion evenings',
      alternative: 'Seal room envelope + thermal curtains + electric heat-pump/radiant zone heating',
      feasibilityTier: 'moderate',
      dailyPm25AvoidedGrams: isCoal ? 34.0 : 24.5,
      dailyNoxAvoidedGrams: isCoal ? 14.2 : 8.6,
      dailyCo2eAvoidedKg: isCoal ? 9.4 : 4.2,
      dailyInhaledPm25SavedUg: isCoal ? 210 : 145,
      monthlyCostDeltaUsd: -18,
      directImpactExplanation:
        'A single evening wood fire emits as much PM2.5 as dozens of modern cars. Zone heating + window sealing keeps warmth inside without polluting your block.',
      defaultSelected: true,
    });
  } else if (profile.heatingSource === 'gas_furnace') {
    swaps.push({
      id: 'swap_zone_thermal_setback',
      domain: 'heating',
      currentPractice: 'Heating entire home continuously at 22C+ during winter cold snaps',
      alternative: 'Lower overnight thermostat 2C + weatherstrip doors + layer thermal bedding',
      feasibilityTier: 'zero_cost',
      dailyPm25AvoidedGrams: 0.18,
      dailyNoxAvoidedGrams: 2.9,
      dailyCo2eAvoidedKg: 1.85,
      dailyInhaledPm25SavedUg: 18,
      monthlyCostDeltaUsd: -24,
      directImpactExplanation:
        'Reduces winter urban NOx plumes during inversion nights while cutting household heating bills by ~14%.',
      defaultSelected: true,
    });
  }

  swaps.push({
    id: 'swap_diy_corsi_rosenthal',
    domain: 'indoor_air',
    currentPractice: 'Unfiltered indoor air passively tracking 65-75% of outdoor winter smog',
    alternative: 'Run DIY Corsi-Rosenthal MERV-13 box-fan filter + weatherstrip drafty frames',
    feasibilityTier: 'low_cost',
    dailyPm25AvoidedGrams: 0.12,
    dailyNoxAvoidedGrams: 0.1,
    dailyCo2eAvoidedKg: 0.08,
    dailyInhaledPm25SavedUg: Math.round(avgOutdoorPm25 * 4.4),
    monthlyCostDeltaUsd: 5,
    directImpactExplanation:
      'Delivers ~350 CFM CADR at 1/4 the cost of commercial purifiers, dropping indoor PM2.5 by 70-85% during hazardous smog peaks.',
    defaultSelected: true,
  });

  swaps.push({
    id: 'swap_midday_errands_no_idling',
    domain: 'community',
    currentPractice: 'Morning/evening outdoor exercise & errands during thermal inversion + engine idling',
    alternative: 'Reschedule outdoor errands to midday mixing window + zero-idling at school drop-off',
    feasibilityTier: 'zero_cost',
    dailyPm25AvoidedGrams: 0.35,
    dailyNoxAvoidedGrams: 3.1,
    dailyCo2eAvoidedKg: 0.75,
    dailyInhaledPm25SavedUg: Math.round(avgOutdoorPm25 * 2.1),
    monthlyCostDeltaUsd: -9,
    directImpactExplanation: `Aligns outdoor breathing with maximum boundary-layer dilution (${snapshot.bestVentilationWindow.startHour}:00-${snapshot.bestVentilationWindow.endHour}:00) and stops toxic school-gate exhaust buildup.`,
    defaultSelected: true,
  });

  return swaps;
}

/**
 * Computes transparent personal health exposure, emission savings, and indoor decay curve.
 */
export function calculateImpactLedger(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
  swaps: readonly SustainableSwap[],
  selectedSwapIds: readonly string[],
  indoorParams?: Partial<IndoorSimulationParams>,
): ImpactLedger {
  const selectedSet = new Set(selectedSwapIds);
  const activeSwaps = swaps.filter((swap) => selectedSet.has(swap.id));

  const avgOutdoorPm25 =
    snapshot.hourly.reduce((acc, h) => acc + h.pm25, 0) / Math.max(1, snapshot.hourly.length);

  const sensitivityMultiplier =
    profile.sensitivities.includes('asthma_copd') || profile.sensitivities.includes('children')
      ? 1.15
      : 1.0;

  const baselineIndoorPm25 = avgOutdoorPm25 * 0.72 + (profile.cookingFuel === 'biomass_wood' ? 95 : 8);
  const baselineDailyInhaledUg = roundTo(
    (18 * 0.48 * baselineIndoorPm25 + 6 * 1.05 * avgOutdoorPm25) * sensitivityMultiplier,
    1,
  );

  const swapSavedUg = activeSwaps.reduce((sum, swap) => sum + swap.dailyInhaledPm25SavedUg, 0);
  const weatherSealed = indoorParams?.weatherSealed ?? selectedSet.has('swap_diy_corsi_rosenthal');
  const cadrCfm =
    indoorParams?.filterCadrCfm ?? (selectedSet.has('swap_diy_corsi_rosenthal') ? 320 : 0);
  const indoorSourceActive =
    indoorParams?.indoorSourceActive ??
    (profile.cookingFuel === 'biomass_wood' && !selectedSet.has('swap_clean_cooking'));

  const indoorSim = simulateIndoorDecay({
    outdoorPm25: snapshot.current.pm25,
    roomAreaM2: profile.roomAreaM2,
    ceilingHeightM: profile.ceilingHeightM,
    filterCadrCfm: cadrCfm,
    weatherSealed,
    indoorSourceActive,
  });

  const maxRealisticSavings = baselineDailyInhaledUg * 0.86;
  const inhaledReductionUg = roundTo(
    Math.min(maxRealisticSavings, swapSavedUg * sensitivityMultiplier),
    1,
  );
  const optimizedDailyInhaledUg = roundTo(
    Math.max(18, baselineDailyInhaledUg - inhaledReductionUg),
    1,
  );
  const inhaledReductionPct =
    baselineDailyInhaledUg > 0
      ? roundTo((inhaledReductionUg / baselineDailyInhaledUg) * 100, 1)
      : 0;

  const ugPerCigarette = CIGARETTE_PM25_24H_EQUIV_UG_M3 * 14;
  const cigaretteEquivBefore = roundTo(baselineDailyInhaledUg / ugPerCigarette, 2);
  const cigaretteEquivAfter = roundTo(optimizedDailyInhaledUg / ugPerCigarette, 2);
  const cigaretteEquivAvoided = roundTo(Math.max(0, cigaretteEquivBefore - cigaretteEquivAfter), 2);

  const dailyPm25EmissionsAvoidedG = roundTo(
    activeSwaps.reduce((sum, s) => sum + s.dailyPm25AvoidedGrams, 0),
    2,
  );
  const dailyNoxEmissionsAvoidedG = roundTo(
    activeSwaps.reduce((sum, s) => sum + s.dailyNoxAvoidedGrams, 0),
    1,
  );
  const dailyCo2eAvoidedKg = roundTo(
    activeSwaps.reduce((sum, s) => sum + s.dailyCo2eAvoidedKg, 0),
    2,
  );
  const winterSeasonCo2eAvoidedKg = roundTo(dailyCo2eAvoidedKg * WINTER_SEASON_DAYS, 1);

  const monthlyNetSavingsUsd = roundTo(
    activeSwaps.reduce((sum, s) => sum - s.monthlyCostDeltaUsd, 0),
    0,
  );

  return {
    baselineDailyInhaledUg,
    optimizedDailyInhaledUg,
    inhaledReductionUg,
    inhaledReductionPct,
    cigaretteEquivBefore,
    cigaretteEquivAfter,
    cigaretteEquivAvoided,
    dailyPm25EmissionsAvoidedG,
    dailyNoxEmissionsAvoidedG,
    dailyCo2eAvoidedKg,
    winterSeasonCo2eAvoidedKg,
    monthlyNetSavingsUsd,
    minutesToWhoSafeIndoor: indoorSim.minutesToWhoSafe,
    decayCurve: indoorSim.curve,
  };
}

export function formatHourRange(startHour: number, endHour: number): string {
  const pad = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`;
  return `${pad(startHour)} - ${pad(endHour)}`;
}

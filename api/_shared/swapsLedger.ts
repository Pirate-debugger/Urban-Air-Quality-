import { CIGARETTE_PM25_24H_EQUIV_UG_M3, WINTER_SEASON_DAYS, roundTo } from './aqi.js';
import { simulateIndoorDecay } from './indoorModel.js';
import type {
  AirQualitySnapshot,
  HouseholdProfile,
  ImpactLedger,
  IndoorSimulationParams,
  SustainableSwap,
} from './types.js';

function buildCommuteSwap(profile: HouseholdProfile, avgOutdoorPm25: number): SustainableSwap | null {
  const km = Math.max(4, profile.dailyCommuteKm);
  if (profile.commuteMode === 'petrol_car' || profile.commuteMode === 'diesel_car') {
    const isDiesel = profile.commuteMode === 'diesel_car';
    const inhaledSaved = Math.round(avgOutdoorPm25 * 0.42 + (isDiesel ? 32 : 18));
    return {
      id: 'swap_transit_commute',
      domain: 'commute',
      currentPractice: `${km} km/day solo ${isDiesel ? 'diesel' : 'petrol'} commute during rush-hour inversion`,
      alternative:
        'Shift 3 days/week to metro/bus transit or carpool + trip-chain errands into midday mixing',
      feasibilityTier: 'zero_cost',
      dailyPm25AvoidedGrams: roundTo(km * (isDiesel ? 0.055 : 0.018), 2),
      dailyNoxAvoidedGrams: roundTo(km * (isDiesel ? 0.82 : 0.24), 1),
      dailyCo2eAvoidedKg: roundTo(km * (isDiesel ? 0.19 : 0.21) * 0.72, 2),
      dailyInhaledPm25SavedUg: inhaledSaved,
      monthlyCostDeltaUsd: -Math.round(km * 2.1),
      directImpactExplanation: `Avoids cold-engine catalytic lag (where winter exhaust emits 3-5x more NOx and fine soot) and cuts in-cabin/street-canyon exposure by ~${inhaledSaved} ug/day.`,
      defaultSelected: true,
    };
  }
  if (profile.commuteMode === 'two_wheeler') {
    return {
      id: 'swap_ebike_transit_mask',
      domain: 'commute',
      currentPractice: `${km} km/day exposed two-wheeler riding in street traffic`,
      alternative:
        'Use fitted N95/FFP2 respirator + shift non-essential trips to electric transit or carpool',
      feasibilityTier: 'low_cost',
      dailyPm25AvoidedGrams: roundTo(km * 0.032, 2),
      dailyNoxAvoidedGrams: roundTo(km * 0.34, 1),
      dailyCo2eAvoidedKg: roundTo(km * 0.08, 2),
      dailyInhaledPm25SavedUg: Math.round(avgOutdoorPm25 * 1.15),
      monthlyCostDeltaUsd: -14,
      directImpactExplanation:
        'Two-wheeler riders inhale 2-3x street-level PM2.5 due to proximity to tailpipes. Switching to transit plus a fit-checked N95 filters >94% of particles.',
      defaultSelected: true,
    };
  }
  return null;
}

function buildCookingSwap(profile: HouseholdProfile): SustainableSwap | null {
  if (profile.cookingFuel === 'biomass_wood') {
    return {
      id: 'swap_clean_cooking',
      domain: 'cooking',
      currentPractice: 'Indoor biomass/wood cooking releasing extreme smoke pulses',
      alternative:
        'Transition primary meals to electric induction/pressure cooker + cross-ventilate at midday',
      feasibilityTier: 'low_cost',
      dailyPm25AvoidedGrams: 18.5,
      dailyNoxAvoidedGrams: 6.4,
      dailyCo2eAvoidedKg: 2.8,
      dailyInhaledPm25SavedUg: 380,
      monthlyCostDeltaUsd: -12,
      directImpactExplanation:
        'Indoor biomass combustion spikes kitchen PM2.5 above 500 ug/m3. Electric pressure/induction cooking eliminates indoor smoke immediately.',
      defaultSelected: true,
    };
  }
  if (profile.cookingFuel === 'gas_lpg' || profile.cookingFuel === 'piped_gas') {
    return {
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
    };
  }
  return null;
}

function buildHeatingSwap(profile: HouseholdProfile): SustainableSwap | null {
  if (profile.heatingSource === 'wood_fireplace' || profile.heatingSource === 'coal_stove') {
    const isCoal = profile.heatingSource === 'coal_stove';
    return {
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
    };
  }
  if (profile.heatingSource === 'gas_furnace') {
    return {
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
    };
  }
  return null;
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

  const candidates = [
    buildCommuteSwap(profile, avgOutdoorPm25),
    buildCookingSwap(profile),
    buildHeatingSwap(profile),
  ].filter((swap): swap is SustainableSwap => swap !== null);

  return [
    ...candidates,
    {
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
    },
    {
      id: 'swap_midday_errands_no_idling',
      domain: 'community',
      currentPractice:
        'Morning/evening outdoor exercise & errands during thermal inversion + engine idling',
      alternative: 'Reschedule outdoor errands to midday mixing window + zero-idling at school drop-off',
      feasibilityTier: 'zero_cost',
      dailyPm25AvoidedGrams: 0.35,
      dailyNoxAvoidedGrams: 3.1,
      dailyCo2eAvoidedKg: 0.75,
      dailyInhaledPm25SavedUg: Math.round(avgOutdoorPm25 * 2.1),
      monthlyCostDeltaUsd: -9,
      directImpactExplanation: `Aligns outdoor breathing with maximum boundary-layer dilution (${snapshot.bestVentilationWindow.startHour}:00-${snapshot.bestVentilationWindow.endHour}:00) and stops toxic school-gate exhaust buildup.`,
      defaultSelected: true,
    },
  ];
}

function accumulateSwapTotals(activeSwaps: readonly SustainableSwap[]) {
  const totals = { inhaledUg: 0, pm25G: 0, noxG: 0, co2eKg: 0, netSavingsUsd: 0 };
  for (const swap of activeSwaps) {
    totals.inhaledUg += swap.dailyInhaledPm25SavedUg;
    totals.pm25G += swap.dailyPm25AvoidedGrams;
    totals.noxG += swap.dailyNoxAvoidedGrams;
    totals.co2eKg += swap.dailyCo2eAvoidedKg;
    totals.netSavingsUsd -= swap.monthlyCostDeltaUsd;
  }
  return totals;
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

  const baselineIndoorPm25 =
    avgOutdoorPm25 * 0.72 + (profile.cookingFuel === 'biomass_wood' ? 95 : 8);
  const baselineDailyInhaledUg = roundTo(
    (18 * 0.48 * baselineIndoorPm25 + 6 * 1.05 * avgOutdoorPm25) * sensitivityMultiplier,
    1,
  );

  const indoorSim = simulateIndoorDecay({
    outdoorPm25: snapshot.current.pm25,
    roomAreaM2: profile.roomAreaM2,
    ceilingHeightM: profile.ceilingHeightM,
    filterCadrCfm:
      indoorParams?.filterCadrCfm ?? (selectedSet.has('swap_diy_corsi_rosenthal') ? 320 : 0),
    weatherSealed: indoorParams?.weatherSealed ?? selectedSet.has('swap_diy_corsi_rosenthal'),
    indoorSourceActive:
      indoorParams?.indoorSourceActive ??
      (profile.cookingFuel === 'biomass_wood' && !selectedSet.has('swap_clean_cooking')),
  });

  const totals = accumulateSwapTotals(activeSwaps);
  const inhaledReductionUg = roundTo(
    Math.min(baselineDailyInhaledUg * 0.86, totals.inhaledUg * sensitivityMultiplier),
    1,
  );
  const optimizedDailyInhaledUg = roundTo(
    Math.max(18, baselineDailyInhaledUg - inhaledReductionUg),
    1,
  );

  const ugPerCigarette = CIGARETTE_PM25_24H_EQUIV_UG_M3 * 14;
  const cigaretteEquivBefore = roundTo(baselineDailyInhaledUg / ugPerCigarette, 2);
  const cigaretteEquivAfter = roundTo(optimizedDailyInhaledUg / ugPerCigarette, 2);
  const dailyCo2eAvoidedKg = roundTo(totals.co2eKg, 2);

  return {
    baselineDailyInhaledUg,
    optimizedDailyInhaledUg,
    inhaledReductionUg,
    inhaledReductionPct:
      baselineDailyInhaledUg > 0
        ? roundTo((inhaledReductionUg / baselineDailyInhaledUg) * 100, 1)
        : 0,
    cigaretteEquivBefore,
    cigaretteEquivAfter,
    cigaretteEquivAvoided: roundTo(Math.max(0, cigaretteEquivBefore - cigaretteEquivAfter), 2),
    dailyPm25EmissionsAvoidedG: roundTo(totals.pm25G, 2),
    dailyNoxEmissionsAvoidedG: roundTo(totals.noxG, 1),
    dailyCo2eAvoidedKg,
    winterSeasonCo2eAvoidedKg: roundTo(dailyCo2eAvoidedKg * WINTER_SEASON_DAYS, 1),
    monthlyNetSavingsUsd: roundTo(totals.netSavingsUsd, 0),
    minutesToWhoSafeIndoor: indoorSim.minutesToWhoSafe,
    decayCurve: indoorSim.curve,
  };
}

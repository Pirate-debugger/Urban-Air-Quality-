import { describe, expect, it } from 'vitest';
import { CITY_PRESETS, getCityPresetById } from '../../api/_shared/cities.js';
import {
  assessInversionRisk,
  buildRegionalWinterSnapshot,
  calculateCompositeUsAqi,
  calculateImpactLedger,
  calculatePm10Aqi,
  calculatePm25Aqi,
  classifyUsAqi,
  detectDominantPollutant,
  findBestVentilationWindow,
  findPeakInversionWindow,
  formatHourRange,
  generateSustainableSwaps,
  simulateIndoorDecay,
  WHO_PM25_24H_GUIDELINE_UG_M3,
} from '../../api/_shared/physics.js';
import type { HouseholdProfile } from '../../api/_shared/types.js';

const BASE_PROFILE: HouseholdProfile = {
  cityId: 'delhi_ncr',
  householdSize: 4,
  sensitivities: ['children', 'asthma_copd'],
  housingType: 'apartment',
  roomAreaM2: 32,
  ceilingHeightM: 2.8,
  commuteMode: 'petrol_car',
  dailyCommuteKm: 20,
  cookingFuel: 'gas_lpg',
  heatingSource: 'gas_furnace',
  budgetTier: 'low_cost',
};

describe('Atmospheric Physics & EPA/WHO Calculations', () => {
  it('computes accurate 2024 US EPA PM2.5 AQI breakpoints', () => {
    expect(calculatePm25Aqi(0)).toBe(0);
    expect(calculatePm25Aqi(9.0)).toBe(50);
    expect(calculatePm25Aqi(35.4)).toBe(100);
    expect(calculatePm25Aqi(55.4)).toBe(150);
    expect(calculatePm25Aqi(125.4)).toBe(200);
    expect(calculatePm25Aqi(225.4)).toBe(300);
    expect(calculatePm25Aqi(500.4)).toBe(500);
    expect(calculatePm25Aqi(650)).toBeGreaterThan(500);
  });

  it('computes PM10 and composite US AQI across pollutants', () => {
    expect(calculatePm10Aqi(54)).toBe(50);
    expect(calculatePm10Aqi(154)).toBe(100);
    expect(calculateCompositeUsAqi(200, 100, 40, 30)).toBe(calculatePm25Aqi(200));
    expect(calculateCompositeUsAqi(5, 10, 240, 10)).toBeGreaterThan(100);
    expect(calculateCompositeUsAqi(5, 10, 10, 180)).toBeGreaterThan(100);
    expect(calculatePm25Aqi(-4)).toBe(0);
    expect(detectDominantPollutant(200, 100, 40, 30)).toBe('PM2.5');
    expect(detectDominantPollutant(5, 300, 10, 10)).toBe('PM10');
    expect(detectDominantPollutant(5, 20, 95, 10)).toBe('NO2');
    expect(detectDominantPollutant(5, 20, 10, 90)).toBe('O3');
  });

  it('classifies AQI categories and thermal inversion risks cleanly', () => {
    expect(classifyUsAqi(25)).toBe('good');
    expect(classifyUsAqi(75)).toBe('moderate');
    expect(classifyUsAqi(125)).toBe('sensitive');
    expect(classifyUsAqi(175)).toBe('unhealthy');
    expect(classifyUsAqi(250)).toBe('very_unhealthy');
    expect(classifyUsAqi(350)).toBe('hazardous');

    expect(assessInversionRisk(120, 4)).toBe('severe');
    expect(assessInversionRisk(300, 12)).toBe('moderate');
    expect(assessInversionRisk(600, 15)).toBe('low');
  });

  it('builds 24h regional winter smog curves and finds mixing vs inversion windows', () => {
    const preset = getCityPresetById('lahore');
    const snapshot = buildRegionalWinterSnapshot(preset, new Date('2026-01-15T08:00:00Z'));

    expect(snapshot.hourly).toHaveLength(24);
    expect(snapshot.bestVentilationWindow.avgPm25).toBeLessThan(
      snapshot.peakInversionWindow.peakPm25,
    );
    expect(snapshot.bestVentilationWindow.avgBoundaryLayerM).toBeGreaterThan(
      snapshot.peakInversionWindow.minBoundaryLayerM,
    );
    expect(snapshot.current.whoPm25Multiple).toBeGreaterThan(1);
    expect(formatHourRange(13, 15)).toBe('13:00 - 15:00');
  });

  it('handles edge cases for short hourly arrays in window finders', () => {
    const preset = CITY_PRESETS[0];
    const full = buildRegionalWinterSnapshot(preset);
    const single = full.hourly.slice(0, 1);

    expect(findBestVentilationWindow(single).startHour).toBe(13);
    expect(findPeakInversionWindow(single).startHour).toBe(20);
  });

  it('models well-mixed indoor PM2.5 exponential decay accurately', () => {
    const withCrBox = simulateIndoorDecay({
      outdoorPm25: 180,
      roomAreaM2: 30,
      ceilingHeightM: 2.8,
      filterCadrCfm: 340,
      weatherSealed: true,
      indoorSourceActive: false,
    });

    const unfiltered = simulateIndoorDecay({
      outdoorPm25: 180,
      roomAreaM2: 30,
      ceilingHeightM: 2.8,
      filterCadrCfm: 0,
      weatherSealed: false,
      indoorSourceActive: true,
    });

    expect(withCrBox.steadyStateWithHack).toBeLessThan(WHO_PM25_24H_GUIDELINE_UG_M3);
    expect(withCrBox.minutesToWhoSafe).not.toBeNull();
    expect(withCrBox.minutesToWhoSafe!).toBeLessThan(120);
    expect(unfiltered.minutesToWhoSafe).toBeNull();
    expect(unfiltered.curve[9]!.withHackPm25).toBeGreaterThan(withCrBox.curve[9]!.withHackPm25);
  });

  it('generates tailored swaps and impact ledger across commute, cooking, and heating profiles', () => {
    const snapshot = buildRegionalWinterSnapshot(getCityPresetById('krakow'));

    const biomassProfile: HouseholdProfile = {
      ...BASE_PROFILE,
      cityId: 'krakow',
      commuteMode: 'two_wheeler',
      cookingFuel: 'biomass_wood',
      heatingSource: 'wood_fireplace',
    };
    const swaps = generateSustainableSwaps(biomassProfile, snapshot);
    const domains = swaps.map((s) => s.domain);

    expect(domains).toContain('commute');
    expect(domains).toContain('cooking');
    expect(domains).toContain('heating');
    expect(domains).toContain('indoor_air');

    const allIds = swaps.map((s) => s.id);
    const fullLedger = calculateImpactLedger(biomassProfile, snapshot, swaps, allIds);
    const zeroLedger = calculateImpactLedger(biomassProfile, snapshot, swaps, []);

    expect(fullLedger.inhaledReductionUg).toBeGreaterThan(0);
    expect(fullLedger.optimizedDailyInhaledUg).toBeLessThan(fullLedger.baselineDailyInhaledUg);
    expect(fullLedger.cigaretteEquivAvoided).toBeGreaterThan(0);
    expect(fullLedger.dailyPm25EmissionsAvoidedG).toBeGreaterThan(10);
    expect(zeroLedger.inhaledReductionUg).toBe(0);
    expect(zeroLedger.dailyCo2eAvoidedKg).toBe(0);

    // Sub-threshold initial indoor PM2.5 should report 0 minutes to WHO safe threshold
    const cleanIndoor = simulateIndoorDecay({
      outdoorPm25: 10,
      roomAreaM2: 28,
      ceilingHeightM: 2.8,
      filterCadrCfm: 180,
      weatherSealed: true,
      indoorSourceActive: false,
    });
    expect(cleanIndoor.minutesToWhoSafe).toBe(0);

    // Clean electric/transit profile + coal/piped-gas/furnace variants
    const coalProfile: HouseholdProfile = {
      ...BASE_PROFILE,
      commuteMode: 'public_transit',
      cookingFuel: 'piped_gas',
      heatingSource: 'coal_stove',
    };
    const coalSwaps = generateSustainableSwaps(coalProfile, snapshot);
    expect(coalSwaps.some((s) => s.id === 'swap_clean_heating')).toBe(true);
    expect(coalSwaps.some((s) => s.id === 'swap_induction_kettle')).toBe(true);
    expect(coalSwaps.some((s) => s.domain === 'commute')).toBe(false);

    const electricProfile: HouseholdProfile = {
      ...BASE_PROFILE,
      commuteMode: 'remote_wfh',
      cookingFuel: 'induction_electric',
      heatingSource: 'electric_heat_pump',
    };
    const electricSwaps = generateSustainableSwaps(electricProfile, snapshot);
    expect(electricSwaps.map((s) => s.domain)).toEqual(['indoor_air', 'community']);
  });
});

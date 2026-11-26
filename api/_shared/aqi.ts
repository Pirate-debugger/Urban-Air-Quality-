import type { AqiCategory, InversionRisk } from './types.js';

/** WHO 24-hour mean PM2.5 guideline concentration in ug/m3. */
export const WHO_PM25_24H_GUIDELINE_UG_M3 = 15;

/** Ambient 24-hour PM2.5 equivalent to one cigarette per day (Berkeley Earth). */
export const CIGARETTE_PM25_24H_EQUIV_UG_M3 = 22;

/** Standard 3-month severe winter smog season duration in days. */
export const WINTER_SEASON_DAYS = 90;

interface Breakpoint {
  readonly cLow: number;
  readonly cHigh: number;
  readonly iLow: number;
  readonly iHigh: number;
}

const PM25_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 400 },
  { cLow: 325.5, cHigh: 500.4, iLow: 401, iHigh: 500 },
];

const PM10_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 504, iLow: 301, iHigh: 400 },
  { cLow: 505, cHigh: 604, iLow: 401, iHigh: 500 },
];

const NO2_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 53, iLow: 0, iHigh: 50 },
  { cLow: 54, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 101, cHigh: 360, iLow: 101, iHigh: 150 },
  { cLow: 361, cHigh: 649, iLow: 151, iHigh: 200 },
  { cLow: 650, cHigh: 1249, iLow: 201, iHigh: 300 },
  { cLow: 1250, cHigh: 2049, iLow: 301, iHigh: 500 },
];

const O3_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 70, iLow: 51, iHigh: 100 },
  { cLow: 71, cHigh: 85, iLow: 101, iHigh: 150 },
  { cLow: 86, cHigh: 105, iLow: 151, iHigh: 200 },
  { cLow: 106, cHigh: 200, iLow: 201, iHigh: 300 },
];

/**
 * Rounds a number to a fixed count of decimal places.
 */
export function roundTo(value: number, decimals: number): number {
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

function calculatePollutantSubIndices(
  pm25: number,
  pm10: number,
  no2UgM3: number,
  o3UgM3: number,
): { pm25Idx: number; pm10Idx: number; no2Idx: number; o3Idx: number } {
  return {
    pm25Idx: calculatePm25Aqi(pm25),
    pm10Idx: calculatePm10Aqi(pm10),
    no2Idx: interpolateBreakpoints(no2UgM3 * 0.532, NO2_BREAKPOINTS, 0),
    o3Idx: interpolateBreakpoints(o3UgM3 * 0.51, O3_BREAKPOINTS, 0),
  };
}

/**
 * Calculates US EPA PM2.5 AQI sub-index using 2024 revised breakpoints.
 */
export function calculatePm25Aqi(pm25UgM3: number): number {
  return interpolateBreakpoints(pm25UgM3, PM25_BREAKPOINTS, 1);
}

/**
 * Calculates US EPA PM10 AQI sub-index from 24-hour concentration in ug/m3.
 */
export function calculatePm10Aqi(pm10UgM3: number): number {
  return interpolateBreakpoints(pm10UgM3, PM10_BREAKPOINTS, 0);
}

/**
 * Computes composite US AQI as the maximum sub-index across PM2.5, PM10, NO2, and O3.
 */
export function calculateCompositeUsAqi(pm25: number, pm10: number, no2: number, o3: number): number {
  const { pm25Idx, pm10Idx, no2Idx, o3Idx } = calculatePollutantSubIndices(pm25, pm10, no2, o3);
  return Math.max(pm25Idx, pm10Idx, no2Idx, o3Idx);
}

/**
 * Maps numeric US AQI to standard EPA health-concern severity categories.
 */
export function classifyUsAqi(usAqi: number): AqiCategory {
  if (usAqi <= 50) return 'good';
  if (usAqi <= 100) return 'moderate';
  if (usAqi <= 150) return 'sensitive';
  if (usAqi <= 200) return 'unhealthy';
  if (usAqi <= 300) return 'very_unhealthy';
  return 'hazardous';
}

/**
 * Estimates surface thermal-inversion severity from boundary layer height and wind speed.
 */
export function assessInversionRisk(boundaryLayerM: number, windKmh: number): InversionRisk {
  if (boundaryLayerM < 200 && windKmh < 8) return 'severe';
  if (boundaryLayerM < 360 || windKmh < 10) return 'moderate';
  return 'low';
}

/**
 * Identifies the pollutant driving the highest US AQI sub-index.
 */
export function detectDominantPollutant(
  pm25: number,
  pm10: number,
  no2: number,
  o3: number,
): 'PM2.5' | 'PM10' | 'NO2' | 'O3' {
  const { pm25Idx, pm10Idx, no2Idx, o3Idx } = calculatePollutantSubIndices(pm25, pm10, no2, o3);
  const candidates: ReadonlyArray<readonly ['PM2.5' | 'PM10' | 'NO2' | 'O3', number]> = [
    ['PM2.5', pm25Idx],
    ['PM10', pm10Idx],
    ['NO2', no2Idx],
    ['O3', o3Idx],
  ];
  let best = candidates[0] ?? (['PM2.5', pm25Idx] as const);
  for (const candidate of candidates) {
    if (candidate[1] > best[1]) {
      best = candidate;
    }
  }
  return best[0];
}

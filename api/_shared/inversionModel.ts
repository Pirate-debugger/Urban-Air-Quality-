import {
  WHO_PM25_24H_GUIDELINE_UG_M3,
  assessInversionRisk,
  calculateCompositeUsAqi,
  classifyUsAqi,
  detectDominantPollutant,
  roundTo,
} from './aqi.js';
import type {
  AirQualitySnapshot,
  CityPreset,
  HourlyReading,
  InversionWindow,
  VentilationWindow,
} from './types.js';

const DIURNAL_FACTORS: readonly number[] = [
  1.18, 1.15, 1.12, 1.1, 1.08, 1.14, 1.24, 1.32, 1.26, 1.05, 0.84, 0.72, 0.64, 0.61, 0.65, 0.72,
  0.84, 1.02, 1.21, 1.34, 1.38, 1.35, 1.28, 1.22,
];

const PBL_CURVE: readonly number[] = [
  0.05, 0.03, 0.02, 0.0, 0.01, 0.04, 0.08, 0.14, 0.28, 0.52, 0.76, 0.92, 1.0, 0.98, 0.88, 0.7,
  0.44, 0.22, 0.12, 0.08, 0.05, 0.04, 0.04, 0.05,
];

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

function buildSynthesizedHour(
  preset: CityPreset,
  baseDate: Date,
  factor: number,
  hour: number,
): HourlyReading {
  const pblFactor = PBL_CURVE.at(hour) ?? 0.2;
  const boundaryLayerM = Math.round(
    preset.minBoundaryLayerM + pblFactor * (preset.maxBoundaryLayerM - preset.minBoundaryLayerM),
  );
  const windKmh = roundTo(preset.windKmh * (0.75 + 0.55 * pblFactor), 1);
  const pm25 = roundTo(preset.baselinePm25 * factor, 1);
  const pm10 = roundTo(preset.baselinePm10 * (0.95 * factor + 0.05), 1);
  const no2 = roundTo(
    preset.baselineNo2 * (hour >= 7 && hour <= 22 ? 0.85 + 0.35 * (factor - 0.6) : 0.72),
    1,
  );
  const o3 = roundTo(preset.baselineO3 * (0.65 + 0.75 * pblFactor), 1);
  const readingDate = new Date(baseDate);
  readingDate.setHours(hour);

  return {
    hour,
    isoTime: readingDate.toISOString(),
    pm25,
    pm10,
    no2,
    o3,
    co: roundTo(preset.baselineCoMgM3 * factor, 2),
    usAqi: calculateCompositeUsAqi(pm25, pm10, no2, o3),
    tempC: roundTo(preset.tempC - 3.5 + 7.0 * pblFactor, 1),
    humidityPct: Math.min(96, Math.max(32, Math.round(preset.humidityPct + 8 - 18 * pblFactor))),
    windKmh,
    boundaryLayerM,
    inversionRisk: assessInversionRisk(boundaryLayerM, windKmh),
  };
}

/**
 * Generates a realistic 24-hour winter diurnal smog curve based on thermal inversion physics.
 */
export function buildRegionalWinterSnapshot(preset: CityPreset, now = new Date()): AirQualitySnapshot {
  const baseDate = new Date(now);
  baseDate.setMinutes(0, 0, 0);

  const hourly = DIURNAL_FACTORS.map((factor, hour) =>
    buildSynthesizedHour(preset, baseDate, factor, hour),
  );

  const currentHourIdx = Math.min(23, Math.max(0, now.getHours()));
  const currentReading =
    hourly.at(currentHourIdx) ?? buildSynthesizedHour(preset, baseDate, 1, currentHourIdx);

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
    bestVentilationWindow: findBestVentilationWindow(hourly),
    peakInversionWindow: findPeakInversionWindow(hourly),
    winterSmogDriverSummary: preset.typicalWinterDriver,
  };
}

/**
 * Formats an integer hour pair [startHour, endHour] into a 24-hour HH:00 - HH:00 label.
 */
export function formatHourRange(startHour: number, endHour: number): string {
  const pad = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`;
  return `${pad(startHour)} - ${pad(endHour)}`;
}

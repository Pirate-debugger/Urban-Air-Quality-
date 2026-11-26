import { WHO_PM25_24H_GUIDELINE_UG_M3, roundTo } from './aqi.js';
import type { IndoorDecayPoint, IndoorSimulationParams } from './types.js';

const DECAY_SAMPLE_MINUTES = [0, 10, 20, 30, 45, 60, 90, 120, 150, 180] as const;

function calculateTimeToWhoSafeMinutes(
  initialPm25: number,
  steadyStateWithHack: number,
  totalLossRatePerHr: number,
): number | null {
  if (initialPm25 <= WHO_PM25_24H_GUIDELINE_UG_M3) return 0;
  if (steadyStateWithHack >= WHO_PM25_24H_GUIDELINE_UG_M3) return null;

  const ratio =
    (WHO_PM25_24H_GUIDELINE_UG_M3 - steadyStateWithHack) /
    Math.max(0.01, initialPm25 - steadyStateWithHack);
  if (ratio <= 0 || ratio >= 1) return null;

  return Math.max(1, Math.round((-Math.log(ratio) / totalLossRatePerHr) * 60));
}

/**
 * Well-mixed indoor box-model PM2.5 decay simulation for Corsi-Rosenthal / HEPA filtration:
 * C(t) = Css + (C0 - Css) * exp(-lambda_total * t)
 */
export function simulateIndoorDecay(params: IndoorSimulationParams): {
  curve: IndoorDecayPoint[];
  minutesToWhoSafe: number | null;
  steadyStateWithHack: number;
  steadyStateBaseline: number;
} {
  const roomVolumeM3 = Math.max(18, params.roomAreaM2 * params.ceilingHeightM);
  const lambdaFilter = (Math.max(0, params.filterCadrCfm) * 1.699) / roomVolumeM3;
  const lambdaNatBaseline = 0.82;
  const lambdaNatSealed = params.weatherSealed ? 0.34 : 0.78;
  const penetrationSealed = params.weatherSealed ? 0.44 : 0.7;
  const kDeposition = 0.25;
  const indoorSourceRate = params.indoorSourceActive ? 28 : 0;

  const steadyStateBaseline =
    (0.72 * lambdaNatBaseline * params.outdoorPm25 + indoorSourceRate) /
    (lambdaNatBaseline + kDeposition);
  const totalLossHack = lambdaNatSealed + kDeposition + lambdaFilter;
  const steadyStateWithHack =
    (penetrationSealed * lambdaNatSealed * params.outdoorPm25 + indoorSourceRate) /
    Math.max(0.1, totalLossHack);
  const initialPm25 = Math.max(steadyStateBaseline, params.outdoorPm25 * 0.65);

  const curve: IndoorDecayPoint[] = DECAY_SAMPLE_MINUTES.map((minute) => {
    const tHr = minute / 60;
    return {
      minute,
      baselinePm25: roundTo(
        steadyStateBaseline +
          (initialPm25 - steadyStateBaseline) * Math.exp(-(lambdaNatBaseline + kDeposition) * tHr),
        1,
      ),
      withHackPm25: roundTo(
        steadyStateWithHack + (initialPm25 - steadyStateWithHack) * Math.exp(-totalLossHack * tHr),
        1,
      ),
      whoGuidelinePm25: WHO_PM25_24H_GUIDELINE_UG_M3,
    };
  });

  return {
    curve,
    minutesToWhoSafe: calculateTimeToWhoSafeMinutes(initialPm25, steadyStateWithHack, totalLossHack),
    steadyStateWithHack: roundTo(steadyStateWithHack, 1),
    steadyStateBaseline: roundTo(steadyStateBaseline, 1),
  };
}

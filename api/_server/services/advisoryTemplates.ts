import type {
  AirQualitySnapshot,
  HouseholdProfile,
  IndoorHackRecommendation,
  RoutineBlock,
} from '../../_shared/types.js';
import { sanitizeUserText } from './security.js';

/**
 * Generates chronological 24-hour low-emission routine blocks aligned with inversion phases.
 */
export function buildRoutineBlocks(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
  ventRange: string,
  peakRange: string,
): RoutineBlock[] {
  const blocks: RoutineBlock[] = [
    {
      id: 'routine_morning',
      timeWindow: '06:30 - 10:00',
      phase: 'morning_inversion',
      activity: 'Morning commute, school drop-off & indoor breakfast',
      lowEmissionAction:
        profile.commuteMode === 'petrol_car' || profile.commuteMode === 'diesel_car'
          ? 'Combine school/work trips, turn off engine while waiting (zero idling), or take transit/carpool; keep windows closed with cabin recirculation ON.'
          : 'Wear a fit-checked N95/FFP2 respirator outdoors, take quieter side streets one block away from arterial traffic, and keep morning exercise indoors.',
      whyItWorks:
        'Cold engines emit 3-5x more PM2.5/NOx before catalytic converters warm up, while morning boundary-layer compression concentrates tailpipe exhaust at street level.',
      exposureReductionPct: 38,
      priority: 'critical',
    },
    {
      id: 'routine_midday',
      timeWindow: ventRange,
      phase: 'midday_mixing',
      activity: 'Strategic cross-ventilation & essential outdoor errands',
      lowEmissionAction: `Open opposite windows briefly (10-15 min) ONLY if outdoor PM2.5 dips below indoor levels (~${snapshot.bestVentilationWindow.avgPm25} ug/m3) to purge indoor CO2/NO2, then complete outdoor walks and grocery runs.`,
      whyItWorks: `Midday thermal mixing expands the atmospheric boundary layer to ~${snapshot.bestVentilationWindow.avgBoundaryLayerM}m, delivering the lowest 2-hour ambient PM2.5 concentration of the day.`,
      exposureReductionPct: 32,
      priority: 'recommended',
    },
    {
      id: 'routine_evening',
      timeWindow: peakRange,
      phase: 'evening_commute',
      activity: 'Dinner preparation & peak winter smog lockdown',
      lowEmissionAction:
        profile.cookingFuel === 'induction_electric'
          ? 'Keep doors/windows weather-sealed, cook with lids on to minimize steam/oil aerosols, and run kitchen hood or HEPA unit.'
          : 'Switch simmering/boiling to electric kettle or induction hotplate, run range hood, seal bottom door gaps with rolled damp towels, and run air purifier on high.',
      whyItWorks:
        'Evening cooling rapidly collapses the boundary layer while rush-hour traffic and neighborhood heating peak simultaneously; unvented flame cooking compounds indoor NO2 and ultrafine particles.',
      exposureReductionPct: 54,
      priority: 'critical',
    },
    {
      id: 'routine_overnight',
      timeWindow: '22:00 - 06:30',
      phase: 'overnight_sealing',
      activity: 'Clean-air bedroom sanctuary & low-emission sleep heating',
      lowEmissionAction:
        profile.heatingSource === 'wood_fireplace' || profile.heatingSource === 'coal_stove'
          ? 'Extinguish solid fuel before bedtime, seal bedroom door perimeter, use layered thermal bedding + localized electric warmth, and run MERV-13/HEPA filter on quiet medium speed.'
          : 'Create one clean-air sleeping room with doors closed, purifier running continuously at medium speed, and avoid burning candles or incense.',
      whyItWorks:
        'Eight hours of sleep represent one-third of daily lung volume; reducing bedroom PM2.5 below 15 ug/m3 gives airways critical nocturnal recovery from daytime smog.',
      exposureReductionPct: 68,
      priority: 'critical',
    },
  ];

  const note = sanitizeUserText(profile.lifestyleNote ?? '', 200);
  const firstBlock = blocks.at(0);
  if (note.length > 0 && firstBlock) {
    blocks[0] = {
      ...firstBlock,
      lowEmissionAction: `${firstBlock.lowEmissionAction} Tailored note considered: "${note}".`,
    };
  }
  return blocks;
}

/**
 * Generates cost-tiered indoor air filtration, envelope sealing, and source-control hacks.
 */
export function buildIndoorHacks(
  roomAreaM2: number,
  roomVolume: number,
): IndoorHackRecommendation[] {
  return [
    {
      id: 'hack_cr_box',
      title: `DIY Corsi-Rosenthal MERV-13 Air Cleaner (${roomAreaM2} m2 Room)`,
      category: 'filtration',
      costTier: 'low_cost',
      estimatedCostUsd: '$55 - $75',
      steps: [
        'Tape four 50x50 cm MERV-13 (or F7-F9) pleated HVAC filters into a cube with airflow arrows pointing inward.',
        'Seal a cardboard bottom plate and mount a standard 50 cm box fan on top blowing upward.',
        'Attach a small cardboard shroud ring on the fan corners to prevent edge backflow, and run continuously on low/medium.',
      ],
      pm25ReductionPct: 78,
      directImpactExplanation: `Delivers ~320-380 CFM clean air (~${((320 * 1.7) / Math.max(20, roomVolume)).toFixed(1)} air changes/hr in your ${roomVolume} m3 room), cutting indoor fine particles faster than most $250 commercial purifiers.`,
    },
    {
      id: 'hack_draft_sealing',
      title: 'Zero-Cost Door Sweep & Window Weatherstrip Envelope',
      category: 'sealing',
      costTier: 'zero_cost',
      estimatedCostUsd: '$0 - $12',
      steps: [
        'Press rolled damp cloth or foam draft stoppers along bottom gaps of exterior doors and leaky window sashes before evening inversion.',
        'Designate one interior bedroom as your primary clean-air refuge so filtration works in a smaller enclosed volume.',
        'Keep bathroom and kitchen exhaust fans off when not actively cooking/showering to avoid pulling smoggy outdoor air through cracks.',
      ],
      pm25ReductionPct: 36,
      directImpactExplanation:
        'Cuts smoky outdoor air infiltration rate by ~55%, allowing your indoor filter to hold PM2.5 near WHO safe thresholds even during hazardous outdoor episodes.',
    },
    {
      id: 'hack_wet_cleaning_source',
      title: 'Wet-Mopping & Clean-Cooking Source Control',
      category: 'source_control',
      costTier: 'zero_cost',
      estimatedCostUsd: '$0',
      steps: [
        'Replace dry sweeping and feather dusting with damp microfiber mopping every 2 days so settled toxic dust is captured rather than re-aerosolized.',
        'Use lids on pots, cook on back burners under an exhaust hood, or boil water with an electric kettle instead of open gas flames.',
        'Leave outdoor shoes at the entry mat to prevent heavy-metal and PAH-bound soot from entering living spaces.',
      ],
      pm25ReductionPct: 29,
      directImpactExplanation:
        'Eliminates indoor resuspension spikes and avoids trapped indoor NO2 from gas burners during sealed-window winter days.',
    },
    {
      id: 'hack_warning_ozone',
      title: 'Avoid Ozone-Generating "Ionizers", Incense & Scented Candles',
      category: 'safety_warning',
      costTier: 'zero_cost',
      estimatedCostUsd: '$0 saved',
      steps: [
        'Turn OFF any plasma/ionizer function on purifiers unless certified UL 2998 zero-ozone; ozone irritates lungs and reacts with indoor VOCs to form secondary ultrafine aerosols.',
        'Pause incense sticks, agarbatti, mosquito coils, and paraffin candles during winter smog alerts—one incense stick can match heavy roadside traffic indoors.',
      ],
      pm25ReductionPct: 24,
      directImpactExplanation:
        'Prevents hidden indoor pollution peaks that frequently exceed outdoor smog levels in tightly sealed winter homes.',
    },
  ];
}

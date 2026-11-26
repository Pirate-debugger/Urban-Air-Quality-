import {
  formatHourRange,
  WHO_PM25_24H_GUIDELINE_UG_M3,
} from '../../_shared/physics.js';
import type {
  AirQualitySnapshot,
  AssistantReply,
  HouseholdProfile,
  IndoorHackRecommendation,
  RoutineBlock,
} from '../../_shared/types.js';
import { sanitizeUserText } from './security.js';

export interface SynthesizedAdvisoryCore {
  executiveSummary: string;
  inversionScienceExplainer: string;
  familyProtectionAlerts: string[];
  routineBlocks: RoutineBlock[];
  indoorHacks: IndoorHackRecommendation[];
}

/**
 * Builds targeted exposure alerts tailored to household vulnerability groups and indoor fuel hazards.
 */
export function buildFamilyProtectionAlerts(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): string[] {
  const alerts: string[] = [];
  const { usAqi, pm25, boundaryLayerM, whoPm25Multiple } = snapshot.current;

  if (usAqi >= 151) {
    alerts.push(
      `Severe Smog Alert (US AQI ${usAqi} | PM2.5 ${pm25} ug/m3 = ${whoPm25Multiple}x WHO guideline): Keep windows sealed during thermal inversion peaks (${formatHourRange(snapshot.peakInversionWindow.startHour, snapshot.peakInversionWindow.endHour)}) and run indoor HEPA/MERV-13 filtration continuously.`,
    );
  } else if (usAqi >= 101) {
    alerts.push(
      `Sensitive Group Warning (US AQI ${usAqi} | ${whoPm25Multiple}x WHO guideline): Limit sustained outdoor exertion and shift errands into the ${formatHourRange(snapshot.bestVentilationWindow.startHour, snapshot.bestVentilationWindow.endHour)} mixing window.`,
    );
  } else {
    alerts.push(
      `Moderate Winter Baseline (US AQI ${usAqi}): Maintain low-emission habits today to prevent overnight thermal inversion accumulation (current PBL height ${boundaryLayerM}m).`,
    );
  }

  if (profile.sensitivities.includes('asthma_copd')) {
    alerts.push(
      'Asthma / COPD Protocol: Keep rescue inhaler accessible, pre-run bedroom air filtration 60 minutes before sleep, and wear a tight-fitting N95/FFP2 respirator outdoors when PM2.5 exceeds 35 ug/m3.',
    );
  }

  if (profile.sensitivities.includes('children')) {
    alerts.push(
      'Children Protection: Children breathe ~50% more air per kg of body weight than adults and walk closer to tailpipe height; shift outdoor play indoors when AQI > 150 and enforce zero-idling at school drop-off.',
    );
  }

  if (profile.sensitivities.includes('elderly') || profile.sensitivities.includes('pregnant')) {
    alerts.push(
      'Cardiovascular & Maternal Safeguard: Avoid early-morning outdoor walks before 10:30 AM when cold stagnant air traps ultrafine particulates; monitor indoor relative humidity between 40-50%.',
    );
  }

  if (profile.cookingFuel === 'biomass_wood' || profile.heatingSource === 'wood_fireplace' || profile.heatingSource === 'coal_stove') {
    alerts.push(
      'Indoor Combustion Hazard: Solid-fuel cooking or hearth fires rapidly raise indoor PM2.5 above 250 ug/m3 even when outdoor doors are shut. Prioritize electric/induction alternatives and active exhaust.',
    );
  }

  return alerts.slice(0, 5);
}

interface TopicMatchContext {
  profile: HouseholdProfile;
  snapshot: AirQualitySnapshot;
  ventRange: string;
  peakRange: string;
}

interface TopicHandler {
  keywords: readonly string[];
  build: (ctx: TopicMatchContext) => Pick<AssistantReply, 'answer' | 'keyTakeaways' | 'estimatedImpactNote'>;
}

const ASSISTANT_TOPIC_HANDLERS: readonly TopicHandler[] = [
  {
    keywords: ['window', 'ventilat', 'open'],
    build: ({ snapshot, ventRange, peakRange }) => ({
      answer: `In ${snapshot.locationName} today (current PM2.5: ${snapshot.current.pm25} ug/m3), avoid opening windows during the ${peakRange} thermal inversion when stagnant cold air traps pollutants near ground level. Your safest brief cross-ventilation window is ${ventRange}, when solar warming lifts the boundary layer to ~${snapshot.bestVentilationWindow.avgBoundaryLayerM}m and outdoor PM2.5 dips near ${snapshot.bestVentilationWindow.avgPm25} ug/m3.`,
      keyTakeaways: [
        `Keep windows sealed tightly during ${peakRange} peak smog.`,
        `Cross-ventilate for 10-15 minutes only during ${ventRange} if indoor air feels stuffy.`,
        'Restart your HEPA / Corsi-Rosenthal filter on high immediately after closing windows.',
      ],
      estimatedImpactNote: 'Timing ventilation correctly prevents ~40-55% unnecessary indoor PM2.5 infiltration.',
    }),
  },
  {
    keywords: ['mask', 'school', 'kid', 'child', 'walk'],
    build: ({ snapshot, ventRange }) => ({
      answer: `At US AQI ${snapshot.current.usAqi} in ${snapshot.locationName}, cloth and loose surgical masks let 50-75% of fine PM2.5 slip around gaps. For children or commuters outdoors, choose a snug, nose-wire-fitted N95, KN95, or FFP2 mask (or pediatric KF94/N95) and shift outdoor walks to ${ventRange}. At school gates, turning off idling car engines eliminates concentrated tailpipe NO2 right at children's breathing height.`,
      keyTakeaways: [
        'Use fit-checked N95/FFP2/KF94 respirators rather than cloth or surgical masks.',
        `Schedule outdoor movement during ${ventRange} rather than morning/evening peaks.`,
        'Coordinate carpool or zero-idling zones at school pickup.',
      ],
      estimatedImpactNote: 'A well-fitted N95 reduces inhaled outdoor PM2.5 dose by 90-95%.',
    }),
  },
  {
    keywords: ['cook', 'stove', 'kitchen', 'heat', 'wood'],
    build: ({ profile }) => ({
      answer: `Inside a sealed ${profile.roomAreaM2} m2 home during winter smog, indoor combustion (${profile.cookingFuel.replace('_', ' ')} and ${profile.heatingSource.replace('_', ' ')}) is often the biggest hidden driver of poor indoor air. Shifting simmering/boiling to an electric kettle or induction hotplate with pot lids on removes flame NO2, while replacing solid-fuel hearth heating with sealed envelope insulation and electric zone warmth eliminates indoor and neighborhood smoke plumes.`,
      keyTakeaways: [
        'Use lids on pots and electric appliances (kettle/induction/pressure cooker) whenever possible.',
        'Run exhaust ventilation while cooking, then seal and run indoor HEPA filtration.',
        'Eliminate indoor wood/coal burning, candles, and incense during inversion alerts.',
      ],
      estimatedImpactNote:
        'Eliminating unvented indoor flame/smoke sources cuts indoor NO2 by 80%+ and prevents >100 ug/m3 PM2.5 indoor spikes.',
    }),
  },
];

function buildRoutineBlocks(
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

function buildIndoorHacks(roomAreaM2: number, roomVolume: number): IndoorHackRecommendation[] {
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

/**
 * Generates a deterministic, physics-grounded daily routine and indoor-air plan when
 * GenAI is disabled or unavailable.
 */
export function synthesizeAdvisoryFallback(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): SynthesizedAdvisoryCore {
  const ventRange = formatHourRange(
    snapshot.bestVentilationWindow.startHour,
    snapshot.bestVentilationWindow.endHour,
  );
  const peakRange = formatHourRange(
    snapshot.peakInversionWindow.startHour,
    snapshot.peakInversionWindow.endHour,
  );
  const roomVolume = Math.round(profile.roomAreaM2 * profile.ceilingHeightM);

  return {
    executiveSummary: `${snapshot.locationName} is currently at US AQI ${snapshot.current.usAqi} (PM2.5 ${snapshot.current.pm25} ug/m3, ${snapshot.current.whoPm25Multiple}x the WHO 24-hour safe limit of ${WHO_PM25_24H_GUIDELINE_UG_M3} ug/m3). By timing outdoor errands for ${ventRange}, sealing your ${profile.roomAreaM2} m2 (${roomVolume} m3) living zone during ${peakRange}, and shifting ${profile.commuteMode.replace('_', ' ')} and ${profile.cookingFuel.replace('_', ' ')} habits, your ${profile.householdSize}-person household avoids substantial smog inhalation and local emissions.`,
    inversionScienceExplainer: `During winter nights and mornings in ${snapshot.locationName}, surface cooling creates a shallow planetary boundary layer (${snapshot.peakInversionWindow.minBoundaryLayerM}m at peak inversion) capped by warmer air aloft. Like a lid over a pot, this inversion prevents traffic NOx, heating smoke, and moisture-swollen aerosols from rising until midday sunlight lifts the mixing layer to ~${snapshot.bestVentilationWindow.avgBoundaryLayerM}m.`,
    familyProtectionAlerts: buildFamilyProtectionAlerts(profile, snapshot),
    routineBlocks: buildRoutineBlocks(profile, snapshot, ventRange, peakRange),
    indoorHacks: buildIndoorHacks(profile.roomAreaM2, roomVolume),
  };
}

/**
 * Generates deterministic, question-aware air-quality assistant guidance when live GenAI is inactive.
 */
export function synthesizeAssistantFallback(
  question: string,
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): AssistantReply {
  const cleanQ = sanitizeUserText(question, 300).toLowerCase();
  const ctx: TopicMatchContext = {
    profile,
    snapshot,
    ventRange: formatHourRange(
      snapshot.bestVentilationWindow.startHour,
      snapshot.bestVentilationWindow.endHour,
    ),
    peakRange: formatHourRange(
      snapshot.peakInversionWindow.startHour,
      snapshot.peakInversionWindow.endHour,
    ),
  };

  const matched = ASSISTANT_TOPIC_HANDLERS.find((handler) =>
    handler.keywords.some((kw) => cleanQ.includes(kw)),
  );

  const core = matched
    ? matched.build(ctx)
    : {
        answer: `Based on ${snapshot.locationName}'s current conditions (US AQI ${snapshot.current.usAqi}, PM2.5 ${snapshot.current.pm25} ug/m3) and your ${profile.householdSize}-person ${profile.housingType.replace('_', ' ')} profile: prioritize sealing your primary ${profile.roomAreaM2} m2 living zone with a MERV-13 Corsi-Rosenthal or HEPA purifier, avoid outdoor peaks during ${ctx.peakRange}, use ${ctx.ventRange} for any brief airing out, and adopt low-emission swaps in your ${profile.commuteMode.replace('_', ' ')} and ${profile.cookingFuel.replace('_', ' ')} routines.`,
        keyTakeaways: [
          `Peak inversion trap: ${ctx.peakRange} (stay sealed indoors).`,
          `Best mixing window: ${ctx.ventRange} (~${snapshot.bestVentilationWindow.avgPm25} ug/m3).`,
          'Pair indoor filtration + source control + low-emission commute swaps for maximum impact.',
        ],
        estimatedImpactNote:
          'Combined routine + IAQ + low-emission swaps typically reduce daily inhaled PM2.5 by 55-78%.',
      };

  return {
    ...core,
    suggestedFollowUps: [
      'When is the safest 15-minute window to open windows today?',
      'How fast will a DIY Corsi-Rosenthal box clean my bedroom?',
      'What low-cost swaps help most for our cooking and heating setup?',
    ],
    engine: 'physics_fallback',
    safetyFlagged: false,
  };
}

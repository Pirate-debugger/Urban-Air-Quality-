import { WHO_PM25_24H_GUIDELINE_UG_M3, formatHourRange } from '../../_shared/physics.js';
import type {
  AirQualitySnapshot,
  AssistantReply,
  HouseholdProfile,
  TailoredAdvisoryPlan,
} from '../../_shared/types.js';
import { buildIndoorHacks, buildRoutineBlocks } from './advisoryTemplates.js';
import { sanitizeUserText } from './security.js';

export type SynthesizedAdvisoryCore = Omit<
  TailoredAdvisoryPlan,
  'generatedAtIso' | 'engine' | 'modelLabel' | 'cacheHit' | 'sustainableSwaps' | 'impactLedger'
>;

interface TopicMatchContext {
  profile: HouseholdProfile;
  snapshot: AirQualitySnapshot;
  ventRange: string;
  peakRange: string;
}

interface TopicHandler {
  keywords: readonly string[];
  build: (
    ctx: TopicMatchContext,
  ) => Pick<AssistantReply, 'answer' | 'keyTakeaways' | 'estimatedImpactNote'>;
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
      estimatedImpactNote:
        'Timing ventilation correctly prevents ~40-55% unnecessary indoor PM2.5 infiltration.',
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

/**
 * Builds targeted exposure alerts tailored to household vulnerability groups and indoor fuel hazards.
 */
export function buildFamilyProtectionAlerts(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): string[] {
  const alerts: string[] = [];
  const aqi = snapshot.current.usAqi;
  const peakRange = formatHourRange(
    snapshot.peakInversionWindow.startHour,
    snapshot.peakInversionWindow.endHour,
  );
  const ventRange = formatHourRange(
    snapshot.bestVentilationWindow.startHour,
    snapshot.bestVentilationWindow.endHour,
  );

  if (aqi > 150) {
    alerts.push(
      `High Winter Smog Alert (US AQI ${aqi}): Cancel outdoor vigorous exercise during ${peakRange} and run clean-air filtration continuously in sleeping rooms.`,
    );
  } else if (aqi > 100) {
    alerts.push(
      `Sensitive Group Warning (US AQI ${aqi}): Shift outdoor errands strictly to the midday mixing window (${ventRange}).`,
    );
  } else {
    alerts.push(
      `Moderate Winter Baseline (US AQI ${aqi}): Keep evening windows sealed during cold-air pooling and avoid idle vehicle warm-ups.`,
    );
  }

  if (profile.sensitivities.includes('children') || profile.sensitivities.includes('asthma_copd')) {
    alerts.push(
      'Pediatric & Airway Priority: Use well-fitted N95/KF94/FFP2 masks during morning school transit and keep prescribed reliever inhalers accessible.',
    );
  }
  if (profile.sensitivities.includes('elderly') || profile.sensitivities.includes('pregnant')) {
    alerts.push(
      'Cardiopulmonary Protection: Fine PM2.5 triggers vascular stress during cold mornings; warm living spaces gently without solid-fuel smoke.',
    );
  }
  if (
    profile.cookingFuel === 'biomass_wood' ||
    profile.heatingSource === 'wood_fireplace' ||
    profile.heatingSource === 'coal_stove'
  ) {
    alerts.push(
      'Indoor Combustion Hazard: Unvented wood/coal combustion can drive indoor PM2.5 above 400 ug/m3—replace or ventilate sources before nighttime sealing.',
    );
  }

  return alerts.slice(0, 5);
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

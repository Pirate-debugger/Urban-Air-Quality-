import { WINTER_SEASON_DAYS } from '../../_shared/physics.js';
import type {
  AirQualitySnapshot,
  CommunityActionItem,
  CommunityEstimate,
  CommunityEstimateInput,
} from '../../_shared/types.js';

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function resolveSchoolRecessAdvisory(usAqi: number): string {
  if (usAqi > 200) {
    return 'Severe Smog Protocol (AQI > 200): Move all outdoor recess, sports, and morning assemblies indoors inside HEPA-filtered rooms; distribute fitted masks at dismissal.';
  }
  if (usAqi > 150) {
    return 'Unhealthy Smog Protocol (AQI 151-200): Cancel vigorous outdoor PE; shift brief low-exertion outdoor breaks strictly to midday mixing hours and keep inhalers accessible.';
  }
  if (usAqi > 100) {
    return 'Sensitive Group Advisory (AQI 101-150): Allow outdoor play only during midday mixing window while shifting asthma-prone students to filtered indoor stations during morning peaks.';
  }
  return 'Standard Precautionary Mode (AQI <= 100): Normal outdoor play during daylight hours; maintain zero-idling perimeter at school pickup gates.';
}

function buildCommunityActions(
  effectiveHouseholds: number,
  commuteNoxAvoidedKg: number,
  input: CommunityEstimateInput,
  cleanAirRefugeCapacityPeople: number,
  snapshot: AirQualitySnapshot,
  estimatedAmbientPm25DropPct: number,
): CommunityActionItem[] {
  return [
    {
      id: 'comm_walking_bus_carpool',
      title: 'Zero-Idling School Gate & Shared Carpool Loop',
      organizerRole: 'Parent Association / School Coordinator',
      directCommunityImpact: `Eliminates concentrated tailpipe NO2 and PM2.5 plumes around children's breathing height (-${roundTo(commuteNoxAvoidedKg, 1)} kg NOx/day across ${effectiveHouseholds} households).`,
    },
    {
      id: 'comm_cr_box_coop',
      title: 'Neighborhood Corsi-Rosenthal Filter Bulk-Buy Workshop',
      organizerRole: 'Resident Welfare / Community Center',
      directCommunityImpact: `Bulk MERV-13 filter & box-fan kits lower per-unit cost by ~35% and equip ${input.sharedCleanAirRooms} shared clean-air refuge spaces for ${cleanAirRefugeCapacityPeople} vulnerable residents.`,
    },
    {
      id: 'comm_wood_smoke_alert',
      title: 'Evening Thermal Inversion "No-Burn & Clean-Heat" Alert Pact',
      organizerRole: 'Block Captains / Municipal Liaison',
      directCommunityImpact: `Coordinating ${input.woodHeatingHoursAvoidedPerDay}h/day solid-fuel curtailment during peak inversion (${snapshot.peakInversionWindow.startHour}:00-${snapshot.peakInversionWindow.endHour}:00) cuts localized PM2.5 by ~${estimatedAmbientPm25DropPct}%.`,
    },
  ];
}

/**
 * Computes neighborhood-scale emission avoidance, clean-air refuge capacity,
 * and school recess guidance during severe winter smog episodes.
 */
export function estimateCommunityImpact(
  input: CommunityEstimateInput,
  snapshot: AirQualitySnapshot,
): CommunityEstimate {
  const effectiveHouseholds = Math.max(
    1,
    Math.round(input.participatingHouseholds * (input.adoptionRatePct / 100)),
  );

  // Commute shift (~0.025 g PM2.5/km, ~0.38 g NOx/km, ~0.18 kg CO2e/km) + solid fuel (~12.5 g PM2.5/hr)
  const commutePm25G = input.avgCommuteKmShifted * 0.025;
  const commuteNoxG = input.avgCommuteKmShifted * 0.38;
  const commuteCo2Kg = input.avgCommuteKmShifted * 0.18;
  const woodPm25G = input.woodHeatingHoursAvoidedPerDay * 12.5;
  const woodNoxG = input.woodHeatingHoursAvoidedPerDay * 2.8;
  const woodCo2Kg = input.woodHeatingHoursAvoidedPerDay * 1.9;

  const dailyPm25Kg = roundTo((effectiveHouseholds * (commutePm25G + woodPm25G)) / 1000, 2);
  const winterPm25Kg = roundTo(dailyPm25Kg * WINTER_SEASON_DAYS, 1);
  const dailyNoxKg = roundTo((effectiveHouseholds * (commuteNoxG + woodNoxG)) / 1000, 2);
  const winterCo2Tons = roundTo(
    (effectiveHouseholds * (commuteCo2Kg + woodCo2Kg) * WINTER_SEASON_DAYS) / 1000,
    1,
  );

  // Bounded street-canyon ambient concentration drop estimate (0.5% - 28%)
  const rawDrop =
    Math.log10(1 + effectiveHouseholds) *
    (0.9 + input.woodHeatingHoursAvoidedPerDay * 0.65 + input.avgCommuteKmShifted * 0.12);
  const estimatedAmbientPm25DropPct = roundTo(Math.min(28, Math.max(0.5, rawDrop)), 1);

  // Each ~60 m2 community refuge room with twin Corsi-Rosenthal units comfortably hosts ~28 residents
  const cleanAirRefugeCapacityPeople = input.sharedCleanAirRooms * 28;
  const commuteNoxAvoidedKg = (commuteNoxG * effectiveHouseholds) / 1000;

  return {
    participatingHouseholds: input.participatingHouseholds,
    effectiveHouseholds,
    adoptionRatePct: input.adoptionRatePct,
    dailyNeighborhoodPm25AvoidedKg: dailyPm25Kg,
    winterSeasonPm25AvoidedKg: winterPm25Kg,
    dailyNeighborhoodNoxAvoidedKg: dailyNoxKg,
    winterSeasonCo2eAvoidedTons: winterCo2Tons,
    estimatedAmbientPm25DropPct,
    schoolRecessAdvisory: resolveSchoolRecessAdvisory(snapshot.current.usAqi),
    cleanAirRefugeCapacityPeople,
    communityActions: buildCommunityActions(
      effectiveHouseholds,
      commuteNoxAvoidedKg,
      input,
      cleanAirRefugeCapacityPeople,
      snapshot,
      estimatedAmbientPm25DropPct,
    ),
  };
}

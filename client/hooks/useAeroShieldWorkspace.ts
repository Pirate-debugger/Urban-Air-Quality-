import { useCallback, useEffect, useRef, useState } from 'react';
import { CITY_PRESETS } from '../../api/_shared/cities.js';
import type {
  AirQualitySnapshot,
  CityPreset,
  HouseholdProfile,
  ImpactLedger,
  SustainableSwap,
  TailoredAdvisoryPlan,
} from '../../api/_shared/types.js';
import { fetchCities, generateTailoredPlan, simulateChoiceImpact } from '../api/client.js';
import { getErrorMessage } from '../utils/errors.js';

const DEFAULT_PROFILE: HouseholdProfile = {
  cityId: 'delhi_ncr',
  householdSize: 4,
  sensitivities: ['children', 'asthma_copd'],
  housingType: 'apartment',
  roomAreaM2: 32,
  ceilingHeightM: 2.8,
  commuteMode: 'petrol_car',
  dailyCommuteKm: 18,
  cookingFuel: 'gas_lpg',
  heatingSource: 'gas_furnace',
  budgetTier: 'low_cost',
};

/**
 * Coordinates AeroShield air-quality plan loading, swap simulation updates,
 * cancellation handling, and screen-reader status announcements.
 */
export function useAeroShieldWorkspace() {
  const [cities, setCities] = useState<readonly CityPreset[]>(CITY_PRESETS);
  const [profile, setProfile] = useState<HouseholdProfile>(DEFAULT_PROFILE);
  const [snapshot, setSnapshot] = useState<AirQualitySnapshot | null>(null);
  const [plan, setPlan] = useState<TailoredAdvisoryPlan | null>(null);
  const [swaps, setSwaps] = useState<SustainableSwap[]>([]);
  const [selectedSwapIds, setSelectedSwapIds] = useState<string[]>([]);
  const [impactLedger, setImpactLedger] = useState<ImpactLedger | null>(null);

  const [filterCadrCfm, setFilterCadrCfm] = useState(320);
  const [weatherSealed, setWeatherSealed] = useState(true);
  const [indoorSourceActive, setIndoorSourceActive] = useState(false);

  const [isGenerating, setIsGenerating] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveStatusMsg, setLiveStatusMsg] = useState('');

  const planAbortRef = useRef<AbortController | null>(null);

  const applyPlanResponse = useCallback(
    (result: { snapshot: AirQualitySnapshot; plan: TailoredAdvisoryPlan }) => {
      setSnapshot(result.snapshot);
      setPlan(result.plan);
      setSwaps(result.plan.sustainableSwaps);
      const defaults = result.plan.sustainableSwaps
        .filter((s) => s.defaultSelected)
        .map((s) => s.id);
      setSelectedSwapIds(defaults);
      setImpactLedger(result.plan.impactLedger);
      setLiveStatusMsg(
        `Updated plan for ${result.snapshot.locationName}. US AQI ${result.snapshot.current.usAqi}. Daily inhaled PM2.5 reduced by ${result.plan.impactLedger.inhaledReductionPct} percent.`,
      );
    },
    [],
  );

  const handleGeneratePlan = useCallback(
    async (targetProfile: HouseholdProfile) => {
      planAbortRef.current?.abort();
      const controller = new AbortController();
      planAbortRef.current = controller;

      setIsGenerating(true);
      setErrorMsg(null);

      try {
        const result = await generateTailoredPlan(targetProfile, controller.signal);
        applyPlanResponse(result);
        setIsGenerating(false);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(getErrorMessage(err, 'Unable to generate air quality plan.'));
        setIsGenerating(false);
      }
    },
    [applyPlanResponse],
  );

  useEffect(() => {
    const controller = new AbortController();

    fetchCities(controller.signal)
      .then((list) => {
        if (list.length > 0) setCities(list);
      })
      .catch(() => {
        // Offline preset catalog already preloaded in initial state
      });

    generateTailoredPlan(DEFAULT_PROFILE, controller.signal)
      .then((result) => {
        applyPlanResponse(result);
        setErrorMsg(null);
        setIsGenerating(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(getErrorMessage(err, 'Unable to generate air quality plan.'));
        setIsGenerating(false);
      });

    return () => {
      controller.abort();
      planAbortRef.current?.abort();
    };
  }, [applyPlanResponse]);

  const runImpactUpdate = useCallback(
    async (
      nextSwapIds: string[],
      nextCadr: number,
      nextSealed: boolean,
      nextSourceActive: boolean,
    ) => {
      try {
        const res = await simulateChoiceImpact({
          profile,
          selectedSwapIds: nextSwapIds,
          filterCadrCfm: nextCadr,
          weatherSealed: nextSealed,
          indoorSourceActive: nextSourceActive,
        });
        setSwaps(res.swaps);
        setImpactLedger(res.impactLedger);
        setLiveStatusMsg(
          `Simulated impact updated: ${res.impactLedger.optimizedDailyInhaledUg} micrograms per day inhaled (${res.impactLedger.inhaledReductionPct}% reduction).`,
        );
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, 'Impact simulation update failed.'));
      }
    },
    [profile],
  );

  const handleToggleSwap = (swapId: string) => {
    const exists = selectedSwapIds.includes(swapId);
    const nextIds = exists
      ? selectedSwapIds.filter((id) => id !== swapId)
      : [...selectedSwapIds, swapId];
    setSelectedSwapIds(nextIds);
    void runImpactUpdate(nextIds, filterCadrCfm, weatherSealed, indoorSourceActive);
  };

  const handleSimulationChange = (next: {
    filterCadrCfm: number;
    weatherSealed: boolean;
    indoorSourceActive: boolean;
  }) => {
    setFilterCadrCfm(next.filterCadrCfm);
    setWeatherSealed(next.weatherSealed);
    setIndoorSourceActive(next.indoorSourceActive);
    void runImpactUpdate(
      selectedSwapIds,
      next.filterCadrCfm,
      next.weatherSealed,
      next.indoorSourceActive,
    );
  };

  return {
    cities,
    profile,
    setProfile,
    snapshot,
    plan,
    swaps,
    selectedSwapIds,
    impactLedger,
    filterCadrCfm,
    weatherSealed,
    indoorSourceActive,
    isGenerating,
    errorMsg,
    liveStatusMsg,
    handleGeneratePlan,
    handleToggleSwap,
    handleSimulationChange,
  };
}

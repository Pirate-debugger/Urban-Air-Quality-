import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Bot, CalendarClock, Fan, Leaf, Users2 } from 'lucide-react';
import { CITY_PRESETS } from '../api/_shared/cities.js';
import type {
  AirQualitySnapshot,
  CityPreset,
  HouseholdProfile,
  ImpactLedger,
  SustainableSwap,
  TailoredAdvisoryPlan,
} from '../api/_shared/types.js';
import {
  fetchCities,
  generateTailoredPlan,
  simulateChoiceImpact,
} from './api/client.js';
import { AirQualityOverview } from './components/AirQualityOverview.js';
import { AssistantChatPanel } from './components/AssistantChatPanel.js';
import { CommunityHubTab } from './components/CommunityHubTab.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { HeaderBar } from './components/HeaderBar.js';
import { IndoorHacksTab } from './components/IndoorHacksTab.js';
import { LocationProfilePanel } from './components/LocationProfilePanel.js';
import { RoutinePlannerTab } from './components/RoutinePlannerTab.js';
import { SustainableSwapsTab } from './components/SustainableSwapsTab.js';

type WorkspaceTabId = 'routine' | 'indoor' | 'swaps' | 'community' | 'assistant';

const TABS: readonly { id: WorkspaceTabId; label: string }[] = [
  { id: 'routine', label: 'Daily Routine' },
  { id: 'indoor', label: 'Indoor Air Lab' },
  { id: 'swaps', label: 'Choice Impact & Swaps' },
  { id: 'community', label: 'Community Hub' },
  { id: 'assistant', label: 'Ask GenAI Advisor' },
];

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

export function App() {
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

  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('routine');
  const [isGenerating, setIsGenerating] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveStatusMsg, setLiveStatusMsg] = useState('');

  const tabRefs = useRef<Map<WorkspaceTabId, HTMLButtonElement>>(new Map());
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
        const message = err instanceof Error ? err.message : 'Unable to generate air quality plan.';
        setErrorMsg(message);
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
        // Preset cities remain available offline
      });

    generateTailoredPlan(DEFAULT_PROFILE, controller.signal)
      .then((result) => {
        applyPlanResponse(result);
        setErrorMsg(null);
        setIsGenerating(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message = err instanceof Error ? err.message : 'Unable to generate air quality plan.';
        setErrorMsg(message);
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
        const msg = err instanceof Error ? err.message : 'Impact simulation update failed.';
        setErrorMsg(msg);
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

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let targetIndex = -1;
    if (event.key === 'ArrowRight') {
      targetIndex = (index + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = TABS.length - 1;
    }

    const targetTab = targetIndex >= 0 ? TABS.at(targetIndex) : undefined;
    if (targetTab) {
      event.preventDefault();
      setActiveTab(targetTab.id);
      tabRefs.current.get(targetTab.id)?.focus();
    }
  };

  const renderTabIcon = (id: WorkspaceTabId) => {
    switch (id) {
      case 'routine':
        return <CalendarClock size={16} aria-hidden="true" />;
      case 'indoor':
        return <Fan size={16} aria-hidden="true" />;
      case 'swaps':
        return <Leaf size={16} aria-hidden="true" />;
      case 'community':
        return <Users2 size={16} aria-hidden="true" />;
      case 'assistant':
        return <Bot size={16} aria-hidden="true" />;
    }
  };

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="sr-only" aria-live="polite">
        {liveStatusMsg}
      </div>

      <HeaderBar
        engine={plan?.engine ?? 'physics_fallback'}
        snapshot={snapshot}
        cacheHit={plan?.cacheHit ?? false}
      />

      <main id="main-content" className="main-container">
        <LocationProfilePanel
          cities={cities}
          profile={profile}
          onProfileChange={setProfile}
          onSubmitPlan={() => {
            void handleGeneratePlan(profile);
          }}
          isGenerating={isGenerating}
        />

        <div className="workspace-col">
          {errorMsg && (
            <div className="error-banner" role="alert">
              {errorMsg}
            </div>
          )}

          <ErrorBoundary fallbackTitle="Air quality display encountered an error">
            {snapshot ? (
              <AirQualityOverview snapshot={snapshot} />
            ) : (
              <section className="card" aria-busy="true" aria-label="Loading air quality snapshot">
                <p>Loading regional air quality and thermal inversion telemetry...</p>
              </section>
            )}
          </ErrorBoundary>

          {plan && snapshot && impactLedger && (
            <ErrorBoundary fallbackTitle="Action workspace encountered an error">
              <section className="card" aria-labelledby="workspace-tabs-heading">
              <h2 id="workspace-tabs-heading" className="section-heading">
                Tailored Family &amp; Community Action Workspace
              </h2>

              <div className="tablist" role="tablist" aria-label="Action modules">
                {TABS.map((tab, idx) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        if (el) {
                          tabRefs.current.set(tab.id, el);
                        } else {
                          tabRefs.current.delete(tab.id);
                        }
                      }}
                      id={`tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={`panel-${tab.id}`}
                      tabIndex={selected ? 0 : -1}
                      className="tab-btn"
                      onClick={() => {
                        setActiveTab(tab.id);
                      }}
                      onKeyDown={(e) => {
                        handleTabKeyDown(e, idx);
                      }}
                    >
                      {renderTabIcon(tab.id)}
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div
                id="panel-routine"
                role="tabpanel"
                aria-labelledby="tab-routine"
                hidden={activeTab !== 'routine'}
              >
                {activeTab === 'routine' && <RoutinePlannerTab plan={plan} />}
              </div>

              <div
                id="panel-indoor"
                role="tabpanel"
                aria-labelledby="tab-indoor"
                hidden={activeTab !== 'indoor'}
              >
                {activeTab === 'indoor' && (
                  <IndoorHacksTab
                    plan={plan}
                    profile={profile}
                    snapshot={snapshot}
                    impactLedger={impactLedger}
                    filterCadrCfm={filterCadrCfm}
                    weatherSealed={weatherSealed}
                    indoorSourceActive={indoorSourceActive}
                    onSimulationChange={handleSimulationChange}
                  />
                )}
              </div>

              <div
                id="panel-swaps"
                role="tabpanel"
                aria-labelledby="tab-swaps"
                hidden={activeTab !== 'swaps'}
              >
                {activeTab === 'swaps' && (
                  <SustainableSwapsTab
                    swaps={swaps}
                    selectedSwapIds={selectedSwapIds}
                    impactLedger={impactLedger}
                    onToggleSwap={handleToggleSwap}
                  />
                )}
              </div>

              <div
                id="panel-community"
                role="tabpanel"
                aria-labelledby="tab-community"
                hidden={activeTab !== 'community'}
              >
                {activeTab === 'community' && (
                  <CommunityHubTab
                    key={profile.cityId}
                    cityId={profile.cityId}
                    cityName={snapshot.locationName}
                  />
                )}
              </div>

              <div
                id="panel-assistant"
                role="tabpanel"
                aria-labelledby="tab-assistant"
                hidden={activeTab !== 'assistant'}
              >
                {activeTab === 'assistant' && (
                  <AssistantChatPanel profile={profile} locationName={snapshot.locationName} />
                )}
              </div>
              </section>
            </ErrorBoundary>
          )}
        </div>
      </main>

      <footer className="app-footer">
        AeroShield uses US EPA 2024 PM2.5 AQI breakpoints, WHO 24-hour guidelines (15 µg/m³), and
        well-mixed indoor decay physics. Always follow local public health emergency alerts during
        severe smog events.
      </footer>
    </div>
  );
}

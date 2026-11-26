import { useRef, useState, type KeyboardEvent } from 'react';
import { Bot, CalendarClock, Fan, Leaf, Users2 } from 'lucide-react';
import type {
  AirQualitySnapshot,
  HouseholdProfile,
  ImpactLedger,
  SustainableSwap,
  TailoredAdvisoryPlan,
} from '../../api/_shared/types.js';
import { AssistantChatPanel } from './AssistantChatPanel.js';
import { CommunityHubTab } from './CommunityHubTab.js';
import { ErrorBoundary } from './ErrorBoundary.js';
import { IndoorHacksTab } from './IndoorHacksTab.js';
import { RoutinePlannerTab } from './RoutinePlannerTab.js';
import { SustainableSwapsTab } from './SustainableSwapsTab.js';

type WorkspaceTabId = 'routine' | 'indoor' | 'swaps' | 'community' | 'assistant';

const TABS: readonly { id: WorkspaceTabId; label: string }[] = [
  { id: 'routine', label: 'Daily Routine' },
  { id: 'indoor', label: 'Indoor Air Lab' },
  { id: 'swaps', label: 'Choice Impact & Swaps' },
  { id: 'community', label: 'Community Hub' },
  { id: 'assistant', label: 'Ask GenAI Advisor' },
];

function renderTabIcon(id: WorkspaceTabId) {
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
}

interface WorkspaceTabsProps {
  plan: TailoredAdvisoryPlan;
  profile: HouseholdProfile;
  snapshot: AirQualitySnapshot;
  swaps: readonly SustainableSwap[];
  selectedSwapIds: readonly string[];
  impactLedger: ImpactLedger;
  filterCadrCfm: number;
  weatherSealed: boolean;
  indoorSourceActive: boolean;
  onSimulationChange: (next: {
    filterCadrCfm: number;
    weatherSealed: boolean;
    indoorSourceActive: boolean;
  }) => void;
  onToggleSwap: (swapId: string) => void;
}

/**
 * Keyboard-navigable WAI-ARIA tablist hosting the five AeroShield action modules.
 */
export function WorkspaceTabs({
  plan,
  profile,
  snapshot,
  swaps,
  selectedSwapIds,
  impactLedger,
  filterCadrCfm,
  weatherSealed,
  indoorSourceActive,
  onSimulationChange,
  onToggleSwap,
}: WorkspaceTabsProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('routine');
  const tabRefs = useRef<Map<WorkspaceTabId, HTMLButtonElement>>(new Map());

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

  return (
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
              onSimulationChange={onSimulationChange}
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
              onToggleSwap={onToggleSwap}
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
  );
}

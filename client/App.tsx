import { AirQualityOverview } from './components/AirQualityOverview.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { HeaderBar } from './components/HeaderBar.js';
import { LocationProfilePanel } from './components/LocationProfilePanel.js';
import { WorkspaceTabs } from './components/WorkspaceTabs.js';
import { useAeroShieldWorkspace } from './hooks/useAeroShieldWorkspace.js';

/**
 * Root AeroShield application layout connecting the household profile panel,
 * live winter-smog telemetry, and five specialized advisory tabs.
 */
export function App() {
  const {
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
  } = useAeroShieldWorkspace();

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
            <WorkspaceTabs
              plan={plan}
              profile={profile}
              snapshot={snapshot}
              swaps={swaps}
              selectedSwapIds={selectedSwapIds}
              impactLedger={impactLedger}
              filterCadrCfm={filterCadrCfm}
              weatherSealed={weatherSealed}
              indoorSourceActive={indoorSourceActive}
              onSimulationChange={handleSimulationChange}
              onToggleSwap={handleToggleSwap}
            />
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

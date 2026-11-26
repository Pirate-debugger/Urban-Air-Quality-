import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import axe from 'axe-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../../client/App.js';
import { ApiClientError, fetchAirQuality } from '../../client/api/client.js';
import { AirQualityOverview } from '../../client/components/AirQualityOverview.js';
import { AssistantChatPanel } from '../../client/components/AssistantChatPanel.js';
import { CommunityHubTab } from '../../client/components/CommunityHubTab.js';
import { ErrorBoundary } from '../../client/components/ErrorBoundary.js';
import { HeaderBar } from '../../client/components/HeaderBar.js';
import { IndoorHacksTab } from '../../client/components/IndoorHacksTab.js';
import { SustainableSwapsTab } from '../../client/components/SustainableSwapsTab.js';
import { TimeSeriesChart } from '../../client/components/TimeSeriesChart.js';
import { getErrorMessage } from '../../client/utils/errors.js';
import { buildApp } from '../../api/_server/app.js';
import type { AppConfig } from '../../api/_server/config.js';
import { getCityPresetById } from '../../api/_shared/cities.js';
import { buildRegionalWinterSnapshot } from '../../api/_shared/physics.js';
import type { AqiCategory } from '../../api/_shared/types.js';

const TEST_CONFIG: AppConfig = {
  port: 3001,
  host: '127.0.0.1',
  nodeEnv: 'test',
  geminiApiKey: undefined,
  geminiModel: 'gemini-3.8-flash',
  geminiFastModel: 'gemini-3.5-flash-lite',
  enableLiveAqi: false,
  upstreamTimeoutMs: 2000,
};

describe('AeroShield App Component & WCAG Accessibility Suite', () => {
  let serverApp: Awaited<ReturnType<typeof buildApp>>;
  const printSpy = vi.fn();

  beforeAll(async () => {
    serverApp = await buildApp({ config: TEST_CONFIG, rateLimitMax: 500 });

    const bridgedFetch: typeof fetch = async (input, init) => {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.pathname + input.search
            : input.url;
      const method = (init?.method ?? 'GET').toUpperCase() as 'GET' | 'POST';
      const payload = typeof init?.body === 'string' ? init.body : undefined;

      const res = await serverApp.inject({
        method,
        url: rawUrl,
        ...(payload ? { payload, headers: { 'content-type': 'application/json' } } : {}),
      });

      return new Response(res.body, {
        status: res.statusCode,
        headers: { 'content-type': 'application/json' },
      });
    };

    vi.stubGlobal('fetch', bridgedFetch);
    vi.stubGlobal('print', printSpy);
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await serverApp.close();
  });

  it('exercises profile customization, all 5 interactive tabs, keyboard nav, and passes axe-core', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/New Delhi \/ NCR, India/i)).toBeInTheDocument();
    });

    // Test direct client helper fetchAirQuality + ApiClientError path
    const aqCheck = await fetchAirQuality({ lat: 40.76, lon: -111.89, name: 'Salt Lake Valley' });
    expect(aqCheck.snapshot.locationName).toBe('Salt Lake Valley');
    const aqCity = await fetchAirQuality({ cityId: 'london' });
    expect(aqCity.snapshot.locationName).toContain('London');
    await expect(fetchAirQuality({ lat: 999, lon: 0 })).rejects.toBeInstanceOf(ApiClientError);

    // Click Print Brief button
    await user.click(screen.getByRole('button', { name: /print brief/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Customize profile panel fields including numeric inputs
    await user.selectOptions(screen.getByLabelText(/urban smog region \/ city/i), 'salt_lake_city');
    await user.click(screen.getByLabelText(/use custom gps coordinates/i));
    const placeInput = screen.getByLabelText(/neighborhood \/ place name/i);
    await user.clear(placeInput);
    await user.type(placeInput, 'Sugar House');
    fireEvent.change(screen.getByLabelText(/latitude/i), { target: { value: '40.72' } });
    fireEvent.change(screen.getByLabelText(/longitude/i), { target: { value: '-111.86' } });
    fireEvent.change(screen.getByLabelText(/people in home/i), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/primary room/i), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText(/ceiling \(m\)/i), { target: { value: '3.0' } });
    fireEvent.change(screen.getByLabelText(/daily distance/i), { target: { value: '25' } });

    await user.click(screen.getByLabelText(/elderly adults/i));
    await user.selectOptions(screen.getByLabelText(/home type/i), 'detached_house');
    await user.selectOptions(screen.getByLabelText(/primary commute/i), 'diesel_car');
    await user.selectOptions(screen.getByLabelText(/cooking fuel/i), 'biomass_wood');
    await user.selectOptions(screen.getByLabelText(/winter heating/i), 'wood_fireplace');
    await user.selectOptions(screen.getByLabelText(/solution budget preference/i), 'moderate');
    await user.type(screen.getByLabelText(/family routine notes/i), 'Dog walk at noon');
    await user.click(screen.getByRole('button', { name: /update tailored action plan/i }));

    await waitFor(() => {
      expect(screen.getByText(/Sugar House, Custom Location/i)).toBeInTheDocument();
    });

    // Disable custom coords back to preset city
    await user.click(screen.getByLabelText(/use custom gps coordinates/i));
    await user.selectOptions(screen.getByLabelText(/urban smog region \/ city/i), 'krakow');
    await user.click(screen.getByRole('button', { name: /update tailored action plan/i }));

    await waitFor(() => {
      expect(screen.getByText(/Krakow, Poland/i)).toBeInTheDocument();
    });

    // Check accessible data table toggle
    const tableToggle = screen.getByRole('button', { name: /view accessible data table/i });
    await user.click(tableToggle);
    expect(screen.getByRole('table')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /hide data table/i }));

    // Also test clearing numeric inputs falls back cleanly
    fireEvent.change(screen.getByLabelText(/people in home/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/primary room/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/ceiling \(m\)/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/daily distance/i), { target: { value: '' } });

    // Run axe-core on initial Routine tab
    const routineAxe = await axe.run(container);
    expect(routineAxe.violations).toEqual([]);

    // Keyboard End -> Home -> unhandled key -> ArrowRight navigation across tabs
    const routineTab = screen.getByRole('tab', { name: /daily routine/i });
    routineTab.focus();
    await user.keyboard('{Escape}');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: /ask genai advisor/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.keyboard('{Home}');
    expect(routineTab).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}');

    // Indoor Air Lab interactions
    const indoorTab = screen.getByRole('tab', { name: /indoor air lab/i });
    expect(indoorTab).toHaveAttribute('aria-selected', 'true');
    fireEvent.change(screen.getByLabelText(/air cleaner cadr/i), { target: { value: '260' } });
    await user.selectOptions(screen.getByLabelText(/quick filter setup preset/i), '520');
    await user.click(screen.getByLabelText(/door & window draft sealing applied/i));
    await user.click(screen.getByLabelText(/unvented indoor cooking/i));

    const indoorAxe = await axe.run(container);
    expect(indoorAxe.violations).toEqual([]);

    // Choice Impact & Swaps interactions
    indoorTab.focus();
    await user.keyboard('{ArrowRight}');
    const swapsTab = screen.getByRole('tab', { name: /choice impact & swaps/i });
    expect(swapsTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Direct Impact of Your Active Choices/i)).toBeInTheDocument();
    const swapCheckbox = screen.getByLabelText(/seal room envelope/i);
    await user.click(swapCheckbox);
    await user.click(swapCheckbox);

    const swapsAxe = await axe.run(container);
    expect(swapsAxe.violations).toEqual([]);

    // Community Hub interactions
    swapsTab.focus();
    await user.keyboard('{ArrowRight}');
    const communityTab = screen.getByRole('tab', { name: /community hub/i });
    expect(communityTab).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => {
      expect(screen.getByText(/School & Youth Advisory/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/neighborhood households/i), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/participation rate/i), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText(/car\/two-wheeler km shifted/i), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/solid-fuel \/ wood-fire hours/i), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/shared clean-air community refuge/i), { target: { value: '10' } });
    await waitFor(() => {
      expect(screen.getByText('400')).toBeInTheDocument();
    });
    const communityAxe = await axe.run(container);
    expect(communityAxe.violations).toEqual([]);

    // Ask GenAI Advisor interactions (fast mode + quick prompt + custom question + follow-up button)
    communityTab.focus();
    await user.keyboard('{ArrowRight}');
    await user.selectOptions(screen.getByLabelText(/model speed \/ depth/i), 'fast');
    await user.click(screen.getByRole('button', { name: /when is the safest 15-minute window/i }));
    await waitFor(() => {
      expect(screen.getByText(/thermal inversion when stagnant cold air/i)).toBeInTheDocument();
    });

    const chatInput = screen.getByLabelText(/ask a follow-up tailored/i);
    await user.type(chatInput, 'What mask should kids wear?');
    await user.click(screen.getByRole('button', { name: /ask advisor/i }));
    await waitFor(() => {
      expect(screen.getByText(/fit-checked N95\/FFP2\/KF94/i)).toBeInTheDocument();
    });

    // Click rendered follow-up suggestion chip on latest assistant turn & verify speaker labels
    expect(screen.getAllByText('You').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('AeroShield Advisor').length).toBeGreaterThanOrEqual(3);
    await user.click(screen.getByRole('button', { name: /How fast will a DIY Corsi-Rosenthal box/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/Impact Note:/i)).toHaveLength(3);
    });

    // ArrowLeft keyboard wrap from Indoor back to Routine
    const assistantTab = screen.getByRole('tab', { name: /ask genai advisor/i });
    assistantTab.focus();
    await user.keyboard('{ArrowLeft}');
    expect(communityTab).toHaveAttribute('aria-selected', 'true');

    const chatAxe = await axe.run(container);
    expect(chatAxe.violations).toEqual([]);
  }, 15_000);

  it('renders HeaderBar live badges, IndoorHacksTab custom/no-safe branches, Community error alert, and ErrorBoundary recovery', async () => {
    const user = userEvent.setup();
    const snapshot = buildRegionalWinterSnapshot(getCityPresetById('delhi_ncr'));

    const { rerender } = render(
      <HeaderBar
        engine="gemini-3.8-flash"
        snapshot={{ ...snapshot, source: 'open_meteo_live' }}
        cacheHit={true}
      />,
    );
    expect(screen.getByText(/GenAI Live \(gemini-3\.8-flash\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Live Open-Meteo AQ \(Cached\)/i)).toBeInTheDocument();

    // Test ErrorBoundary fallback and recovery
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let shouldThrow = true;
    function FlakyWidget() {
      if (shouldThrow) {
        throw new Error('Transient panel failure');
      }
      return <p>Recovered successfully</p>;
    }
    rerender(
      <ErrorBoundary>
        <FlakyWidget />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Transient panel failure');
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong displaying this section');
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: /try recovering panel/i }));
    expect(screen.getByText('Recovered successfully')).toBeInTheDocument();
    errorSpy.mockRestore();

    // Test IndoorHacksTab with null minutesToWhoSafeIndoor + custom CADR (260)
    rerender(
      <IndoorHacksTab
        plan={{
          generatedAtIso: new Date().toISOString(),
          engine: 'physics_fallback',
          modelLabel: 'Physics Engine',
          cacheHit: false,
          executiveSummary: 'Summary',
          inversionScienceExplainer: 'Explainer',
          familyProtectionAlerts: ['Alert'],
          routineBlocks: [],
          indoorHacks: [
            {
              id: 'h1',
              title: 'Sealing Envelope',
              category: 'sealing',
              costTier: 'zero_cost',
              estimatedCostUsd: '$0',
              steps: ['Seal doors'],
              pm25ReductionPct: 35,
              directImpactExplanation: 'Cuts infiltration.',
            },
          ],
          sustainableSwaps: [],
          impactLedger: {
            baselineDailyInhaledUg: 500,
            optimizedDailyInhaledUg: 420,
            inhaledReductionUg: 80,
            inhaledReductionPct: 16,
            cigaretteEquivBefore: 1.6,
            cigaretteEquivAfter: 1.3,
            cigaretteEquivAvoided: 0.3,
            dailyPm25EmissionsAvoidedG: 1,
            dailyNoxEmissionsAvoidedG: 2,
            dailyCo2eAvoidedKg: 0.5,
            winterSeasonCo2eAvoidedKg: 45,
            monthlyNetSavingsUsd: 10,
            minutesToWhoSafeIndoor: null,
            decayCurve: [
              { minute: 0, baselinePm25: 120, withHackPm25: 120, whoGuidelinePm25: 15 },
              { minute: 180, baselinePm25: 100, withHackPm25: 42, whoGuidelinePm25: 15 },
            ],
          },
        }}
        profile={{
          cityId: 'delhi_ncr',
          householdSize: 2,
          sensitivities: ['general'],
          housingType: 'apartment',
          roomAreaM2: 30,
          ceilingHeightM: 2.8,
          commuteMode: 'public_transit',
          dailyCommuteKm: 5,
          cookingFuel: 'induction_electric',
          heatingSource: 'electric_heat_pump',
          budgetTier: 'zero_cost',
        }}
        snapshot={snapshot}
        impactLedger={{
          baselineDailyInhaledUg: 500,
          optimizedDailyInhaledUg: 420,
          inhaledReductionUg: 80,
          inhaledReductionPct: 16,
          cigaretteEquivBefore: 1.6,
          cigaretteEquivAfter: 1.3,
          cigaretteEquivAvoided: 0.3,
          dailyPm25EmissionsAvoidedG: 1,
          dailyNoxEmissionsAvoidedG: 2,
          dailyCo2eAvoidedKg: 0.5,
          winterSeasonCo2eAvoidedKg: 45,
          monthlyNetSavingsUsd: 10,
          minutesToWhoSafeIndoor: null,
          decayCurve: [
            { minute: 0, baselinePm25: 120, withHackPm25: 120, whoGuidelinePm25: 15 },
            { minute: 180, baselinePm25: 100, withHackPm25: 42, whoGuidelinePm25: 15 },
          ],
        }}
        filterCadrCfm={260}
        weatherSealed={false}
        indoorSourceActive={false}
        onSimulationChange={vi.fn()}
      />,
    );
    expect(screen.getByText(/Needs higher CADR \/ sealing/i)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Custom \(260 CFM\)/i })).toBeInTheDocument();

    // Test CommunityHubTab, AssistantChatPanel, and App error alert handling when API rejects
    const originalFetch = globalThis.fetch;
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Down' } }), { status: 500 })),
      );
      rerender(<CommunityHubTab cityId="delhi_ncr" cityName="New Delhi / NCR" />);
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Unable to update neighborhood projection/i);
      });

      rerender(
        <AssistantChatPanel
          profile={{
            cityId: 'delhi_ncr',
            householdSize: 2,
            sensitivities: ['general'],
            housingType: 'apartment',
            roomAreaM2: 30,
            ceilingHeightM: 2.8,
            commuteMode: 'public_transit',
            dailyCommuteKm: 5,
            cookingFuel: 'induction_electric',
            heatingSource: 'electric_heat_pump',
            budgetTier: 'zero_cost',
          }}
          locationName="New Delhi / NCR"
        />,
      );
      await user.click(screen.getByRole('button', { name: /When is the safest 15-minute window/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Down');
      });

      rerender(<App />);
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Down');
      });
    } finally {
      vi.stubGlobal('fetch', originalFetch);
    }

    // Also test IndoorHacksTab empty decayCurve fallback branch
    rerender(
      <IndoorHacksTab
        plan={{
          generatedAtIso: new Date().toISOString(),
          engine: 'physics_fallback',
          modelLabel: 'Physics Engine',
          cacheHit: false,
          executiveSummary: 'Summary',
          inversionScienceExplainer: 'Explainer',
          familyProtectionAlerts: ['Alert'],
          routineBlocks: [],
          indoorHacks: [],
          sustainableSwaps: [],
          impactLedger: {
            baselineDailyInhaledUg: 500,
            optimizedDailyInhaledUg: 420,
            inhaledReductionUg: 80,
            inhaledReductionPct: 16,
            cigaretteEquivBefore: 1.6,
            cigaretteEquivAfter: 1.3,
            cigaretteEquivAvoided: 0.3,
            dailyPm25EmissionsAvoidedG: 1,
            dailyNoxEmissionsAvoidedG: 2,
            dailyCo2eAvoidedKg: 0.5,
            winterSeasonCo2eAvoidedKg: 45,
            monthlyNetSavingsUsd: 10,
            minutesToWhoSafeIndoor: null,
            decayCurve: [],
          },
        }}
        profile={{
          cityId: 'delhi_ncr',
          householdSize: 2,
          sensitivities: ['general'],
          housingType: 'apartment',
          roomAreaM2: 30,
          ceilingHeightM: 2.8,
          commuteMode: 'public_transit',
          dailyCommuteKm: 5,
          cookingFuel: 'induction_electric',
          heatingSource: 'electric_heat_pump',
          budgetTier: 'zero_cost',
        }}
        snapshot={snapshot}
        impactLedger={{
          baselineDailyInhaledUg: 500,
          optimizedDailyInhaledUg: 420,
          inhaledReductionUg: 80,
          inhaledReductionPct: 16,
          cigaretteEquivBefore: 1.6,
          cigaretteEquivAfter: 1.3,
          cigaretteEquivAvoided: 0.3,
          dailyPm25EmissionsAvoidedG: 1,
          dailyNoxEmissionsAvoidedG: 2,
          dailyCo2eAvoidedKg: 0.5,
          winterSeasonCo2eAvoidedKg: 45,
          monthlyNetSavingsUsd: 10,
          minutesToWhoSafeIndoor: null,
          decayCurve: [],
        }}
        filterCadrCfm={0}
        weatherSealed={false}
        indoorSourceActive={false}
        onSimulationChange={vi.fn()}
      />,
    );
    expect(screen.getByText(/vs 0 µg\/m³ unfiltered baseline/i)).toBeInTheDocument();
  });

  it('renders every AQI category banner variant cleanly with non-color labels', () => {
    const snapshot = buildRegionalWinterSnapshot(getCityPresetById('london'));
    const { rerender } = render(
      <TimeSeriesChart
        ariaLabel="Chart without threshold line"
        xValues={[0, 60, 120]}
        xMin={0}
        xMax={120}
        xTicks={[
          { value: 0, label: '0' },
          { value: 120, label: '120' },
        ]}
        series={[{ id: 's1', label: 'PM2.5', color: '#0f766e', values: [30, 20, 12] }]}
        yAxisUnitLabel="ug/m3"
      />,
    );
    expect(screen.getByRole('img', { name: /Chart without threshold line/i })).toBeInTheDocument();

    rerender(
      <SustainableSwapsTab
        swaps={[
          {
            id: 'swap_cr',
            domain: 'indoor_air',
            currentPractice: 'Unfiltered',
            alternative: 'Run Corsi-Rosenthal filter',
            feasibilityTier: 'low_cost',
            dailyPm25AvoidedGrams: 0.2,
            dailyNoxAvoidedGrams: 0.1,
            dailyCo2eAvoidedKg: 0.1,
            dailyInhaledPm25SavedUg: 120,
            monthlyCostDeltaUsd: 5,
            directImpactExplanation: 'Cuts indoor smoke.',
            defaultSelected: true,
          },
        ]}
        selectedSwapIds={['swap_cr']}
        impactLedger={{
          baselineDailyInhaledUg: 400,
          optimizedDailyInhaledUg: 280,
          inhaledReductionUg: 120,
          inhaledReductionPct: 30,
          cigaretteEquivBefore: 1.3,
          cigaretteEquivAfter: 0.9,
          cigaretteEquivAvoided: 0.4,
          dailyPm25EmissionsAvoidedG: 0.2,
          dailyNoxEmissionsAvoidedG: 0.1,
          dailyCo2eAvoidedKg: 0.1,
          winterSeasonCo2eAvoidedKg: 9,
          monthlyNetSavingsUsd: -5,
          minutesToWhoSafeIndoor: 45,
          decayCurve: [],
        }}
        onToggleSwap={vi.fn()}
      />,
    );
    expect(screen.getByText(/-\$5\/mo net cost/i)).toBeInTheDocument();

    const baseSnapshot = snapshot;
    const categories: readonly AqiCategory[] = [
      'good',
      'moderate',
      'sensitive',
      'unhealthy',
      'very_unhealthy',
      'hazardous',
    ];

    for (const category of categories) {
      const { unmount } = render(
        <AirQualityOverview
          snapshot={{
            ...baseSnapshot,
            current: { ...baseSnapshot.current, category },
          }}
        />,
      );
      expect(screen.getByRole('heading', { name: /London/i })).toBeInTheDocument();
      unmount();
    }

    expect(getErrorMessage('string error', 'Fallback text')).toBe('Fallback text');
    expect(getErrorMessage(new Error('Concrete error'), 'Fallback text')).toBe('Concrete error');
  });

  it('surfaces workspace error alerts cleanly when swap simulation or plan regeneration fails', async () => {
    const user = userEvent.setup();
    const originalFetch = globalThis.fetch;
    let failImpact = true;
    let failNextPlan = false;

    try {
      vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (urlStr.includes('/api/v1/impact/simulate') && failImpact) {
          throw new Error('Impact network drop');
        }
        if (urlStr.includes('/api/v1/plan/generate') && failNextPlan) {
          throw new Error('Plan regeneration failed');
        }
        return originalFetch(input, init);
      });

      render(<App />);
      await waitFor(() => {
        expect(screen.getByText(/New Delhi \/ NCR, India/i)).toBeInTheDocument();
      });

      await user.click(screen.getByRole('tab', { name: /choice impact & swaps/i }));
      await user.click(screen.getByLabelText(/Run DIY Corsi-Rosenthal/i));
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Impact network drop');
      });

      failImpact = false;
      failNextPlan = true;
      await user.click(screen.getByRole('button', { name: /update tailored action plan/i }));
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Plan regeneration failed');
      });
    } finally {
      vi.stubGlobal('fetch', originalFetch);
    }
  });
});

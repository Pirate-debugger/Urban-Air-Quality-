import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import axe from 'axe-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../../client/App.js';
import { ApiClientError, fetchAirQuality } from '../../client/api/client.js';
import { AirQualityOverview } from '../../client/components/AirQualityOverview.js';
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

    // Run axe-core on initial Routine tab
    const routineAxe = await axe.run(container);
    expect(routineAxe.violations).toEqual([]);

    // Keyboard End -> Home -> ArrowRight navigation across tabs
    const routineTab = screen.getByRole('tab', { name: /daily routine/i });
    routineTab.focus();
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

    // Ask GenAI Advisor interactions (fast mode + quick prompt + custom question)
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

    const chatAxe = await axe.run(container);
    expect(chatAxe.violations).toEqual([]);
  });

  it('renders every AQI category banner variant cleanly with non-color labels', () => {
    const baseSnapshot = buildRegionalWinterSnapshot(getCityPresetById('london'));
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
  });
});

import type {
  AirQualitySnapshot,
  AssistantMessage,
  AssistantReply,
  CityPreset,
  CommunityEstimate,
  CommunityEstimateInput,
  HouseholdProfile,
  ImpactLedger,
  SustainableSwap,
  TailoredAdvisoryPlan,
} from '../../api/_shared/types.js';

/** Error type capturing HTTP status and machine-readable API error codes. */
export class ApiClientError extends Error {
  public constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const errObj = data.error as { message?: string; code?: string } | undefined;
    throw new ApiClientError(
      errObj?.message ?? `Request failed with status ${response.status}`,
      response.status,
      errObj?.code ?? 'API_ERROR',
    );
  }

  return data as T;
}

/** Fetches the curated winter-smog city presets from the backend. */
export async function fetchCities(signal?: AbortSignal): Promise<CityPreset[]> {
  const data = await requestJson<{ cities: CityPreset[] }>('/api/v1/cities', {
    signal: signal ?? null,
  });
  return data.cities;
}

/** Fetches current + 24h hourly air-quality telemetry by preset city or GPS coordinates. */
export async function fetchAirQuality(
  params: { cityId?: string; lat?: number; lon?: number; name?: string },
  signal?: AbortSignal,
): Promise<{ snapshot: AirQualitySnapshot; cacheHit: boolean }> {
  const qs = new URLSearchParams();
  if (params.lat !== undefined && params.lon !== undefined) {
    qs.set('lat', String(params.lat));
    qs.set('lon', String(params.lon));
    if (params.name) qs.set('name', params.name);
  } else if (params.cityId) {
    qs.set('cityId', params.cityId);
  }
  return requestJson<{ snapshot: AirQualitySnapshot; cacheHit: boolean }>(
    `/api/v1/air-quality?${qs.toString()}`,
    { signal: signal ?? null },
  );
}

/** Requests a tailored 24-hour smog routine and indoor air quality plan for a household profile. */
export async function generateTailoredPlan(
  profile: HouseholdProfile,
  signal?: AbortSignal,
): Promise<{ snapshot: AirQualitySnapshot; plan: TailoredAdvisoryPlan }> {
  return requestJson<{ snapshot: AirQualitySnapshot; plan: TailoredAdvisoryPlan }>(
    '/api/v1/plan/generate',
    {
      method: 'POST',
      body: JSON.stringify({ profile }),
      signal: signal ?? null,
    },
  );
}

/** Simulates real-time indoor CADR decay, exposure dose, and swap savings deltas. */
export async function simulateChoiceImpact(
  payload: {
    profile: HouseholdProfile;
    selectedSwapIds: string[];
    filterCadrCfm: number;
    weatherSealed: boolean;
    indoorSourceActive: boolean;
  },
  signal?: AbortSignal,
): Promise<{ swaps: SustainableSwap[]; impactLedger: ImpactLedger }> {
  return requestJson<{ swaps: SustainableSwap[]; impactLedger: ImpactLedger }>(
    '/api/v1/impact/simulate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: signal ?? null,
    },
  );
}

/** Calculates neighborhood-scale pollution avoidance and school clean-air refuge capacity. */
export async function fetchCommunityEstimate(
  payload: CommunityEstimateInput,
  signal?: AbortSignal,
): Promise<{ estimate: CommunityEstimate }> {
  return requestJson<{ estimate: CommunityEstimate }>('/api/v1/community/estimate', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal: signal ?? null,
  });
}

/** Sends a household-contextualized question to the conversational air-quality advisor. */
export async function askAssistant(
  payload: {
    profile: HouseholdProfile;
    question: string;
    history: AssistantMessage[];
    mode: 'fast' | 'detailed';
  },
  signal?: AbortSignal,
): Promise<{ reply: AssistantReply }> {
  return requestJson<{ reply: AssistantReply }>('/api/v1/assistant/ask', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal: signal ?? null,
  });
}

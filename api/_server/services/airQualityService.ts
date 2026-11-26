import { z } from 'zod';
import { getCityPresetById } from '../../_shared/cities.js';
import {
  assessInversionRisk,
  buildRegionalWinterSnapshot,
  calculateCompositeUsAqi,
  classifyUsAqi,
  detectDominantPollutant,
  findBestVentilationWindow,
  findPeakInversionWindow,
  WHO_PM25_24H_GUIDELINE_UG_M3,
} from '../../_shared/physics.js';
import type { AirQualitySnapshot, HourlyReading } from '../../_shared/types.js';
import type { AppConfig } from '../config.js';
import { LruTtlCache } from './cache.js';
import { buildSafeExternalUrl, sanitizeUserText } from './security.js';

const OpenMeteoAqSchema = z.object({
  timezone: z.string().optional(),
  hourly: z.object({
    time: z.array(z.string()).min(24),
    pm2_5: z.array(z.number().nullable()).min(24),
    pm10: z.array(z.number().nullable()).min(24),
    nitrogen_dioxide: z.array(z.number().nullable()).min(24),
    ozone: z.array(z.number().nullable()).min(24),
    carbon_monoxide: z.array(z.number().nullable()).min(24),
    us_aqi: z.array(z.number().nullable()).optional(),
  }),
});

const OpenMeteoWeatherSchema = z.object({
  timezone: z.string().optional(),
  hourly: z.object({
    time: z.array(z.string()).min(24),
    temperature_2m: z.array(z.number().nullable()).min(24),
    relative_humidity_2m: z.array(z.number().nullable()).min(24),
    wind_speed_10m: z.array(z.number().nullable()).min(24),
    boundary_layer_height: z.array(z.number().nullable()).optional(),
  }),
});

export interface AirQualityQuery {
  cityId?: string | undefined;
  lat?: number | undefined;
  lon?: number | undefined;
  name?: string | undefined;
}

export class AirQualityService {
  private readonly cache = new LruTtlCache<AirQualitySnapshot>(256, 15 * 60 * 1000);

  public constructor(
    private readonly config: AppConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  public async getSnapshot(query: AirQualityQuery): Promise<{
    snapshot: AirQualitySnapshot;
    cacheHit: boolean;
  }> {
    const preset = getCityPresetById(query.cityId ?? 'delhi_ncr');
    const hasCoords = query.lat !== undefined && query.lon !== undefined;
    const lat = hasCoords ? (query.lat ?? preset.latitude) : preset.latitude;
    const lon = hasCoords ? (query.lon ?? preset.longitude) : preset.longitude;
    const locationName = hasCoords
      ? sanitizeUserText(query.name ?? `Custom (${lat.toFixed(2)}, ${lon.toFixed(2)})`, 80)
      : preset.name;
    const country = hasCoords ? 'Custom Location' : preset.country;

    const cacheKey = hasCoords
      ? `coords:${lat.toFixed(2)},${lon.toFixed(2)}:${locationName}`
      : `city:${preset.id}`;

    const { value, cacheHit } = await this.cache.getOrCompute(cacheKey, async () => {
      if (!this.config.enableLiveAqi) {
        return this.buildPresetOrCustomFallback(preset, lat, lon, locationName, country);
      }

      try {
        return await this.fetchLiveOpenMeteo(
          lat,
          lon,
          locationName,
          country,
          preset.typicalWinterDriver,
        );
      } catch {
        return this.buildPresetOrCustomFallback(preset, lat, lon, locationName, country);
      }
    });

    return { snapshot: value, cacheHit };
  }

  private buildPresetOrCustomFallback(
    preset: ReturnType<typeof getCityPresetById>,
    lat: number,
    lon: number,
    locationName: string,
    country: string,
  ): AirQualitySnapshot {
    return buildRegionalWinterSnapshot({
      ...preset,
      latitude: lat,
      longitude: lon,
      name: locationName,
      country,
    });
  }

  private async fetchLiveOpenMeteo(
    lat: number,
    lon: number,
    locationName: string,
    country: string,
    winterDriver: string,
  ): Promise<AirQualitySnapshot> {
    const aqParams = new Map<string, string>([
      ['latitude', lat.toFixed(4)],
      ['longitude', lon.toFixed(4)],
      ['hourly', 'pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,us_aqi'],
      ['forecast_days', '1'],
      ['timezone', 'auto'],
    ]);

    const wxParams = new Map<string, string>([
      ['latitude', lat.toFixed(4)],
      ['longitude', lon.toFixed(4)],
      ['hourly', 'temperature_2m,relative_humidity_2m,wind_speed_10m,boundary_layer_height'],
      ['forecast_days', '1'],
      ['timezone', 'auto'],
    ]);

    const aqUrl = buildSafeExternalUrl('air-quality-api.open-meteo.com', '/v1/air-quality', aqParams);
    const wxUrl = buildSafeExternalUrl('api.open-meteo.com', '/v1/forecast', wxParams);

    const signal = AbortSignal.timeout(this.config.upstreamTimeoutMs);

    const [aqRes, wxRes] = await Promise.all([
      this.fetchFn(aqUrl.toString(), { signal, headers: { Accept: 'application/json' } }),
      this.fetchFn(wxUrl.toString(), { signal, headers: { Accept: 'application/json' } }),
    ]);

    if (!aqRes.ok || !wxRes.ok) {
      throw new Error(`Upstream Open-Meteo error: ${aqRes.status}/${wxRes.status}`);
    }

    const [aqJson, wxJson] = await Promise.all([aqRes.json(), wxRes.json()]);
    const aq = OpenMeteoAqSchema.parse(aqJson);
    const wx = OpenMeteoWeatherSchema.parse(wxJson);

    const hourly: HourlyReading[] = [];
    for (let hour = 0; hour < 24; hour += 1) {
      const pm25 = Math.max(0, Number((aq.hourly.pm2_5.at(hour) ?? 25).toFixed(1)));
      const pm10 = Math.max(0, Number((aq.hourly.pm10.at(hour) ?? pm25 * 1.4).toFixed(1)));
      const no2 = Math.max(0, Number((aq.hourly.nitrogen_dioxide.at(hour) ?? 30).toFixed(1)));
      const o3 = Math.max(0, Number((aq.hourly.ozone.at(hour) ?? 35).toFixed(1)));
      const coMg = Math.max(0, Number(((aq.hourly.carbon_monoxide.at(hour) ?? 450) / 1000).toFixed(2)));
      const windKmh = Math.max(0.5, Number((wx.hourly.wind_speed_10m.at(hour) ?? 6).toFixed(1)));
      const tempC = Number((wx.hourly.temperature_2m.at(hour) ?? 8).toFixed(1));
      const humidityPct = Math.round(wx.hourly.relative_humidity_2m.at(hour) ?? 70);
      const boundaryLayerM = Math.round(
        wx.hourly.boundary_layer_height?.at(hour) ?? (hour >= 11 && hour <= 16 ? 540 : 180),
      );
      const computedAqi = calculateCompositeUsAqi(pm25, pm10, no2, o3);
      const usAqi = Math.round(aq.hourly.us_aqi?.at(hour) ?? computedAqi);

      hourly.push({
        hour,
        isoTime: aq.hourly.time.at(hour) ?? new Date().toISOString(),
        pm25,
        pm10,
        no2,
        o3,
        co: coMg,
        usAqi,
        tempC,
        humidityPct,
        windKmh,
        boundaryLayerM,
        inversionRisk: assessInversionRisk(boundaryLayerM, windKmh),
      });
    }

    const currentHour = Math.min(23, Math.max(0, new Date().getHours()));
    const currentReading = hourly.at(currentHour) ?? hourly.at(0);
    if (!currentReading) {
      throw new Error('Hourly series empty');
    }

    const bestVentilationWindow = findBestVentilationWindow(hourly);
    const peakInversionWindow = findPeakInversionWindow(hourly);

    return {
      locationName,
      country,
      latitude: lat,
      longitude: lon,
      timezone: aq.timezone ?? wx.timezone ?? 'UTC',
      source: 'open_meteo_live',
      fetchedAtIso: new Date().toISOString(),
      current: {
        ...currentReading,
        category: classifyUsAqi(currentReading.usAqi),
        whoPm25Multiple: Number((currentReading.pm25 / WHO_PM25_24H_GUIDELINE_UG_M3).toFixed(1)),
        dominantPollutant: detectDominantPollutant(
          currentReading.pm25,
          currentReading.pm10,
          currentReading.no2,
          currentReading.o3,
        ),
      },
      hourly,
      bestVentilationWindow,
      peakInversionWindow,
      winterSmogDriverSummary: winterDriver,
    };
  }

  public clearCache(): void {
    this.cache.clear();
  }
}

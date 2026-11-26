import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  CloudFog,
  Flame,
  Gauge,
  ThermometerSnowflake,
} from 'lucide-react';
import { formatHourRange, WHO_PM25_24H_GUIDELINE_UG_M3 } from '../../api/_shared/physics.js';
import type { AirQualitySnapshot, AqiCategory } from '../../api/_shared/types.js';
import { AccessibleChartTable } from './AccessibleChartTable.js';
import { TimeSeriesChart } from './TimeSeriesChart.js';

interface AirQualityOverviewProps {
  snapshot: AirQualitySnapshot;
}

function getCategoryMeta(category: AqiCategory): { label: string; icon: 'good' | 'warn' | 'alert' } {
  switch (category) {
    case 'good':
      return { label: 'Good Air Quality', icon: 'good' };
    case 'moderate':
      return { label: 'Moderate Smog', icon: 'warn' };
    case 'sensitive':
      return { label: 'Unhealthy for Sensitive Groups', icon: 'warn' };
    case 'unhealthy':
      return { label: 'Unhealthy Winter Smog', icon: 'alert' };
    case 'very_unhealthy':
      return { label: 'Very Unhealthy Smog Alert', icon: 'alert' };
    case 'hazardous':
      return { label: 'Hazardous Inversion Emergency', icon: 'alert' };
  }
}

export function AirQualityOverview({ snapshot }: AirQualityOverviewProps) {
  const { current, hourly, bestVentilationWindow, peakInversionWindow } = snapshot;
  const meta = getCategoryMeta(current.category);

  const tableRows = hourly.map((h) => [
    `${String(h.hour).padStart(2, '0')}:00`,
    h.usAqi,
    `${h.pm25} µg/m³`,
    `${h.pm10} µg/m³`,
    `${h.no2} µg/m³`,
    `${h.boundaryLayerM} m`,
    `${h.windKmh} km/h`,
    h.inversionRisk.toUpperCase(),
  ]);

  return (
    <section className="card" aria-labelledby="aq-overview-heading">
      <div className={`aqi-banner aqi-banner--${current.category}`}>
        <div className="aqi-score-block">
          {meta.icon === 'good' && <CheckCircle2 size={36} aria-hidden="true" />}
          {meta.icon === 'warn' && <AlertTriangle size={36} aria-hidden="true" />}
          {meta.icon === 'alert' && <AlertOctagon size={36} aria-hidden="true" />}
          <div>
            <h2 id="aq-overview-heading" className="subsection-heading">
              {snapshot.locationName}, {snapshot.country} — {meta.label}
            </h2>
            <p className="field-hint">
              Dominant pollutant: <strong>{current.dominantPollutant}</strong> &middot;{' '}
              <strong>{current.whoPm25Multiple}x</strong> WHO 24-hour guideline (15 µg/m³)
            </p>
          </div>
        </div>

        <div className="aqi-score-block">
          <div>
            <span className="field-label">US AQI</span>
            <div className="aqi-number">{current.usAqi}</div>
          </div>
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-card">
          <p className="metric-label">
            <CloudFog size={14} aria-hidden="true" /> Fine Particulate (PM2.5)
          </p>
          <p className="metric-value">{current.pm25} µg/m³</p>
          <p className="metric-detail">WHO limit: {WHO_PM25_24H_GUIDELINE_UG_M3} µg/m³</p>
        </div>

        <div className="metric-card">
          <p className="metric-label">
            <Gauge size={14} aria-hidden="true" /> Coarse Dust (PM10)
          </p>
          <p className="metric-value">{current.pm10} µg/m³</p>
          <p className="metric-detail">CO: {current.co} mg/m³ &middot; O₃: {current.o3} µg/m³</p>
        </div>

        <div className="metric-card">
          <p className="metric-label">
            <Flame size={14} aria-hidden="true" /> Nitrogen Dioxide (NO₂)
          </p>
          <p className="metric-value">{current.no2} µg/m³</p>
          <p className="metric-detail">Traffic &amp; indoor gas flame indicator</p>
        </div>

        <div className="metric-card">
          <p className="metric-label">
            <ThermometerSnowflake size={14} aria-hidden="true" /> Inversion Lid (PBL Height)
          </p>
          <p className="metric-value">
            {current.boundaryLayerM} m ({current.inversionRisk.toUpperCase()})
          </p>
          <p className="metric-detail">
            {current.tempC}°C &middot; {current.humidityPct}% RH &middot; {current.windKmh} km/h wind
          </p>
        </div>
      </div>

      <div className="window-grid">
        <div className="window-card window-card--safe">
          <h3 className="subsection-heading">
            <Activity size={16} aria-hidden="true" /> Safest Mixing / Ventilation Window:{' '}
            {formatHourRange(bestVentilationWindow.startHour, bestVentilationWindow.endHour)}
          </h3>
          <p>{bestVentilationWindow.reason}</p>
        </div>

        <div className="window-card window-card--peak">
          <h3 className="subsection-heading">
            <AlertOctagon size={16} aria-hidden="true" /> Peak Smog Inversion Lockdown:{' '}
            {formatHourRange(peakInversionWindow.startHour, peakInversionWindow.endHour)}
          </h3>
          <p>{peakInversionWindow.reason}</p>
        </div>
      </div>

      <AccessibleChartTable
        title="24-Hour Winter Smog & Boundary-Layer Profile"
        summary={`Solid blue line tracks hourly PM2.5 (µg/m³); dashed slate line tracks Boundary Layer Height (×10 m). Lowest smog occurs at ${formatHourRange(bestVentilationWindow.startHour, bestVentilationWindow.endHour)}.`}
        tableCaption={`Hourly air quality and thermal inversion metrics for ${snapshot.locationName}`}
        headers={['Hour', 'US AQI', 'PM2.5', 'PM10', 'NO2', 'PBL Height', 'Wind', 'Inversion Risk']}
        rows={tableRows}
      >
        <TimeSeriesChart
          ariaLabel={`24-hour chart for ${snapshot.locationName}. Peak PM2.5 reaches ${peakInversionWindow.peakPm25} micrograms per cubic meter while safest window averages ${bestVentilationWindow.avgPm25}.`}
          xValues={hourly.map((h) => h.hour)}
          xMin={0}
          xMax={23}
          xTicks={[0, 6, 12, 18, 23].map((hour) => ({
            value: hour,
            label: `${String(hour).padStart(2, '0')}:00`,
          }))}
          series={[
            {
              id: 'pm25',
              label: 'Hourly PM2.5 (µg/m³)',
              color: '#0b4f6c',
              values: hourly.map((h) => h.pm25),
            },
            {
              id: 'pbl',
              label: 'Mixing Layer (×10 m)',
              color: '#64748b',
              strokeDasharray: '5 4',
              values: hourly.map((h) => Math.round(h.boundaryLayerM / 10)),
            },
          ]}
          threshold={{
            value: WHO_PM25_24H_GUIDELINE_UG_M3,
            label: `WHO 24h Safe (${WHO_PM25_24H_GUIDELINE_UG_M3} µg/m³)`,
            color: '#059669',
            strokeDasharray: '6 4',
          }}
          yAxisUnitLabel="µg/m³ / ×10m"
          yMaxFloor={40}
        />
      </AccessibleChartTable>
    </section>
  );
}

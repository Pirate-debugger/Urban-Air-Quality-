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

  // Build responsive SVG polyline coordinates (640 x 190 viewBox)
  const width = 640;
  const height = 190;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxPm25 = Math.max(40, ...hourly.map((h) => h.pm25), WHO_PM25_24H_GUIDELINE_UG_M3 * 1.5);
  const maxPbl = Math.max(400, ...hourly.map((h) => h.boundaryLayerM));

  const xForHour = (idx: number) => padL + (idx / Math.max(1, hourly.length - 1)) * plotW;
  const yForPm25 = (val: number) => padT + plotH - (val / maxPm25) * plotH;
  const yForPbl = (val: number) => padT + plotH - (val / maxPbl) * plotH;

  const pm25Points = hourly
    .map((h, i) => `${xForHour(i).toFixed(1)},${yForPm25(h.pm25).toFixed(1)}`)
    .join(' ');
  const pblPoints = hourly
    .map((h, i) => `${xForHour(i).toFixed(1)},${yForPbl(h.boundaryLayerM).toFixed(1)}`)
    .join(' ');
  const whoY = yForPm25(WHO_PM25_24H_GUIDELINE_UG_M3);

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
        summary={`Solid teal line tracks hourly PM2.5 (µg/m³); dashed slate line tracks Boundary Layer Height (m). Lowest smog occurs at ${formatHourRange(bestVentilationWindow.startHour, bestVentilationWindow.endHour)}.`}
        tableCaption={`Hourly air quality and thermal inversion metrics for ${snapshot.locationName}`}
        headers={['Hour', 'US AQI', 'PM2.5', 'PM10', 'NO2', 'PBL Height', 'Wind', 'Inversion Risk']}
        rows={tableRows}
      >
        <svg
          className="chart-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`24-hour chart for ${snapshot.locationName}. Peak PM2.5 reaches ${peakInversionWindow.peakPm25} micrograms per cubic meter while safest window averages ${bestVentilationWindow.avgPm25}.`}
        >
          <title>24-Hour PM2.5 and Boundary Layer Height Chart</title>
          <desc>{snapshot.winterSmogDriverSummary}</desc>

          <line x1={padL} y1={padT} x2={padL} y2={height - padB} stroke="#64748b" strokeWidth="1.5" />
          <line
            x1={padL}
            y1={height - padB}
            x2={width - padR}
            y2={height - padB}
            stroke="#64748b"
            strokeWidth="1.5"
          />

          <line
            x1={padL}
            y1={whoY}
            x2={width - padR}
            y2={whoY}
            stroke="#059669"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text x={padL + 4} y={Math.max(14, whoY - 4)} fontSize="11" fill="#065f46" fontWeight="700">
            WHO 24h Safe (15 µg/m³)
          </text>

          <polyline fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="4 4" points={pblPoints} />
          <polyline fill="none" stroke="#0b4f6c" strokeWidth="3" points={pm25Points} />

          <text x={padL} y={height - 8} fontSize="11" fill="#334155">
            00:00
          </text>
          <text x={padL + plotW * 0.25 - 14} y={height - 8} fontSize="11" fill="#334155">
            06:00
          </text>
          <text x={padL + plotW * 0.5 - 14} y={height - 8} fontSize="11" fill="#334155">
            12:00
          </text>
          <text x={padL + plotW * 0.75 - 14} y={height - 8} fontSize="11" fill="#334155">
            18:00
          </text>
          <text x={width - padR - 32} y={height - 8} fontSize="11" fill="#334155">
            23:00
          </text>
        </svg>
      </AccessibleChartTable>
    </section>
  );
}

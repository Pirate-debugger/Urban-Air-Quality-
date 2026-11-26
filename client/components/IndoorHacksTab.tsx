import { Fan, ShieldCheck, Wrench } from 'lucide-react';
import type {
  AirQualitySnapshot,
  HouseholdProfile,
  ImpactLedger,
  TailoredAdvisoryPlan,
} from '../../api/_shared/types.js';
import { AccessibleChartTable } from './AccessibleChartTable.js';
import { TimeSeriesChart } from './TimeSeriesChart.js';

interface IndoorHacksTabProps {
  plan: TailoredAdvisoryPlan;
  profile: HouseholdProfile;
  snapshot: AirQualitySnapshot;
  impactLedger: ImpactLedger;
  filterCadrCfm: number;
  weatherSealed: boolean;
  indoorSourceActive: boolean;
  onSimulationChange: (next: {
    filterCadrCfm: number;
    weatherSealed: boolean;
    indoorSourceActive: boolean;
  }) => void;
}

const PRESET_FILTERS: readonly { label: string; cfm: number }[] = [
  { label: 'No Filter (0 CFM)', cfm: 0 },
  { label: 'Single Box-Fan MERV-13 (180 CFM)', cfm: 180 },
  { label: 'Corsi-Rosenthal Cube (320 CFM)', cfm: 320 },
  { label: 'Dual HEPA + CR Box (520 CFM)', cfm: 520 },
];

export function IndoorHacksTab({
  plan,
  profile,
  snapshot,
  impactLedger,
  filterCadrCfm,
  weatherSealed,
  indoorSourceActive,
  onSimulationChange,
}: IndoorHacksTabProps) {
  const curve = impactLedger.decayCurve;
  const roomVolumeM3 = Math.round(profile.roomAreaM2 * profile.ceilingHeightM);
  const ach = ((filterCadrCfm * 1.699) / Math.max(18, roomVolumeM3)).toFixed(1);
  const finalCurvePoint = curve.at(-1);

  return (
    <div>
      <div className="card">
        <h3 className="section-heading">
          <Fan size={18} aria-hidden="true" />
          Indoor Air Quality Simulator ({profile.roomAreaM2} m² / {roomVolumeM3} m³ Living Zone)
        </h3>
        <p className="field-hint">
          Models well-mixed indoor PM2.5 clearance against {snapshot.current.pm25} µg/m³ outdoor smog.
        </p>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="cadr-range" className="field-label">
              Air Cleaner CADR: <strong>{filterCadrCfm} CFM</strong> ({ach} Air Changes/hr)
            </label>
            <input
              id="cadr-range"
              type="range"
              min={0}
              max={600}
              step={20}
              value={filterCadrCfm}
              onChange={(e) => {
                onSimulationChange({
                  filterCadrCfm: Number(e.target.value),
                  weatherSealed,
                  indoorSourceActive,
                });
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="cadr-preset" className="field-label">
              Quick Filter Setup Preset
            </label>
            <select
              id="cadr-preset"
              className="input-control"
              value={String(filterCadrCfm)}
              onChange={(e) => {
                onSimulationChange({
                  filterCadrCfm: Number(e.target.value),
                  weatherSealed,
                  indoorSourceActive,
                });
              }}
            >
              {PRESET_FILTERS.map((preset) => (
                <option key={preset.cfm} value={preset.cfm}>
                  {preset.label}
                </option>
              ))}
              {!PRESET_FILTERS.some((p) => p.cfm === filterCadrCfm) && (
                <option value={filterCadrCfm}>Custom ({filterCadrCfm} CFM)</option>
              )}
            </select>
          </div>
        </div>

        <div className="chip-grid">
          <label className="check-tile">
            <input
              type="checkbox"
              checked={weatherSealed}
              onChange={(e) => {
                onSimulationChange({
                  filterCadrCfm,
                  weatherSealed: e.target.checked,
                  indoorSourceActive,
                });
              }}
            />
            Door &amp; Window Draft Sealing Applied
          </label>

          <label className="check-tile">
            <input
              type="checkbox"
              checked={indoorSourceActive}
              onChange={(e) => {
                onSimulationChange({
                  filterCadrCfm,
                  weatherSealed,
                  indoorSourceActive: e.target.checked,
                });
              }}
            />
            Unvented Indoor Cooking / Candle / Smoke Active
          </label>
        </div>

        <div className="metric-grid">
          <div className="metric-card">
            <p className="metric-label">Time to WHO Safe (&le;15 µg/m³)</p>
            <p className="metric-value">
              {impactLedger.minutesToWhoSafeIndoor !== null
                ? `${impactLedger.minutesToWhoSafeIndoor} min`
                : 'Needs higher CADR / sealing'}
            </p>
            <p className="metric-detail">From initial winter smog infiltration</p>
          </div>
          <div className="metric-card">
            <p className="metric-label">3-Hour Filtered Room PM2.5</p>
            <p className="metric-value">{finalCurvePoint?.withHackPm25 ?? 0} µg/m³</p>
            <p className="metric-detail">
              vs {finalCurvePoint?.baselinePm25 ?? 0} µg/m³ unfiltered baseline
            </p>
          </div>
        </div>

        <AccessibleChartTable
          title="3-Hour Indoor PM2.5 Decay Curve"
          summary="Dashed orange line shows unfiltered indoor baseline; solid teal line shows PM2.5 with your filtration and sealing setup."
          tableCaption="Indoor PM2.5 decay trajectory over 180 minutes"
          headers={['Elapsed Time', 'Unfiltered Baseline', 'With IAQ Hack', 'WHO 24h Target']}
          rows={curve.map((pt) => [
            `${pt.minute} min`,
            `${pt.baselinePm25} µg/m³`,
            `${pt.withHackPm25} µg/m³`,
            `${pt.whoGuidelinePm25} µg/m³`,
          ])}
        >
          <TimeSeriesChart
            ariaLabel={`Indoor PM2.5 decay curve over 180 minutes. Filtered concentration reaches ${finalCurvePoint?.withHackPm25 ?? 0} micrograms per cubic meter compared to ${finalCurvePoint?.baselinePm25 ?? 0} unfiltered.`}
            xValues={curve.map((p) => p.minute)}
            xMin={0}
            xMax={180}
            xTicks={[
              { value: 0, label: '0 min' },
              { value: 90, label: '90 min' },
              { value: 180, label: '180 min' },
            ]}
            series={[
              {
                id: 'withHack',
                label: 'With IAQ Hack (µg/m³)',
                color: '#0f766e',
                values: curve.map((p) => p.withHackPm25),
              },
              {
                id: 'baseline',
                label: 'Unfiltered Baseline (µg/m³)',
                color: '#c2410c',
                strokeDasharray: '5 4',
                values: curve.map((p) => p.baselinePm25),
              },
            ]}
            threshold={{
              value: 15,
              label: 'WHO 24h Safe (15 µg/m³)',
              color: '#059669',
              strokeDasharray: '6 4',
            }}
            yAxisUnitLabel="µg/m³ PM2.5"
            yMaxFloor={40}
          />
        </AccessibleChartTable>
      </div>

      <h3 className="section-heading">
        <Wrench size={18} aria-hidden="true" />
        Actionable Indoor Air Quality Hacks
      </h3>
      <div className="card-grid">
        {plan.indoorHacks.map((hack) => (
          <article key={hack.id} className="item-card">
            <div className="header-inner">
              <span className="badge-tag">{hack.estimatedCostUsd}</span>
              <span
                className={`badge-tag ${hack.category === 'safety_warning' ? 'badge-tag--critical' : 'badge-tag--safe'}`}
              >
                <ShieldCheck size={13} aria-hidden="true" /> -{hack.pm25ReductionPct}% peak indoor PM2.5
              </span>
            </div>
            <h4 className="subsection-heading">{hack.title}</h4>
            <ol>
              {hack.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <div className="why-box">
              <strong>Why It Works:</strong> {hack.directImpactExplanation}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

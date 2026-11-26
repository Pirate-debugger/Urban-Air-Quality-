import { Fan, ShieldCheck, Wrench } from 'lucide-react';
import type {
  AirQualitySnapshot,
  HouseholdProfile,
  ImpactLedger,
  TailoredAdvisoryPlan,
} from '../../api/_shared/types.js';
import { AccessibleChartTable } from './AccessibleChartTable.js';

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
  const width = 620;
  const height = 185;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    40,
    ...curve.map((p) => Math.max(p.baselinePm25, p.withHackPm25, p.whoGuidelinePm25)),
  );
  const xForMin = (min: number) => padL + (min / 180) * plotW;
  const yForVal = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const basePoints = curve
    .map((p) => `${xForMin(p.minute).toFixed(1)},${yForVal(p.baselinePm25).toFixed(1)}`)
    .join(' ');
  const hackPoints = curve
    .map((p) => `${xForMin(p.minute).toFixed(1)},${yForVal(p.withHackPm25).toFixed(1)}`)
    .join(' ');
  const whoY = yForVal(15);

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
          <svg
            className="chart-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Indoor PM2.5 decay curve over 180 minutes. Filtered concentration reaches ${finalCurvePoint?.withHackPm25 ?? 0} micrograms per cubic meter compared to ${finalCurvePoint?.baselinePm25 ?? 0} unfiltered.`}
          >
            <title>Indoor PM2.5 Decay Curve</title>
            <desc>
              Exponential decay comparison of indoor particulate matter with filtration vs baseline.
            </desc>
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
            <polyline fill="none" stroke="#c2410c" strokeWidth="2.5" strokeDasharray="5 4" points={basePoints} />
            <polyline fill="none" stroke="#0f766e" strokeWidth="3" points={hackPoints} />
            <text x={padL} y={height - 8} fontSize="11" fill="#334155">
              0 min
            </text>
            <text x={padL + plotW * 0.5 - 18} y={height - 8} fontSize="11" fill="#334155">
              90 min
            </text>
            <text x={width - padR - 42} y={height - 8} fontSize="11" fill="#334155">
              180 min
            </text>
          </svg>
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

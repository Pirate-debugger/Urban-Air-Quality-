import { CalendarClock, Info, ShieldAlert } from 'lucide-react';
import type { TailoredAdvisoryPlan } from '../../api/_shared/types.js';

interface RoutinePlannerTabProps {
  plan: TailoredAdvisoryPlan;
}

export function RoutinePlannerTab({ plan }: RoutinePlannerTabProps) {
  return (
    <div>
      <div className="why-box">
        <p>
          <strong>Tailored Strategy Summary:</strong> {plan.executiveSummary}
        </p>
        <p>
          <strong>Why Winter Smog Spikes Here:</strong> {plan.inversionScienceExplainer}
        </p>
      </div>

      <h3 className="section-heading">
        <ShieldAlert size={18} aria-hidden="true" />
        Priority Family Protection Alerts
      </h3>
      <ul className="alert-list">
        {plan.familyProtectionAlerts.map((alertText) => (
          <li key={alertText} className="alert-item">
            {alertText}
          </li>
        ))}
      </ul>

      <h3 className="section-heading">
        <CalendarClock size={18} aria-hidden="true" />
        Low-Emission 24-Hour Daily Routine
      </h3>
      <div className="card-grid">
        {plan.routineBlocks.map((block) => (
          <article key={block.id} className="item-card">
            <div className="header-inner">
              <span className="badge-tag">{block.timeWindow}</span>
              <span
                className={`badge-tag ${block.priority === 'critical' ? 'badge-tag--critical' : 'badge-tag--safe'}`}
              >
                {block.priority.toUpperCase()}
              </span>
            </div>

            <h4 className="subsection-heading">{block.activity}</h4>
            <p>{block.lowEmissionAction}</p>

            <div>
              <label htmlFor={`meter-${block.id}`} className="field-hint">
                Estimated Exposure Reduction: <strong>{block.exposureReductionPct}%</strong>
              </label>
              <progress
                id={`meter-${block.id}`}
                className="meter-bar"
                value={block.exposureReductionPct}
                max={100}
              >
                {block.exposureReductionPct}%
              </progress>
            </div>

            <div className="why-box">
              <Info size={14} aria-hidden="true" /> <strong>Direct Impact:</strong> {block.whyItWorks}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

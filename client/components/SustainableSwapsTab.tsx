import { Leaf, TrendingDown, Wallet } from 'lucide-react';
import type { ImpactLedger, SustainableSwap } from '../../api/_shared/types.js';

interface SustainableSwapsTabProps {
  swaps: readonly SustainableSwap[];
  selectedSwapIds: readonly string[];
  impactLedger: ImpactLedger;
  onToggleSwap: (swapId: string) => void;
}

export function SustainableSwapsTab({
  swaps,
  selectedSwapIds,
  impactLedger,
  onToggleSwap,
}: SustainableSwapsTabProps) {
  const selectedSet = new Set(selectedSwapIds);

  return (
    <div>
      <section aria-labelledby="impact-ledger-heading">
        <h3 id="impact-ledger-heading" className="section-heading">
          <TrendingDown size={18} aria-hidden="true" />
          Direct Impact of Your Active Choices
        </h3>

        <div className="metric-grid" aria-live="polite">
          <div className="metric-card">
            <p className="metric-label">Daily Inhaled PM2.5 Dose</p>
            <p className="metric-value">
              {impactLedger.optimizedDailyInhaledUg} µg/day (-{impactLedger.inhaledReductionPct}%)
            </p>
            <p className="metric-detail">
              Down from {impactLedger.baselineDailyInhaledUg} µg/day baseline
            </p>
          </div>

          <div className="metric-card">
            <p className="metric-label">Health Risk Equivalence Avoided</p>
            <p className="metric-value">{impactLedger.cigaretteEquivAvoided} cig/day</p>
            <p className="metric-detail">
              Drops {impactLedger.cigaretteEquivBefore} &rarr; {impactLedger.cigaretteEquivAfter}{' '}
              cig-equiv/day
            </p>
          </div>

          <div className="metric-card">
            <p className="metric-label">Daily Urban Emissions Prevented</p>
            <p className="metric-value">
              {impactLedger.dailyPm25EmissionsAvoidedG}g PM2.5 &middot;{' '}
              {impactLedger.dailyNoxEmissionsAvoidedG}g NOx
            </p>
            <p className="metric-detail">
              {impactLedger.dailyCo2eAvoidedKg} kg CO₂e/day ({impactLedger.winterSeasonCo2eAvoidedKg}{' '}
              kg/winter)
            </p>
          </div>

          <div className="metric-card">
            <p className="metric-label">
              <Wallet size={14} aria-hidden="true" /> Monthly Budget Impact
            </p>
            <p className="metric-value">
              {impactLedger.monthlyNetSavingsUsd >= 0
                ? `+$${impactLedger.monthlyNetSavingsUsd}/mo saved`
                : `-$${Math.abs(impactLedger.monthlyNetSavingsUsd)}/mo net cost`}
            </p>
            <p className="metric-detail">Accounts for fuel, heating &amp; filter electricity</p>
          </div>
        </div>
      </section>

      <h3 className="section-heading">
        <Leaf size={18} aria-hidden="true" />
        Interactive Sustainable Alternatives (Toggle to Simulate Impact)
      </h3>

      <div className="form-stack">
        {swaps.map((swap) => {
          const isChecked = selectedSet.has(swap.id);
          const inputId = `checkbox-${swap.id}`;
          return (
            <div
              key={swap.id}
              className={`swap-row ${isChecked ? 'swap-row--active' : ''}`}
            >
              <input
                id={inputId}
                type="checkbox"
                className="swap-checkbox"
                checked={isChecked}
                onChange={() => {
                  onToggleSwap(swap.id);
                }}
              />
              <div>
                <div className="header-badges">
                  <span className="badge-tag">{swap.domain.replace('_', ' ').toUpperCase()}</span>
                  <span className="badge-tag badge-tag--safe">
                    -{swap.dailyInhaledPm25SavedUg} µg/day inhaled
                  </span>
                  <span className="badge-tag">
                    -{swap.dailyPm25AvoidedGrams}g PM2.5 / -{swap.dailyNoxAvoidedGrams}g NOx
                  </span>
                </div>
                <p>
                  <label htmlFor={inputId} className="field-label">
                    {swap.alternative}
                  </label>
                </p>
                <p className="field-hint">
                  <strong>Replaces:</strong> {swap.currentPractice}
                </p>
                <div className="why-box">
                  <strong>Why It Works:</strong> {swap.directImpactExplanation}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

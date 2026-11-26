import { Printer, ShieldCheck, Sparkles, Wind } from 'lucide-react';
import type { AdvisoryEngineKind, AirQualitySnapshot } from '../../api/_shared/types.js';

interface HeaderBarProps {
  engine: AdvisoryEngineKind;
  snapshot: AirQualitySnapshot | null;
  cacheHit: boolean;
}

export function HeaderBar({ engine, snapshot, cacheHit }: HeaderBarProps) {
  const isLiveGenAi = engine !== 'physics_fallback';

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Wind size={24} />
          </div>
          <div>
            <h1 className="brand-title">AeroShield — Urban Air Quality Assistant</h1>
            <p className="brand-subtitle">
              Winter smog defense, low-emission daily routines, indoor air hacks &amp; direct choice
              impact
            </p>
          </div>
        </div>

        <div className="header-badges">
          <span
            className={`status-pill ${isLiveGenAi ? 'status-pill--live' : ''}`}
            aria-label={`Advisory engine mode: ${isLiveGenAi ? engine : 'Physics-Informed Offline Engine'}`}
          >
            <Sparkles size={15} aria-hidden="true" />
            {isLiveGenAi ? `GenAI Live (${engine})` : 'Physics-Informed Engine'}
          </span>

          {snapshot && (
            <span className="status-pill">
              <ShieldCheck size={15} aria-hidden="true" />
              {snapshot.source === 'open_meteo_live' ? 'Live Open-Meteo AQ' : 'Winter Smog Profile'}
              {cacheHit ? ' (Cached)' : ''}
            </span>
          )}

          <button
            type="button"
            className="btn btn--secondary no-print"
            onClick={() => {
              window.print();
            }}
          >
            <Printer size={16} aria-hidden="true" />
            Print Brief
          </button>
        </div>
      </div>
    </header>
  );
}

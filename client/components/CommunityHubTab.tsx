import { useEffect, useState } from 'react';
import { Building2, School, Users2 } from 'lucide-react';
import { fetchCommunityEstimate } from '../api/client.js';
import type { CommunityEstimate, CommunityEstimateInput } from '../../api/_shared/types.js';

interface CommunityHubTabProps {
  cityId: string;
  cityName: string;
}

export function CommunityHubTab({ cityId, cityName }: CommunityHubTabProps) {
  const [input, setInput] = useState<CommunityEstimateInput>(() => ({
    cityId,
    participatingHouseholds: 250,
    adoptionRatePct: 60,
    avgCommuteKmShifted: 8,
    woodHeatingHoursAvoidedPerDay: 2,
    sharedCleanAirRooms: 6,
  }));
  const [estimate, setEstimate] = useState<CommunityEstimate | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchCommunityEstimate(input, controller.signal)
      .then((res) => {
        setEstimate(res.estimate);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg('Unable to update neighborhood projection right now.');
      });
    return () => {
      controller.abort();
    };
  }, [input]);

  return (
    <div>
      <div className="card">
        <h3 className="section-heading">
          <Users2 size={18} aria-hidden="true" />
          Neighborhood &amp; School Collective Action Simulator ({cityName})
        </h3>
        <p className="field-hint">
          Model how coordinated neighborhood shifts reduce street-level winter smog and create shared
          clean-air refuges for vulnerable residents.
        </p>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="comm-households" className="field-label">
              Neighborhood Households: <strong>{input.participatingHouseholds}</strong>
            </label>
            <input
              id="comm-households"
              type="range"
              min={20}
              max={2000}
              step={20}
              value={input.participatingHouseholds}
              onChange={(e) => {
                setInput({ ...input, participatingHouseholds: Number(e.target.value) });
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="comm-adoption" className="field-label">
              Participation Rate: <strong>{input.adoptionRatePct}%</strong>
            </label>
            <input
              id="comm-adoption"
              type="range"
              min={10}
              max={100}
              step={5}
              value={input.adoptionRatePct}
              onChange={(e) => {
                setInput({ ...input, adoptionRatePct: Number(e.target.value) });
              }}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="comm-km" className="field-label">
              Car/Two-Wheeler km Shifted to Transit/Carpool:{' '}
              <strong>{input.avgCommuteKmShifted} km/day</strong>
            </label>
            <input
              id="comm-km"
              type="range"
              min={0}
              max={30}
              step={1}
              value={input.avgCommuteKmShifted}
              onChange={(e) => {
                setInput({ ...input, avgCommuteKmShifted: Number(e.target.value) });
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="comm-wood" className="field-label">
              Solid-Fuel / Wood-Fire Hours Avoided:{' '}
              <strong>{input.woodHeatingHoursAvoidedPerDay} hr/night</strong>
            </label>
            <input
              id="comm-wood"
              type="range"
              min={0}
              max={8}
              step={0.5}
              value={input.woodHeatingHoursAvoidedPerDay}
              onChange={(e) => {
                setInput({ ...input, woodHeatingHoursAvoidedPerDay: Number(e.target.value) });
              }}
            />
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="comm-rooms" className="field-label">
            Shared Clean-Air Community Refuge Rooms (Schools / Clinics / Centers):{' '}
            <strong>{input.sharedCleanAirRooms} rooms</strong>
          </label>
          <input
            id="comm-rooms"
            type="range"
            min={1}
            max={40}
            step={1}
            value={input.sharedCleanAirRooms}
            onChange={(e) => {
              setInput({ ...input, sharedCleanAirRooms: Number(e.target.value) });
            }}
          />
        </div>
      </div>

      {errorMsg && <p className="error-banner">{errorMsg}</p>}

      {estimate && (
        <>
          <div className="metric-grid" aria-live="polite">
            <div className="metric-card">
              <p className="metric-label">Active Households</p>
              <p className="metric-value">{estimate.effectiveHouseholds}</p>
              <p className="metric-detail">
                Out of {estimate.participatingHouseholds} neighborhood homes
              </p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Winter PM2.5 Avoided</p>
              <p className="metric-value">{estimate.winterSeasonPm25AvoidedKg} kg</p>
              <p className="metric-detail">
                {estimate.dailyNeighborhoodPm25AvoidedKg} kg/day PM2.5 &middot;{' '}
                {estimate.dailyNeighborhoodNoxAvoidedKg} kg/day NOx
              </p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Estimated Local Smog Drop</p>
              <p className="metric-value">-{estimate.estimatedAmbientPm25DropPct}%</p>
              <p className="metric-detail">
                {estimate.winterSeasonCo2eAvoidedTons} tons CO₂e/winter avoided
              </p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Clean-Air Refuge Capacity</p>
              <p className="metric-value">{estimate.cleanAirRefugeCapacityPeople} residents</p>
              <p className="metric-detail">Protected in filtered community halls/schools</p>
            </div>
          </div>

          <div className="why-box">
            <School size={16} aria-hidden="true" /> <strong>School &amp; Youth Advisory:</strong>{' '}
            {estimate.schoolRecessAdvisory}
          </div>

          <h4 className="section-heading">
            <Building2 size={18} aria-hidden="true" />
            Ready-to-Launch Community Actions
          </h4>
          <div className="card-grid">
            {estimate.communityActions.map((action) => (
              <article key={action.id} className="item-card">
                <span className="badge-tag">{action.organizerRole}</span>
                <h5 className="subsection-heading">{action.title}</h5>
                <div className="why-box">
                  <strong>Community Impact:</strong> {action.directCommunityImpact}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

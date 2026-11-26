import { useEffect, useState } from 'react';
import { Building2, School, Users2 } from 'lucide-react';
import { fetchCommunityEstimate } from '../api/client.js';
import type { CommunityEstimate, CommunityEstimateInput } from '../../api/_shared/types.js';

interface CommunityHubTabProps {
  cityId: string;
  cityName: string;
}

interface RangeSliderFieldProps {
  id: string;
  label: string;
  displayValue: string | number;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (nextValue: number) => void;
}

function RangeSliderField({
  id,
  label,
  displayValue,
  min,
  max,
  step,
  value,
  onChange,
}: RangeSliderFieldProps) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}: <strong>{displayValue}</strong>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
}

/**
 * Interactive community-scale winter smog mitigation and school clean-air refuge planner.
 */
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

  const updateField = <K extends keyof CommunityEstimateInput>(
    field: K,
    nextVal: CommunityEstimateInput[K],
  ) => {
    setInput((prev) => ({ ...prev, [field]: nextVal }));
  };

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
          <RangeSliderField
            id="comm-households"
            label="Neighborhood Households"
            displayValue={input.participatingHouseholds}
            min={20}
            max={2000}
            step={20}
            value={input.participatingHouseholds}
            onChange={(val) => {
              updateField('participatingHouseholds', val);
            }}
          />
          <RangeSliderField
            id="comm-adoption"
            label="Participation Rate"
            displayValue={`${input.adoptionRatePct}%`}
            min={10}
            max={100}
            step={5}
            value={input.adoptionRatePct}
            onChange={(val) => {
              updateField('adoptionRatePct', val);
            }}
          />
        </div>

        <div className="field-row">
          <RangeSliderField
            id="comm-km"
            label="Car/Two-Wheeler km Shifted to Transit/Carpool"
            displayValue={`${input.avgCommuteKmShifted} km/day`}
            min={0}
            max={30}
            step={1}
            value={input.avgCommuteKmShifted}
            onChange={(val) => {
              updateField('avgCommuteKmShifted', val);
            }}
          />
          <RangeSliderField
            id="comm-wood"
            label="Solid-Fuel / Wood-Fire Hours Avoided"
            displayValue={`${input.woodHeatingHoursAvoidedPerDay} hr/night`}
            min={0}
            max={8}
            step={0.5}
            value={input.woodHeatingHoursAvoidedPerDay}
            onChange={(val) => {
              updateField('woodHeatingHoursAvoidedPerDay', val);
            }}
          />
        </div>

        <RangeSliderField
          id="comm-rooms"
          label="Shared Clean-Air Community Refuge Rooms (Schools / Clinics / Centers)"
          displayValue={`${input.sharedCleanAirRooms} rooms`}
          min={1}
          max={40}
          step={1}
          value={input.sharedCleanAirRooms}
          onChange={(val) => {
            updateField('sharedCleanAirRooms', val);
          }}
        />
      </div>

      {errorMsg && (
        <p className="error-banner" role="alert">
          {errorMsg}
        </p>
      )}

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

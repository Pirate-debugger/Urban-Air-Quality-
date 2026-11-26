import { useId, useState, type SyntheticEvent } from 'react';
import { MapPin, RefreshCw, Users } from 'lucide-react';
import type {
  BudgetTier,
  CityPreset,
  CommuteMode,
  CookingFuel,
  HeatingSource,
  HouseholdProfile,
  HousingType,
  SensitivityGroup,
} from '../../api/_shared/types.js';

interface LocationProfilePanelProps {
  cities: readonly CityPreset[];
  profile: HouseholdProfile;
  onProfileChange: (next: HouseholdProfile) => void;
  onSubmitPlan: () => void;
  isGenerating: boolean;
}

const SENSITIVITY_OPTIONS: readonly { value: SensitivityGroup; label: string }[] = [
  { value: 'children', label: 'Children' },
  { value: 'asthma_copd', label: 'Asthma / COPD' },
  { value: 'elderly', label: 'Elderly Adults' },
  { value: 'pregnant', label: 'Pregnant' },
  { value: 'outdoor_worker', label: 'Outdoor Worker' },
  { value: 'general', label: 'General Adult' },
];

export function LocationProfilePanel({
  cities,
  profile,
  onProfileChange,
  onSubmitPlan,
  isGenerating,
}: LocationProfilePanelProps) {
  const [useCustomCoords, setUseCustomCoords] = useState(
    profile.customLat !== undefined && profile.customLon !== undefined,
  );
  const noteHintId = useId();

  const toggleSensitivity = (group: SensitivityGroup) => {
    const exists = profile.sensitivities.includes(group);
    const updated = exists
      ? profile.sensitivities.filter((s) => s !== group)
      : [...profile.sensitivities, group];
    onProfileChange({
      ...profile,
      sensitivities: updated.length > 0 ? updated : ['general'],
    });
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmitPlan();
  };

  const handleToggleCustomCoords = (enabled: boolean) => {
    setUseCustomCoords(enabled);
    if (!enabled) {
      const rest = { ...profile };
      delete rest.customLat;
      delete rest.customLon;
      delete rest.customLocationName;
      onProfileChange(rest);
    } else {
      const selectedCity = cities.find((c) => c.id === profile.cityId) ?? cities.at(0);
      onProfileChange({
        ...profile,
        customLat: selectedCity?.latitude ?? 28.6139,
        customLon: selectedCity?.longitude ?? 77.209,
        customLocationName: selectedCity?.name ?? 'Custom Neighborhood',
      });
    }
  };

  return (
    <aside className="card" aria-labelledby="profile-panel-heading">
      <h2 id="profile-panel-heading" className="section-heading">
        <MapPin size={20} aria-hidden="true" />
        Location &amp; Family Profile
      </h2>

      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field-group">
          <label htmlFor="city-select" className="field-label">
            Urban Smog Region / City
          </label>
          <select
            id="city-select"
            className="input-control"
            value={profile.cityId}
            onChange={(e) => {
              const cityId = e.target.value;
              const next: HouseholdProfile = { ...profile, cityId };
              if (!useCustomCoords) {
                delete next.customLat;
                delete next.customLon;
                delete next.customLocationName;
              }
              onProfileChange(next);
            }}
          >
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name} ({city.country})
              </option>
            ))}
          </select>
        </div>

        <label className="check-tile">
          <input
            type="checkbox"
            checked={useCustomCoords}
            onChange={(e) => {
              handleToggleCustomCoords(e.target.checked);
            }}
          />
          Use custom GPS coordinates
        </label>

        {useCustomCoords && (
          <div className="form-stack">
            <div className="field-group">
              <label htmlFor="custom-location-name" className="field-label">
                Neighborhood / Place Name
              </label>
              <input
                id="custom-location-name"
                type="text"
                maxLength={80}
                className="input-control"
                value={profile.customLocationName ?? ''}
                onChange={(e) => {
                  onProfileChange({ ...profile, customLocationName: e.target.value });
                }}
              />
            </div>
            <div className="field-row">
              <div className="field-group">
                <label htmlFor="custom-lat" className="field-label">
                  Latitude
                </label>
                <input
                  id="custom-lat"
                  type="number"
                  step="0.01"
                  min={-90}
                  max={90}
                  className="input-control"
                  value={profile.customLat ?? 0}
                  onChange={(e) => {
                    onProfileChange({ ...profile, customLat: Number(e.target.value) });
                  }}
                />
              </div>
              <div className="field-group">
                <label htmlFor="custom-lon" className="field-label">
                  Longitude
                </label>
                <input
                  id="custom-lon"
                  type="number"
                  step="0.01"
                  min={-180}
                  max={180}
                  className="input-control"
                  value={profile.customLon ?? 0}
                  onChange={(e) => {
                    onProfileChange({ ...profile, customLon: Number(e.target.value) });
                  }}
                />
              </div>
            </div>
          </div>
        )}

        <fieldset className="fieldset-clean">
          <legend className="fieldset-legend">
            <Users size={14} aria-hidden="true" /> Household Sensitivities
          </legend>
          <div className="chip-grid">
            {SENSITIVITY_OPTIONS.map((opt) => (
              <label key={opt.value} className="check-tile">
                <input
                  type="checkbox"
                  checked={profile.sensitivities.includes(opt.value)}
                  onChange={() => {
                    toggleSensitivity(opt.value);
                  }}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="household-size" className="field-label">
              People in Home
            </label>
            <input
              id="household-size"
              type="number"
              min={1}
              max={12}
              className="input-control"
              value={profile.householdSize}
              onChange={(e) => {
                onProfileChange({
                  ...profile,
                  householdSize: Math.min(12, Math.max(1, Number(e.target.value) || 1)),
                });
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="housing-type" className="field-label">
              Home Type
            </label>
            <select
              id="housing-type"
              className="input-control"
              value={profile.housingType}
              onChange={(e) => {
                onProfileChange({ ...profile, housingType: e.target.value as HousingType });
              }}
            >
              <option value="apartment">Apartment</option>
              <option value="townhouse">Townhouse</option>
              <option value="detached_house">Detached House</option>
              <option value="shared_building">Shared Building</option>
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="room-area" className="field-label">
              Primary Room (m²)
            </label>
            <input
              id="room-area"
              type="number"
              min={8}
              max={300}
              className="input-control"
              value={profile.roomAreaM2}
              onChange={(e) => {
                onProfileChange({
                  ...profile,
                  roomAreaM2: Math.min(300, Math.max(8, Number(e.target.value) || 20)),
                });
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="ceiling-height" className="field-label">
              Ceiling (m)
            </label>
            <input
              id="ceiling-height"
              type="number"
              step="0.1"
              min={2.0}
              max={5.0}
              className="input-control"
              value={profile.ceilingHeightM}
              onChange={(e) => {
                onProfileChange({
                  ...profile,
                  ceilingHeightM: Math.min(5, Math.max(2, Number(e.target.value) || 2.8)),
                });
              }}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="commute-mode" className="field-label">
              Primary Commute
            </label>
            <select
              id="commute-mode"
              className="input-control"
              value={profile.commuteMode}
              onChange={(e) => {
                onProfileChange({ ...profile, commuteMode: e.target.value as CommuteMode });
              }}
            >
              <option value="petrol_car">Petrol Car</option>
              <option value="diesel_car">Diesel Car</option>
              <option value="two_wheeler">Two-Wheeler</option>
              <option value="public_transit">Public Transit</option>
              <option value="bicycle_walk">Walk / Cycle</option>
              <option value="remote_wfh">Remote / WFH</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="commute-km" className="field-label">
              Daily Distance (km)
            </label>
            <input
              id="commute-km"
              type="number"
              min={0}
              max={150}
              className="input-control"
              value={profile.dailyCommuteKm}
              onChange={(e) => {
                onProfileChange({
                  ...profile,
                  dailyCommuteKm: Math.min(150, Math.max(0, Number(e.target.value) || 0)),
                });
              }}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field-group">
            <label htmlFor="cooking-fuel" className="field-label">
              Cooking Fuel
            </label>
            <select
              id="cooking-fuel"
              className="input-control"
              value={profile.cookingFuel}
              onChange={(e) => {
                onProfileChange({ ...profile, cookingFuel: e.target.value as CookingFuel });
              }}
            >
              <option value="gas_lpg">LPG Cylinder Gas</option>
              <option value="piped_gas">Piped Natural Gas</option>
              <option value="induction_electric">Electric / Induction</option>
              <option value="biomass_wood">Biomass / Wood</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="heating-source" className="field-label">
              Winter Heating
            </label>
            <select
              id="heating-source"
              className="input-control"
              value={profile.heatingSource}
              onChange={(e) => {
                onProfileChange({ ...profile, heatingSource: e.target.value as HeatingSource });
              }}
            >
              <option value="gas_furnace">Gas Furnace</option>
              <option value="electric_heat_pump">Electric Heat Pump</option>
              <option value="wood_fireplace">Wood Fireplace / Stove</option>
              <option value="coal_stove">Coal Stove</option>
              <option value="district_heating">District Heating</option>
            </select>
          </div>
        </div>

        <div className="field-group">
          <label htmlFor="budget-tier" className="field-label">
            Solution Budget Preference
          </label>
          <select
            id="budget-tier"
            className="input-control"
            value={profile.budgetTier}
            onChange={(e) => {
              onProfileChange({ ...profile, budgetTier: e.target.value as BudgetTier });
            }}
          >
            <option value="zero_cost">Zero-Cost Behavioral &amp; Sealing First</option>
            <option value="low_cost">Low-Cost DIY ($10–$80 Filters/Swaps)</option>
            <option value="moderate">Moderate Clean-Tech Upgrades</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="lifestyle-note" className="field-label">
            Family Routine Notes (Optional)
          </label>
          <textarea
            id="lifestyle-note"
            rows={2}
            maxLength={240}
            aria-describedby={noteHintId}
            className="input-control"
            placeholder="e.g., 7 AM school bus walk, newborn naps in bedroom"
            value={profile.lifestyleNote ?? ''}
            onChange={(e) => {
              onProfileChange({ ...profile, lifestyleNote: e.target.value });
            }}
          />
          <span id={noteHintId} className="field-hint">
            Tailors routine timing ({(profile.lifestyleNote ?? '').length}/240 chars).
          </span>
        </div>

        <button
          type="submit"
          className="btn btn--primary"
          disabled={isGenerating}
          aria-busy={isGenerating}
        >
          <RefreshCw size={17} aria-hidden="true" />
          {isGenerating ? 'Generating Tailored Plan...' : 'Update Tailored Action Plan'}
        </button>
      </form>
    </aside>
  );
}

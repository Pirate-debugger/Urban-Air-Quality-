import { useId, useState, type SyntheticEvent } from 'react';
import { MapPin, RefreshCw, Users } from 'lucide-react';
import type { CityPreset, HouseholdProfile, SensitivityGroup } from '../../api/_shared/types.js';
import {
  BUDGET_OPTIONS,
  COMMUTE_OPTIONS,
  COOKING_OPTIONS,
  HEATING_OPTIONS,
  HOUSING_OPTIONS,
  SENSITIVITY_OPTIONS,
} from '../data/profileOptions.js';
import { NumberField, SelectField } from './FormFields.js';

interface LocationProfilePanelProps {
  cities: readonly CityPreset[];
  profile: HouseholdProfile;
  onProfileChange: (next: HouseholdProfile) => void;
  onSubmitPlan: () => void;
  isGenerating: boolean;
}

/**
 * Household location, building envelope, and lifestyle configuration form.
 */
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
      return;
    }

    const selectedCity = cities.find((c) => c.id === profile.cityId) ?? cities.at(0);
    onProfileChange({
      ...profile,
      customLat: selectedCity?.latitude ?? 28.6139,
      customLon: selectedCity?.longitude ?? 77.209,
      customLocationName: selectedCity?.name ?? 'Custom Neighborhood',
    });
  };

  return (
    <aside className="card" aria-labelledby="profile-panel-heading">
      <h2 id="profile-panel-heading" className="section-heading">
        <MapPin size={20} aria-hidden="true" />
        Location &amp; Family Profile
      </h2>

      <form className="form-stack" onSubmit={handleSubmit}>
        <SelectField
          id="city-select"
          label="Urban Smog Region / City"
          value={profile.cityId}
          options={cities.map((city) => ({
            value: city.id,
            label: `${city.name} (${city.country})`,
          }))}
          onChange={(cityId) => {
            const next: HouseholdProfile = { ...profile, cityId };
            if (!useCustomCoords) {
              delete next.customLat;
              delete next.customLon;
              delete next.customLocationName;
            }
            onProfileChange(next);
          }}
        />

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
              <NumberField
                id="custom-lat"
                label="Latitude"
                value={profile.customLat ?? 0}
                min={-90}
                max={90}
                step="0.01"
                onChange={(val) => {
                  onProfileChange({ ...profile, customLat: Math.min(90, Math.max(-90, val || 0)) });
                }}
              />
              <NumberField
                id="custom-lon"
                label="Longitude"
                value={profile.customLon ?? 0}
                min={-180}
                max={180}
                step="0.01"
                onChange={(val) => {
                  onProfileChange({ ...profile, customLon: Math.min(180, Math.max(-180, val || 0)) });
                }}
              />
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
          <NumberField
            id="household-size"
            label="People in Home"
            value={profile.householdSize}
            min={1}
            max={12}
            onChange={(val) => {
              onProfileChange({ ...profile, householdSize: Math.min(12, Math.max(1, val || 1)) });
            }}
          />
          <SelectField
            id="housing-type"
            label="Home Type"
            value={profile.housingType}
            options={HOUSING_OPTIONS}
            onChange={(val) => {
              onProfileChange({ ...profile, housingType: val });
            }}
          />
        </div>

        <div className="field-row">
          <NumberField
            id="room-area"
            label="Primary Room (m²)"
            value={profile.roomAreaM2}
            min={8}
            max={300}
            onChange={(val) => {
              onProfileChange({ ...profile, roomAreaM2: Math.min(300, Math.max(8, val || 20)) });
            }}
          />
          <NumberField
            id="ceiling-height"
            label="Ceiling (m)"
            value={profile.ceilingHeightM}
            min={2.0}
            max={5.0}
            step="0.1"
            onChange={(val) => {
              onProfileChange({ ...profile, ceilingHeightM: Math.min(5, Math.max(2, val || 2.8)) });
            }}
          />
        </div>

        <div className="field-row">
          <SelectField
            id="commute-mode"
            label="Primary Commute"
            value={profile.commuteMode}
            options={COMMUTE_OPTIONS}
            onChange={(val) => {
              onProfileChange({ ...profile, commuteMode: val });
            }}
          />
          <NumberField
            id="commute-km"
            label="Daily Distance (km)"
            value={profile.dailyCommuteKm}
            min={0}
            max={150}
            onChange={(val) => {
              onProfileChange({ ...profile, dailyCommuteKm: Math.min(150, Math.max(0, val || 0)) });
            }}
          />
        </div>

        <div className="field-row">
          <SelectField
            id="cooking-fuel"
            label="Cooking Fuel"
            value={profile.cookingFuel}
            options={COOKING_OPTIONS}
            onChange={(val) => {
              onProfileChange({ ...profile, cookingFuel: val });
            }}
          />
          <SelectField
            id="heating-source"
            label="Winter Heating"
            value={profile.heatingSource}
            options={HEATING_OPTIONS}
            onChange={(val) => {
              onProfileChange({ ...profile, heatingSource: val });
            }}
          />
        </div>

        <SelectField
          id="budget-tier"
          label="Solution Budget Preference"
          value={profile.budgetTier}
          options={BUDGET_OPTIONS}
          onChange={(val) => {
            onProfileChange({ ...profile, budgetTier: val });
          }}
        />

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

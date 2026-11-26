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

const HOUSING_OPTIONS: readonly { value: HousingType; label: string }[] = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'detached_house', label: 'Detached House' },
  { value: 'shared_building', label: 'Shared Building' },
];

const COMMUTE_OPTIONS: readonly { value: CommuteMode; label: string }[] = [
  { value: 'petrol_car', label: 'Petrol Car' },
  { value: 'diesel_car', label: 'Diesel Car' },
  { value: 'two_wheeler', label: 'Two-Wheeler' },
  { value: 'public_transit', label: 'Public Transit' },
  { value: 'bicycle_walk', label: 'Walk / Cycle' },
  { value: 'remote_wfh', label: 'Remote / WFH' },
];

const COOKING_OPTIONS: readonly { value: CookingFuel; label: string }[] = [
  { value: 'gas_lpg', label: 'LPG Cylinder Gas' },
  { value: 'piped_gas', label: 'Piped Natural Gas' },
  { value: 'induction_electric', label: 'Electric / Induction' },
  { value: 'biomass_wood', label: 'Biomass / Wood' },
];

const HEATING_OPTIONS: readonly { value: HeatingSource; label: string }[] = [
  { value: 'gas_furnace', label: 'Gas Furnace' },
  { value: 'electric_heat_pump', label: 'Electric Heat Pump' },
  { value: 'wood_fireplace', label: 'Wood Fireplace / Stove' },
  { value: 'coal_stove', label: 'Coal Stove' },
  { value: 'district_heating', label: 'District Heating' },
];

const BUDGET_OPTIONS: readonly { value: BudgetTier; label: string }[] = [
  { value: 'zero_cost', label: 'Zero-Cost Behavioral & Sealing First' },
  { value: 'low_cost', label: 'Low-Cost DIY ($10–$80 Filters/Swaps)' },
  { value: 'moderate', label: 'Moderate Clean-Tech Upgrades' },
];

interface SelectFieldProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (nextValue: T) => void;
}

function SelectField<T extends string>({ id, label, value, options, onChange }: SelectFieldProps<T>) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select
        id={id}
        className="input-control"
        value={value}
        onChange={(e) => {
          onChange(e.target.value as T);
        }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: string;
  onChange: (nextValue: number) => void;
}

function NumberField({ id, label, value, min, max, step, onChange }: NumberFieldProps) {
  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        step={step}
        className="input-control"
        value={value}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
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

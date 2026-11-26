import type {
  BudgetTier,
  CommuteMode,
  CookingFuel,
  HeatingSource,
  HousingType,
  SensitivityGroup,
} from '../../api/_shared/types.js';

/** Household vulnerability categories used to tailor respiratory advisories. */
export const SENSITIVITY_OPTIONS: readonly { value: SensitivityGroup; label: string }[] = [
  { value: 'children', label: 'Children' },
  { value: 'asthma_copd', label: 'Asthma / COPD' },
  { value: 'elderly', label: 'Elderly Adults' },
  { value: 'pregnant', label: 'Pregnant' },
  { value: 'outdoor_worker', label: 'Outdoor Worker' },
  { value: 'general', label: 'General Adult' },
];

export const HOUSING_OPTIONS: readonly { value: HousingType; label: string }[] = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'detached_house', label: 'Detached House' },
  { value: 'shared_building', label: 'Shared Building' },
];

export const COMMUTE_OPTIONS: readonly { value: CommuteMode; label: string }[] = [
  { value: 'petrol_car', label: 'Petrol Car' },
  { value: 'diesel_car', label: 'Diesel Car' },
  { value: 'two_wheeler', label: 'Two-Wheeler' },
  { value: 'public_transit', label: 'Public Transit' },
  { value: 'bicycle_walk', label: 'Walk / Cycle' },
  { value: 'remote_wfh', label: 'Remote / WFH' },
];

export const COOKING_OPTIONS: readonly { value: CookingFuel; label: string }[] = [
  { value: 'gas_lpg', label: 'LPG Cylinder Gas' },
  { value: 'piped_gas', label: 'Piped Natural Gas' },
  { value: 'induction_electric', label: 'Electric / Induction' },
  { value: 'biomass_wood', label: 'Biomass / Wood' },
];

export const HEATING_OPTIONS: readonly { value: HeatingSource; label: string }[] = [
  { value: 'gas_furnace', label: 'Gas Furnace' },
  { value: 'electric_heat_pump', label: 'Electric Heat Pump' },
  { value: 'wood_fireplace', label: 'Wood Fireplace / Stove' },
  { value: 'coal_stove', label: 'Coal Stove' },
  { value: 'district_heating', label: 'District Heating' },
];

export const BUDGET_OPTIONS: readonly { value: BudgetTier; label: string }[] = [
  { value: 'zero_cost', label: 'Zero-Cost Behavioral & Sealing First' },
  { value: 'low_cost', label: 'Low-Cost DIY ($10–$80 Filters/Swaps)' },
  { value: 'moderate', label: 'Moderate Clean-Tech Upgrades' },
];

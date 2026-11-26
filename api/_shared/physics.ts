/**
 * Barrel export for shared atmospheric AQI calculations, thermal inversion models,
 * indoor CADR box filtration physics, and sustainable household impact accounting.
 */
export {
  CIGARETTE_PM25_24H_EQUIV_UG_M3,
  WHO_PM25_24H_GUIDELINE_UG_M3,
  WINTER_SEASON_DAYS,
  assessInversionRisk,
  calculateCompositeUsAqi,
  calculatePm10Aqi,
  calculatePm25Aqi,
  classifyUsAqi,
  detectDominantPollutant,
  roundTo,
} from './aqi.js';
export { simulateIndoorDecay } from './indoorModel.js';
export {
  buildRegionalWinterSnapshot,
  findBestVentilationWindow,
  findPeakInversionWindow,
  formatHourRange,
} from './inversionModel.js';
export { calculateImpactLedger, generateSustainableSwaps } from './swapsLedger.js';

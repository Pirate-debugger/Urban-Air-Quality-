import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../api/_server/config.js';
import {
  buildFamilyProtectionAlerts,
  synthesizeAdvisoryFallback,
  synthesizeAssistantFallback,
} from '../../api/_server/services/advisoryEngine.js';
import { AirQualityService } from '../../api/_server/services/airQualityService.js';
import { estimateCommunityImpact } from '../../api/_server/services/communityService.js';
import { GeminiAdvisoryService } from '../../api/_server/services/geminiService.js';
import { getCityPresetById } from '../../api/_shared/cities.js';
import { buildRegionalWinterSnapshot } from '../../api/_shared/physics.js';
import type { HouseholdProfile } from '../../api/_shared/types.js';

const SAMPLE_PROFILE: HouseholdProfile = {
  cityId: 'salt_lake_city',
  householdSize: 3,
  sensitivities: ['elderly', 'pregnant', 'children', 'asthma_copd'],
  housingType: 'detached_house',
  roomAreaM2: 36,
  ceilingHeightM: 2.7,
  commuteMode: 'diesel_car',
  dailyCommuteKm: 24,
  cookingFuel: 'biomass_wood',
  heatingSource: 'wood_fireplace',
  budgetTier: 'moderate',
};

describe('Config, Advisory Engine & Community Tiers', () => {
  it('loads and validates environment configuration cleanly', () => {
    const cfg = loadConfig({
      PORT: '4050',
      HOST: '0.0.0.0',
      NODE_ENV: 'production',
      GEMINI_API_KEY: '   ',
      ENABLE_LIVE_AQI: 'false',
    });
    expect(cfg.port).toBe(4050);
    expect(cfg.geminiApiKey).toBeUndefined();
    expect(cfg.enableLiveAqi).toBe(false);

    const liveCfg = loadConfig({
      GEMINI_API_KEY: 'test-key-value',
    });
    expect(liveCfg.geminiApiKey).toBe('test-key-value');
    expect(liveCfg.enableLiveAqi).toBe(true);
  });

  it('builds tailored family alerts and fallback plans across severity tiers', () => {
    const moderateCity = buildRegionalWinterSnapshot(getCityPresetById('london'));
    const moderateAlerts = buildFamilyProtectionAlerts(SAMPLE_PROFILE, {
      ...moderateCity,
      current: { ...moderateCity.current, usAqi: 75 },
    });
    expect(moderateAlerts.some((a) => a.includes('Moderate Winter Baseline'))).toBe(true);

    const sensitiveAlerts = buildFamilyProtectionAlerts(SAMPLE_PROFILE, {
      ...moderateCity,
      current: { ...moderateCity.current, usAqi: 125 },
    });
    expect(sensitiveAlerts.some((a) => a.includes('Sensitive Group Warning'))).toBe(true);
    expect(sensitiveAlerts.some((a) => a.includes('Indoor Combustion Hazard'))).toBe(true);

    const inductionProfile: HouseholdProfile = {
      ...SAMPLE_PROFILE,
      cookingFuel: 'induction_electric',
      heatingSource: 'electric_heat_pump',
      lifestyleNote: 'Elderly grandparent exercises at noon',
    };
    const plan = synthesizeAdvisoryFallback(inductionProfile, moderateCity);
    expect(plan.routineBlocks).toHaveLength(4);
    expect(plan.routineBlocks[0]!.lowEmissionAction).toContain('Elderly grandparent');
  });

  it('synthesizes topic-specific assistant fallback guidance', () => {
    const snapshot = buildRegionalWinterSnapshot(getCityPresetById('delhi_ncr'));

    const maskReply = synthesizeAssistantFallback(
      'What mask helps children walking to school?',
      SAMPLE_PROFILE,
      snapshot,
    );
    expect(maskReply.answer).toContain('N95');

    const cookReply = synthesizeAssistantFallback(
      'How does stove cooking or wood heating affect indoor air?',
      SAMPLE_PROFILE,
      snapshot,
    );
    expect(cookReply.answer).toContain('induction');

    const generalReply = synthesizeAssistantFallback(
      'Summarize our top priority today',
      SAMPLE_PROFILE,
      snapshot,
    );
    expect(generalReply.keyTakeaways.length).toBeGreaterThanOrEqual(3);
  });

  it('computes community school advisories across all AQI thresholds', () => {
    const baseSnapshot = buildRegionalWinterSnapshot(getCityPresetById('milan'));
    const baseInput = {
      cityId: 'milan',
      participatingHouseholds: 100,
      adoptionRatePct: 80,
      avgCommuteKmShifted: 6,
      woodHeatingHoursAvoidedPerDay: 2,
      sharedCleanAirRooms: 4,
    };

    const severe = estimateCommunityImpact(baseInput, {
      ...baseSnapshot,
      current: { ...baseSnapshot.current, usAqi: 240 },
    });
    expect(severe.schoolRecessAdvisory).toContain('Severe Smog Protocol');

    const unhealthy = estimateCommunityImpact(baseInput, {
      ...baseSnapshot,
      current: { ...baseSnapshot.current, usAqi: 175 },
    });
    expect(unhealthy.schoolRecessAdvisory).toContain('Unhealthy Smog Protocol');

    const sensitive = estimateCommunityImpact(baseInput, {
      ...baseSnapshot,
      current: { ...baseSnapshot.current, usAqi: 120 },
    });
    expect(sensitive.schoolRecessAdvisory).toContain('Sensitive Group Advisory');

    const good = estimateCommunityImpact(baseInput, {
      ...baseSnapshot,
      current: { ...baseSnapshot.current, usAqi: 65 },
    });
    expect(good.schoolRecessAdvisory).toContain('Standard Precautionary Mode');
  });

  it('handles AirQualityService & GeminiAdvisoryService cache clearing and error recovery', async () => {
    const cfg = loadConfig({ ENABLE_LIVE_AQI: 'false', NODE_ENV: 'test' });
    const aqSvc = new AirQualityService(cfg);
    const s1 = await aqSvc.getSnapshot({ cityId: 'london' });
    const s2 = await aqSvc.getSnapshot({ cityId: 'london' });
    expect(s1.cacheHit).toBe(false);
    expect(s2.cacheHit).toBe(true);
    aqSvc.clearCache();
    const s3 = await aqSvc.getSnapshot({ cityId: 'london' });
    expect(s3.cacheHit).toBe(false);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const throwingGemini = new GeminiAdvisoryService(cfg, {
      generateContent: async () => {
        throw new Error('Upstream AIzaSyAbcdefghijklmnopqrstuvwxyz123 timeout');
      },
    });
    const reply = await throwingGemini.askAssistant(
      'How fast does filtration help?',
      SAMPLE_PROFILE,
      s3.snapshot,
      [],
      'detailed',
    );
    expect(reply.engine).toBe('physics_fallback');
    expect(warnSpy).toHaveBeenCalled();
    throwingGemini.clearCache();
    warnSpy.mockRestore();
  });
});

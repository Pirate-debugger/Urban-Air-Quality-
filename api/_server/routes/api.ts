import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { CITY_PRESETS } from '../../_shared/cities.js';
import { calculateImpactLedger, generateSustainableSwaps } from '../../_shared/physics.js';
import {
  AirQualityQuerySchema,
  AssistantAskRequestSchema,
  CommunityEstimateRequestSchema,
  GeneratePlanRequestSchema,
  ImpactSimulateRequestSchema,
} from '../../_shared/schemas.js';
import type { HouseholdProfile } from '../../_shared/types.js';
import type { AirQualityService } from '../services/airQualityService.js';
import { estimateCommunityImpact } from '../services/communityService.js';
import type { GeminiAdvisoryService } from '../services/geminiService.js';

/** Service dependencies injected into AeroShield REST route handlers. */
export interface ApiRouteDeps {
  airQualityService: AirQualityService;
  geminiService: GeminiAdvisoryService;
}

const AI_ROUTE_RATE_LIMIT = {
  rateLimit: {
    max: 25,
    timeWindow: '1 minute',
  },
} as const;

function queryFromProfile(profile: HouseholdProfile) {
  return {
    cityId: profile.cityId,
    lat: profile.customLat,
    lon: profile.customLon,
    name: profile.customLocationName,
  };
}

function parseOrReply400<T>(
  schema: z.ZodType<T>,
  raw: unknown,
  reply: FastifyReply,
  requestId: string,
): T | undefined {
  const result = schema.safeParse(raw);
  if (result.success) {
    return result.data;
  }

  void reply.code(400).send({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Request payload failed validation.',
      requestId,
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'root',
        message: issue.message,
      })),
    },
  });
  return undefined;
}

function registerCoreRoutes(app: FastifyInstance, deps: ApiRouteDeps): void {
  app.get('/api/v1/health', async (_request, reply) => {
    void reply.header('Cache-Control', 'no-store');
    return {
      status: 'ok',
      service: 'aeroshield-urban-air-quality-assistant',
      geminiLiveEnabled: deps.geminiService.isLiveConfigured,
      timestampIso: new Date().toISOString(),
    };
  });

  app.get('/api/v1/cities', async (_request, reply) => {
    void reply.header('Cache-Control', 'public, max-age=300');
    return {
      cities: CITY_PRESETS,
    };
  });

  app.get('/api/v1/air-quality', async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrReply400(AirQualityQuerySchema, request.query, reply, request.id);
    if (!query) return;

    const { snapshot, cacheHit } = await deps.airQualityService.getSnapshot({
      cityId: query.cityId,
      lat: query.lat,
      lon: query.lon,
      name: query.name,
    });

    void reply.header('Cache-Control', 'private, max-age=120');
    return {
      snapshot,
      cacheHit,
    };
  });
}

function registerAdvisoryRoutes(app: FastifyInstance, deps: ApiRouteDeps): void {
  app.post(
    '/api/v1/plan/generate',
    { config: AI_ROUTE_RATE_LIMIT },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = parseOrReply400(GeneratePlanRequestSchema, request.body, reply, request.id);
      if (!body) return;

      const { snapshot } = await deps.airQualityService.getSnapshot(queryFromProfile(body.profile));
      const plan = await deps.geminiService.generatePlan(body.profile, snapshot);
      void reply.header('Cache-Control', 'no-store');
      return {
        snapshot,
        plan,
      };
    },
  );

  app.post(
    '/api/v1/assistant/ask',
    { config: AI_ROUTE_RATE_LIMIT },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = parseOrReply400(AssistantAskRequestSchema, request.body, reply, request.id);
      if (!body) return;

      const { snapshot } = await deps.airQualityService.getSnapshot(queryFromProfile(body.profile));
      const assistantReply = await deps.geminiService.askAssistant(
        body.question,
        body.profile,
        snapshot,
        body.history,
        body.mode,
      );

      void reply.header('Cache-Control', 'no-store');
      return {
        reply: assistantReply,
      };
    },
  );
}

function registerSimulationRoutes(app: FastifyInstance, deps: ApiRouteDeps): void {
  app.post('/api/v1/impact/simulate', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrReply400(ImpactSimulateRequestSchema, request.body, reply, request.id);
    if (!body) return;

    const { snapshot } = await deps.airQualityService.getSnapshot(queryFromProfile(body.profile));
    const swaps = generateSustainableSwaps(body.profile, snapshot);
    const impactLedger = calculateImpactLedger(
      body.profile,
      snapshot,
      swaps,
      body.selectedSwapIds,
      {
        filterCadrCfm: body.filterCadrCfm,
        weatherSealed: body.weatherSealed,
        indoorSourceActive: body.indoorSourceActive,
      },
    );

    void reply.header('Cache-Control', 'no-store');
    return {
      swaps,
      impactLedger,
    };
  });

  app.post('/api/v1/community/estimate', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrReply400(CommunityEstimateRequestSchema, request.body, reply, request.id);
    if (!body) return;

    const { snapshot } = await deps.airQualityService.getSnapshot({ cityId: body.cityId });
    const estimate = estimateCommunityImpact(body, snapshot);

    void reply.header('Cache-Control', 'no-store');
    return {
      estimate,
    };
  });
}

/**
 * Registers all versioned AeroShield REST endpoints on the Fastify application.
 */
export function registerApiRoutes(app: FastifyInstance, deps: ApiRouteDeps): void {
  registerCoreRoutes(app, deps);
  registerAdvisoryRoutes(app, deps);
  registerSimulationRoutes(app, deps);
}

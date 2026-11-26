import fsPromises from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadConfig, type AppConfig } from './config.js';
import { registerApiRoutes } from './routes/api.js';
import { AirQualityService } from './services/airQualityService.js';
import { GeminiAdvisoryService, type GenAiClientAdapter } from './services/geminiService.js';

/** Construction options allowing dependency injection for tests and serverless runtimes. */
export interface BuildAppOptions {
  config?: AppConfig;
  fetchFn?: typeof fetch;
  genAiClient?: GenAiClientAdapter;
  staticDir?: string;
  serveStatic?: boolean;
  rateLimitMax?: number;
}

async function directoryHasIndex(dirPath: string): Promise<boolean> {
  try {
    await fsPromises.access(path.join(dirPath, 'index.html'));
    return true;
  } catch {
    return false;
  }
}

function configureErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err, request, reply) => {
    const fastifyErr = err as { statusCode?: number; code?: string };
    const statusCode = fastifyErr.statusCode ?? 500;

    if (statusCode === 413) {
      return reply.code(413).send({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds 32 KB limit.',
          requestId: request.id,
        },
      });
    }

    if (statusCode === 429) {
      return reply.code(429).send({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Rate limit exceeded. Please wait briefly before retrying.',
          requestId: request.id,
        },
      });
    }

    if (statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: {
          code: fastifyErr.code ?? 'BAD_REQUEST',
          message: 'Invalid request.',
          requestId: request.id,
        },
      });
    }

    request.log.error({ err }, 'Unhandled server error');
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected internal error occurred.',
        requestId: request.id,
      },
    });
  });
}

async function configureSecurityAndLimits(
  app: FastifyInstance,
  config: AppConfig,
  rateLimitMax?: number,
): Promise<void> {
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    dnsPrefetchControl: { allow: false },
    frameguard: { action: 'deny' },
    hsts:
      config.nodeEnv === 'production'
        ? { maxAge: 63_072_000, includeSubDomains: true, preload: true }
        : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return payload;
  });

  await app.register(rateLimit, {
    global: true,
    max: rateLimitMax ?? 120,
    timeWindow: '1 minute',
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Please retry in ${Math.ceil(context.ttl / 1000)} seconds.`,
      },
    }),
  });

  // Restore pre-parsed request streams when mounted inside Vercel Serverless Functions
  app.addHook('preParsing', (request, _reply, payload, done) => {
    const rawReq = request.raw as IncomingMessage & { body?: unknown };
    if (rawReq.readableEnded && rawReq.body !== undefined) {
      const serialized =
        typeof rawReq.body === 'string' ? rawReq.body : JSON.stringify(rawReq.body);
      request.headers['content-length'] = String(Buffer.byteLength(serialized));
      done(null, Readable.from([serialized]));
      return;
    }
    done(null, payload);
  });
}

async function configureStaticAssets(
  app: FastifyInstance,
  shouldServeStatic: boolean,
  customStaticDir?: string,
): Promise<void> {
  const resolvedStaticDir = customStaticDir
    ? path.resolve(customStaticDir)
    : path.resolve(process.cwd(), 'dist', 'client');
  const hasBuiltClient = shouldServeStatic ? await directoryHasIndex(resolvedStaticDir) : false;

  if (hasBuiltClient) {
    const { default: fastifyStatic } = await import('@fastify/static');
    await app.register(fastifyStatic, {
      root: resolvedStaticDir,
      prefix: '/',
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          void res.header('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          void res.header('Cache-Control', 'no-cache');
        }
      },
    });
  }

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/')) {
      return reply.code(404).send({
        error: {
          code: 'NOT_FOUND',
          message: 'API endpoint not found.',
          requestId: request.id,
        },
      });
    }

    if (hasBuiltClient) {
      return reply.type('text/html').sendFile('index.html');
    }

    return reply.code(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found.',
      },
    });
  });
}

/**
 * Creates and configures the AeroShield Fastify application with strict security headers,
 * rate limiting, REST routes, and optional static SPA hosting.
 */
export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();

  const app = Fastify({
    bodyLimit: 32 * 1024,
    logger:
      config.nodeEnv === 'test'
        ? false
        : {
            level: config.nodeEnv === 'production' ? 'info' : 'warn',
            redact: ['req.headers.authorization', 'req.headers.cookie'],
          },
  });

  configureErrorHandler(app);
  await configureSecurityAndLimits(app, config, options.rateLimitMax);

  const shouldServeStatic = options.serveStatic ?? true;
  if (shouldServeStatic) {
    const { default: compress } = await import('@fastify/compress');
    await app.register(compress, { global: true, threshold: 1024 });
  }

  const airQualityService = new AirQualityService(config, options.fetchFn);
  const geminiService = new GeminiAdvisoryService(config, options.genAiClient);
  registerApiRoutes(app, { airQualityService, geminiService });

  await configureStaticAssets(app, shouldServeStatic, options.staticDir);
  return app;
}

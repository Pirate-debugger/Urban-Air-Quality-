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
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  const shouldServeStatic = options.serveStatic ?? true;
  if (shouldServeStatic) {
    const { default: compress } = await import('@fastify/compress');
    await app.register(compress, { global: true, threshold: 1024 });
  }

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    reply.header('X-DNS-Prefetch-Control', 'off');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    return payload;
  });

  await app.register(rateLimit, {
    global: true,
    max: options.rateLimitMax ?? 120,
    timeWindow: '1 minute',
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Please retry in ${Math.ceil(context.ttl / 1000)} seconds.`,
      },
    }),
  });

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

  const airQualityService = new AirQualityService(config, options.fetchFn);
  const geminiService = new GeminiAdvisoryService(config, options.genAiClient);

  registerApiRoutes(app, { airQualityService, geminiService });

  const resolvedStaticDir = options.staticDir
    ? path.resolve(options.staticDir)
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

  return app;
}

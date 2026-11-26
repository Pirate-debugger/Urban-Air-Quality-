import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './_server/app.js';

let appPromise: Promise<FastifyInstance> | undefined;

async function getReadyApp(): Promise<FastifyInstance> {
  appPromise ??= buildApp({ serveStatic: false }).then(async (app) => {
    await app.ready();
    return app;
  });
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const app = await getReadyApp();
    await new Promise<void>((resolve, reject) => {
      res.once('finish', () => {
        resolve();
      });
      res.once('close', () => {
        resolve();
      });
      res.once('error', (err: Error) => {
        reject(err);
      });
      app.server.emit('request', req, res);
    });
  } catch (err) {
    appPromise = undefined;
    console.error('[AeroShield] Serverless handler failure:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Service temporarily unavailable.',
          },
        }),
      );
    }
  }
}

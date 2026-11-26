import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/app.js';

let appPromise: Promise<FastifyInstance> | undefined;

async function getReadyApp(): Promise<FastifyInstance> {
  appPromise ??= buildApp({ serveStatic: false }).then(async (app) => {
    await app.ready();
    return app;
  });
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getReadyApp();
  app.server.emit('request', req, res);
}

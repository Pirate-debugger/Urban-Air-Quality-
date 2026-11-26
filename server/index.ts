import { buildApp } from './app.js';
import { loadConfig } from './config.js';

async function start(): Promise<void> {
  const config = loadConfig();
  const app = await buildApp({ config });

  const shutdown = async (signal: string) => {
    console.info(`[AeroShield] Received ${signal}, closing server gracefully...`);
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({
    port: config.port,
    host: config.host,
  });
  console.info(`[AeroShield] Server listening on http://${config.host}:${config.port}`);
}

start().catch((error: unknown) => {
  console.error('[AeroShield] Failed to start server:', error);
  process.exit(1);
});

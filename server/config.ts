import { z } from 'zod';

const emptyToUndefined = (val: unknown): unknown => (val === '' ? undefined : val);

const EnvSchema = z.object({
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(65535).default(3001)),
  HOST: z.preprocess(emptyToUndefined, z.string().trim().min(1).default('127.0.0.1')),
  NODE_ENV: z.enum(['development', 'production', 'test']).catch('development'),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.preprocess(emptyToUndefined, z.string().trim().min(1).default('gemini-3.8-flash')),
  GEMINI_FAST_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  ),
  ENABLE_LIVE_AQI: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  UPSTREAM_TIMEOUT_MS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(500).max(15000).default(5000),
  ),
});

export interface AppConfig {
  readonly port: number;
  readonly host: string;
  readonly nodeEnv: 'development' | 'production' | 'test';
  readonly geminiApiKey: string | undefined;
  readonly geminiModel: string;
  readonly geminiFastModel: string;
  readonly enableLiveAqi: boolean;
  readonly upstreamTimeoutMs: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.parse(env);
  const cleanKey =
    parsed.GEMINI_API_KEY && parsed.GEMINI_API_KEY.length > 0 ? parsed.GEMINI_API_KEY : undefined;

  return {
    port: parsed.PORT,
    host: parsed.HOST,
    nodeEnv: parsed.NODE_ENV,
    geminiApiKey: cleanKey,
    geminiModel: parsed.GEMINI_MODEL,
    geminiFastModel: parsed.GEMINI_FAST_MODEL,
    enableLiveAqi: parsed.ENABLE_LIVE_AQI,
    upstreamTimeoutMs: parsed.UPSTREAM_TIMEOUT_MS,
  };
}

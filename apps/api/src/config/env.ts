import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Schema of environment variables required by the API process.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#environment | Environment variables}.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url(),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(60_000).default(5_000),
  API_BODY_LIMIT_BYTES: z.coerce.number().int().min(1_024).max(10_485_760).default(102_400),
  WEB_ORIGIN: z.url().default('http://localhost:3001'),
  TEST_OTP_CODE: z
    .string()
    .regex(/^\d{4}$/)
    .default('0000'),
  OPENAPI_ENABLED: z
    .enum(['true', 'false'])
    .transform((flagValue) => flagValue === 'true')
    .optional(),
  SESSION_SECRET: z.string().min(32).default('dev-only-session-secret-change-me-0001'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .transform((flagValue) => flagValue === 'true')
    .optional(),
  WEBHOOK_WORKER_ENABLED: z
    .enum(['true', 'false'])
    .transform((flagValue) => flagValue === 'true')
    .optional(),
  WEBHOOK_WORKER_INTERVAL_MS: z.coerce.number().int().min(100).max(3_600_000).default(2_000),
  WEBHOOK_DELIVERY_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(5_000),
  WEBHOOK_DELIVERY_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(10),
});

/**
 * Validated, typed API environment.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#environment | Environment variables}.
 */
export type ApiEnv = z.infer<typeof envSchema>;

/**
 * Parses and validates API environment variables.
 *
 * @param source - Raw environment variables, `process.env` by default.
 * @returns Validated API environment with defaults applied.
 * @throws {z.ZodError} When a variable is missing or malformed.
 * @remarks See {@link http://localhost:3002/docs/getting-started#environment | Environment variables}.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
  return envSchema.parse(source);
}

let cachedEnv: ApiEnv | undefined;

/**
 * Loads the optional `.env` file from the current working directory or the repository root.
 *
 * @remarks Existing `process.env` variables are never overridden, so Docker Compose and CI values always win. See {@link http://localhost:3002/docs/getting-started#environment | Environment variables}.
 */
function loadOptionalEnvFile(): void {
  const candidateEnvFilePaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '..', '.env'),
  ];
  const existingEnvFilePath = candidateEnvFilePaths.find((candidateEnvFilePath) =>
    existsSync(candidateEnvFilePath),
  );

  if (existingEnvFilePath !== undefined) {
    process.loadEnvFile(existingEnvFilePath);
  }
}

/**
 * Returns the validated API environment, parsing `process.env` on first call.
 *
 * @returns Cached API environment.
 * @throws {z.ZodError} When a variable is missing or malformed.
 * @remarks When only `DATABASE_URL` is missing, the optional `.env` file from the repository root is loaded first. See {@link http://localhost:3002/docs/getting-started#environment | Environment variables}.
 */
export function getEnv(): ApiEnv {
  if (cachedEnv === undefined) {
    loadOptionalEnvFile();
    cachedEnv = parseEnv();
  }
  return cachedEnv;
}

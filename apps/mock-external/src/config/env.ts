import { z } from 'zod';

/**
 * Schema of environment variables required by the mock external system.
 *
 * @remarks `API_BASE_URL`, `WEBHOOK_SECRET`, `DEFAULT_BUSINESS_ID` and `DEFAULT_API_KEY` prefill the in-memory connection settings shown on the UI page; the settings can be changed from the form. See {@link http://localhost:3002/docs/integrations/mock-external#setup | Mock external setup}.
 */
export const mockEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3003),
  API_BASE_URL: z.url().default('http://localhost:3000'),
  WEBHOOK_SECRET: z.string().default(''),
  DEFAULT_BUSINESS_ID: z.string().default(''),
  DEFAULT_API_KEY: z.string().default(''),
});

/**
 * Validated environment of the mock external system.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
export type MockEnv = z.infer<typeof mockEnvSchema>;

/**
 * Parses and validates environment variables of the mock external system.
 *
 * @param source - Raw environment variables, `process.env` by default.
 * @returns Validated mock environment with defaults applied.
 * @throws {z.ZodError} When a variable is malformed.
 * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
export function parseMockEnv(source: NodeJS.ProcessEnv = process.env): MockEnv {
  return mockEnvSchema.parse(source);
}

let cachedEnv: MockEnv | undefined;

/**
 * Returns the validated mock environment, parsing `process.env` on first call.
 *
 * @returns Cached mock environment.
 * @throws {z.ZodError} When a variable is malformed.
 * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
export function getMockEnv(): MockEnv {
  if (cachedEnv === undefined) {
    cachedEnv = parseMockEnv();
  }
  return cachedEnv;
}

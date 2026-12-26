import { z } from 'zod';

/**
 * Schema of the response returned by `GET /api/health`.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#health-check | Health check} for the ready/not-ready semantics.
 */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['up', 'down']),
  timestamp: z.iso.datetime(),
});

/**
 * Health payload shared between the API and its consumers.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#health-check | Health check}.
 */
export type HealthResponse = z.infer<typeof healthResponseSchema>;

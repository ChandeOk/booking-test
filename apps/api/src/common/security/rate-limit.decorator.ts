import { SetMetadata } from '@nestjs/common';
import type { RateLimitOptions } from './rate-limit';

/**
 * Metadata key storing the rate-limit rule of a controller or handler.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export const RATE_LIMIT_METADATA_KEY = 'booking:rate-limit';

/**
 * Attaches a rate-limit rule to a controller class or handler method; enforced by the global `RateLimitGuard`.
 *
 * @param rateLimitOptions - Rule name, limit, window in seconds and key kind (client IP or API key/IP).
 * @returns Method and class decorator that stores the rule metadata.
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export function RateLimit(rateLimitOptions: RateLimitOptions): MethodDecorator & ClassDecorator {
  return SetMetadata(RATE_LIMIT_METADATA_KEY, rateLimitOptions);
}

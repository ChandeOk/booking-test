import { Injectable } from '@nestjs/common';
import { InMemorySlidingWindowRateLimiter, type RateLimitDecision } from './rate-limit';

/**
 * NestJS wrapper around {@link InMemorySlidingWindowRateLimiter} shared by the global rate-limit guard.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
@Injectable()
export class RateLimitStore {
  private readonly rateLimiter = new InMemorySlidingWindowRateLimiter();

  /**
   * Consumes one request slot of the key under the given rule.
   *
   * @param consumeInput - Key, limit, window in seconds and optional current instant in milliseconds.
   * @returns Decision with remaining attempts and `Retry-After` seconds.
   * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
   */
  consume(consumeInput: {
    readonly key: string;
    readonly limit: number;
    readonly windowSeconds: number;
    readonly nowMs?: number;
  }): RateLimitDecision {
    return this.rateLimiter.consume({
      key: consumeInput.key,
      limit: consumeInput.limit,
      windowMs: consumeInput.windowSeconds * 1_000,
      nowMs: consumeInput.nowMs ?? Date.now(),
    });
  }

  /**
   * Clears all counters (used by tests and graceful shutdown).
   *
   * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
   */
  reset(): void {
    this.rateLimiter.reset();
  }
}

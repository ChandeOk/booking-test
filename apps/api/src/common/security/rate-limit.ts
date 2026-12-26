/**
 * Scope used to derive the rate-limit key: client IP or API key (falling back to IP when the header is missing).
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export type RateLimitKeyKind = 'client-ip' | 'api-key-or-ip';

/**
 * Rate-limit rule attached to a controller or handler with `@RateLimit`.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export interface RateLimitOptions {
  readonly name: string;
  readonly limit: number;
  readonly windowSeconds: number;
  readonly keyKind: RateLimitKeyKind;
}

/**
 * Result of one sliding-window rate-limit consumption.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export interface RateLimitDecision {
  readonly isAllowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

interface SlidingWindowEntry {
  readonly timestamps: number[];
  readonly windowMs: number;
}

const SLIDING_WINDOW_SWEEP_THRESHOLD = 5_000;

/**
 * In-memory sliding-window rate limiter with per-key timestamp logs.
 *
 * @remarks Suitable for a single API instance (prototype); a horizontally scaled deployment needs a shared store
 * such as Redis. Old timestamps are pruned on every consume, and stale keys are swept when the map grows large. See
 * {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export class InMemorySlidingWindowRateLimiter {
  private readonly entriesByKey = new Map<string, SlidingWindowEntry>();

  /**
   * Records one request attempt for the key and decides whether it is allowed.
   *
   * @param consumeInput - Key, limit, window duration in milliseconds and current instant in milliseconds.
   * @returns Whether the request is allowed, how many attempts remain and the `Retry-After` value in seconds when denied.
   * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
   */
  consume(consumeInput: {
    readonly key: string;
    readonly limit: number;
    readonly windowMs: number;
    readonly nowMs: number;
  }): RateLimitDecision {
    const windowStartMs = consumeInput.nowMs - consumeInput.windowMs;
    const existingEntry = this.entriesByKey.get(consumeInput.key);
    const activeTimestamps = (existingEntry?.timestamps ?? []).filter(
      (timestampMs) => timestampMs > windowStartMs,
    );

    if (activeTimestamps.length >= consumeInput.limit) {
      const oldestTimestampMs = activeTimestamps[0] ?? consumeInput.nowMs;
      const retryAfterMilliseconds = oldestTimestampMs + consumeInput.windowMs - consumeInput.nowMs;
      this.entriesByKey.set(consumeInput.key, {
        timestamps: activeTimestamps,
        windowMs: consumeInput.windowMs,
      });
      return {
        isAllowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMilliseconds / 1_000)),
      };
    }

    activeTimestamps.push(consumeInput.nowMs);
    this.entriesByKey.set(consumeInput.key, {
      timestamps: activeTimestamps,
      windowMs: consumeInput.windowMs,
    });
    if (this.entriesByKey.size > SLIDING_WINDOW_SWEEP_THRESHOLD) {
      this.sweepExpiredEntries(consumeInput.nowMs);
    }

    return {
      isAllowed: true,
      remaining: consumeInput.limit - activeTimestamps.length,
      retryAfterSeconds: 0,
    };
  }

  /**
   * Removes all rate-limit state (used by tests and graceful shutdown).
   *
   * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
   */
  reset(): void {
    this.entriesByKey.clear();
  }

  private sweepExpiredEntries(nowMs: number): void {
    for (const [entryKey, entryValue] of this.entriesByKey) {
      const latestTimestampMs = entryValue.timestamps[entryValue.timestamps.length - 1] ?? 0;
      if (latestTimestampMs + entryValue.windowMs <= nowMs) {
        this.entriesByKey.delete(entryKey);
      }
    }
  }
}

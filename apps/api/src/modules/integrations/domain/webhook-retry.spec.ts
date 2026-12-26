import { describe, expect, it } from 'vitest';
import {
  calculateNextAttemptAt,
  getWebhookRetryDelayMs,
  WEBHOOK_MAX_ATTEMPTS,
  WEBHOOK_RETRY_DELAYS_MS,
} from './webhook-retry';

describe('webhook retry backoff', () => {
  it('uses 5 s → 30 s → 2 min → 10 min → 30 min and dead-letters after 6 attempts', () => {
    expect(WEBHOOK_MAX_ATTEMPTS).toBe(6);
    expect(WEBHOOK_RETRY_DELAYS_MS).toEqual([5_000, 30_000, 120_000, 600_000, 1_800_000]);
    expect(getWebhookRetryDelayMs(1)).toBe(5_000);
    expect(getWebhookRetryDelayMs(2)).toBe(30_000);
    expect(getWebhookRetryDelayMs(3)).toBe(120_000);
    expect(getWebhookRetryDelayMs(4)).toBe(600_000);
    expect(getWebhookRetryDelayMs(5)).toBe(1_800_000);
    expect(getWebhookRetryDelayMs(6)).toBeNull();
    expect(getWebhookRetryDelayMs(7)).toBeNull();
  });

  it('calculates next_attempt_at from the failed attempt instant', () => {
    const failedAt = new Date('2026-12-26T12:00:00.000Z');
    expect(calculateNextAttemptAt(1, failedAt)?.toISOString()).toBe('2026-12-26T12:00:05.000Z');
    expect(calculateNextAttemptAt(5, failedAt)?.toISOString()).toBe('2026-12-26T12:30:00.000Z');
    expect(calculateNextAttemptAt(6, failedAt)).toBeNull();
  });

  it('rejects non-positive or fractional attempt numbers', () => {
    expect(() => getWebhookRetryDelayMs(0)).toThrow(RangeError);
    expect(() => getWebhookRetryDelayMs(-1)).toThrow(RangeError);
    expect(() => getWebhookRetryDelayMs(1.5)).toThrow(RangeError);
  });
});

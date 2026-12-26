import { describe, expect, it } from 'vitest';
import { InMemorySlidingWindowRateLimiter } from './rate-limit';

describe('InMemorySlidingWindowRateLimiter', () => {
  it('allows requests up to the limit and denies the next one with retryAfterSeconds', () => {
    const limiter = new InMemorySlidingWindowRateLimiter();
    const startMs = 1_700_000_000_000;

    expect(
      limiter.consume({ key: 'ip:1', limit: 2, windowMs: 60_000, nowMs: startMs }),
    ).toMatchObject({ isAllowed: true, remaining: 1 });
    expect(
      limiter.consume({ key: 'ip:1', limit: 2, windowMs: 60_000, nowMs: startMs + 10_000 }),
    ).toMatchObject({ isAllowed: true, remaining: 0 });
    expect(
      limiter.consume({ key: 'ip:1', limit: 2, windowMs: 60_000, nowMs: startMs + 20_000 }),
    ).toEqual({ isAllowed: false, remaining: 0, retryAfterSeconds: 40 });
  });

  it('frees slots after the sliding window passes and keeps keys independent', () => {
    const limiter = new InMemorySlidingWindowRateLimiter();
    const startMs = 1_700_000_000_000;

    limiter.consume({ key: 'ip:1', limit: 1, windowMs: 60_000, nowMs: startMs });
    expect(
      limiter.consume({ key: 'ip:1', limit: 1, windowMs: 60_000, nowMs: startMs + 30_000 })
        .isAllowed,
    ).toBe(false);
    expect(
      limiter.consume({ key: 'ip:2', limit: 1, windowMs: 60_000, nowMs: startMs + 30_000 })
        .isAllowed,
    ).toBe(true);
    expect(
      limiter.consume({ key: 'ip:1', limit: 1, windowMs: 60_000, nowMs: startMs + 60_000 })
        .isAllowed,
    ).toBe(true);
  });

  it('resets all counters', () => {
    const limiter = new InMemorySlidingWindowRateLimiter();
    limiter.consume({ key: 'ip:1', limit: 1, windowMs: 60_000, nowMs: 1_000 });
    expect(
      limiter.consume({ key: 'ip:1', limit: 1, windowMs: 60_000, nowMs: 2_000 }).isAllowed,
    ).toBe(false);
    limiter.reset();
    expect(
      limiter.consume({ key: 'ip:1', limit: 1, windowMs: 60_000, nowMs: 3_000 }).isAllowed,
    ).toBe(true);
  });
});

import type { BookingStatus } from '@booking/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildIncomingRequestHash,
  decideIdempotencyReplay,
  decideIncomingBookingMutation,
  type IncomingTargetStatus,
} from './incoming-rules';

const bookingStatuses: readonly BookingStatus[] = [
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
];
const targetStatuses: readonly IncomingTargetStatus[] = ['completed', 'no_show', 'cancelled'];

describe('incoming booking mutation matrix', () => {
  it('applies allowed transitions, treats the same status as a no-op and rejects others', () => {
    const expectedMatrix: Record<BookingStatus, Record<IncomingTargetStatus, string>> = {
      confirmed: { completed: 'apply', no_show: 'apply', cancelled: 'apply' },
      completed: { completed: 'noop', no_show: 'conflict', cancelled: 'conflict' },
      cancelled: { completed: 'conflict', no_show: 'conflict', cancelled: 'noop' },
      no_show: { completed: 'conflict', no_show: 'noop', cancelled: 'conflict' },
    };
    for (const currentStatus of bookingStatuses) {
      for (const targetStatus of targetStatuses) {
        expect(
          decideIncomingBookingMutation(currentStatus, targetStatus),
          `${currentStatus} → ${targetStatus}`,
        ).toBe(expectedMatrix[currentStatus][targetStatus]);
      }
    }
  });
});

describe('incoming idempotency request hash', () => {
  it('is stable for equal requests regardless of object key order', () => {
    const firstHash = buildIncomingRequestHash({
      method: 'post',
      path: '/api/integrations/v1/bookings/booking-1/cancel',
      body: { reason: 'no-show', extra: { b: 2, a: 1 } },
    });
    const secondHash = buildIncomingRequestHash({
      method: 'POST',
      path: '/api/integrations/v1/bookings/booking-1/cancel',
      body: { extra: { a: 1, b: 2 }, reason: 'no-show' },
    });
    expect(firstHash).toBe(secondHash);
    expect(firstHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('differs when method, path, booking or body changes', () => {
    const baseInput = {
      method: 'PATCH',
      path: '/api/integrations/v1/bookings/booking-1/status',
      body: { status: 'completed' },
    };
    const baseHash = buildIncomingRequestHash(baseInput);
    expect(buildIncomingRequestHash({ ...baseInput, method: 'POST' })).not.toBe(baseHash);
    expect(
      buildIncomingRequestHash({
        ...baseInput,
        path: '/api/integrations/v1/bookings/booking-2/status',
      }),
    ).not.toBe(baseHash);
    expect(buildIncomingRequestHash({ ...baseInput, body: { status: 'no_show' } })).not.toBe(
      baseHash,
    );
    expect(
      buildIncomingRequestHash({ ...baseInput, body: { status: 'completed', x: 1 } }),
    ).not.toBe(baseHash);
  });
});

describe('idempotency replay decision', () => {
  it('executes a new key, replays the same request and conflicts on a different request', () => {
    expect(decideIdempotencyReplay(null, 'hash-1')).toBe('execute');
    expect(decideIdempotencyReplay(undefined, 'hash-1')).toBe('execute');
    expect(decideIdempotencyReplay('hash-1', 'hash-1')).toBe('replay');
    expect(decideIdempotencyReplay('hash-1', 'hash-2')).toBe('conflict');
  });
});

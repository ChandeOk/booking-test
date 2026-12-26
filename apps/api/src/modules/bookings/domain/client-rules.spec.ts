import type { ClientBooking } from '@booking/contracts';
import { describe, expect, it } from 'vitest';
import {
  assertClientCanCancelBooking,
  decideClientCancellation,
  matchesClientBookingFilter,
  sortClientBookings,
} from './client-rules';

const clientUserId = 'user-client';
const otherUserId = 'user-other';
const now = new Date('2026-12-26T10:00:00.000Z');

function createClientBooking(overrides: Partial<ClientBooking> = {}): ClientBooking {
  return {
    id: 'booking-1',
    businessId: 'business-1',
    hallId: 'hall-1',
    clientUserId,
    clientName: 'Анна',
    clientPhone: '+79001234567',
    createdByUserId: null,
    startsAt: '2026-12-26T11:00:00.000Z',
    endsAt: '2026-12-26T12:00:00.000Z',
    status: 'confirmed',
    source: 'public',
    baseAmount: 150_000,
    discountAmount: 0,
    totalAmount: 150_000,
    promoCodeId: null,
    version: 1,
    cancelledAt: null,
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    businessName: 'Demo Studio',
    businessSlug: 'demo-studio',
    hallName: 'Зал А',
    timezone: 'Europe/Moscow',
    ...overrides,
  };
}

function cancelRuleInput(booking: ClientBooking): {
  readonly clientUserId: string | null;
  readonly status: ClientBooking['status'];
  readonly startsAt: Date;
} {
  return {
    clientUserId: booking.clientUserId,
    status: booking.status,
    startsAt: new Date(booking.startsAt),
  };
}

describe('client cancellation rules', () => {
  it('allows the owner to cancel a confirmed booking before it starts', () => {
    const booking = createClientBooking({
      clientUserId,
      status: 'confirmed',
      startsAt: '2026-12-26T11:00:00.000Z',
    });

    expect(decideClientCancellation(cancelRuleInput(booking), clientUserId, now)).toBe('allowed');
    expect(() =>
      assertClientCanCancelBooking(cancelRuleInput(booking), clientUserId, now),
    ).not.toThrow();
  });

  it('rejects foreign bookings behind BOOKING_NOT_FOUND', () => {
    const booking = createClientBooking({ clientUserId: otherUserId });

    expect(decideClientCancellation(cancelRuleInput(booking), clientUserId, now)).toBe('not_owner');
    expect(() =>
      assertClientCanCancelBooking(cancelRuleInput(booking), clientUserId, now),
    ).toThrowError(expect.objectContaining({ code: 'BOOKING_NOT_FOUND', httpStatus: 404 }));
  });

  it('rejects cancelled, completed and no_show bookings', () => {
    for (const bookingStatus of ['cancelled', 'completed', 'no_show'] as const) {
      const booking = createClientBooking({ status: bookingStatus });
      expect(decideClientCancellation(cancelRuleInput(booking), clientUserId, now)).toBe(
        'not_confirmed',
      );
      expect(() =>
        assertClientCanCancelBooking(cancelRuleInput(booking), clientUserId, now),
      ).toThrowError(
        expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', httpStatus: 409 }),
      );
    }

    // A cancelled booking that already started is still rejected as not confirmed.
    const cancelledPastBooking = createClientBooking({
      status: 'cancelled',
      startsAt: '2026-12-26T08:00:00.000Z',
      endsAt: '2026-12-26T09:00:00.000Z',
    });
    expect(decideClientCancellation(cancelRuleInput(cancelledPastBooking), clientUserId, now)).toBe(
      'not_confirmed',
    );
  });

  it('rejects already started bookings and allows exactly one millisecond before start', () => {
    const startedBooking = createClientBooking({
      startsAt: '2026-12-26T09:00:00.000Z',
      endsAt: '2026-12-26T10:30:00.000Z',
    });
    expect(decideClientCancellation(cancelRuleInput(startedBooking), clientUserId, now)).toBe(
      'already_started',
    );
    expect(() =>
      assertClientCanCancelBooking(cancelRuleInput(startedBooking), clientUserId, now),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_STATUS_TRANSITION', httpStatus: 409 }));

    const startingNowBooking = createClientBooking({
      startsAt: '2026-12-26T10:00:00.000Z',
      endsAt: '2026-12-26T11:00:00.000Z',
    });
    expect(decideClientCancellation(cancelRuleInput(startingNowBooking), clientUserId, now)).toBe(
      'already_started',
    );

    const almostStartedBooking = createClientBooking({
      startsAt: '2026-12-26T10:00:00.001Z',
      endsAt: '2026-12-26T11:00:00.001Z',
    });
    expect(decideClientCancellation(cancelRuleInput(almostStartedBooking), clientUserId, now)).toBe(
      'allowed',
    );
  });
});

describe('client booking filters and sorting', () => {
  it('classifies upcoming, past and cancelled bookings', () => {
    const futureConfirmed = createClientBooking({
      startsAt: '2026-12-26T11:00:00.000Z',
      endsAt: '2026-12-26T12:00:00.000Z',
    });
    expect(matchesClientBookingFilter(futureConfirmed, 'upcoming', now)).toBe(true);
    expect(matchesClientBookingFilter(futureConfirmed, 'past', now)).toBe(false);
    expect(matchesClientBookingFilter(futureConfirmed, 'cancelled', now)).toBe(false);

    // An ongoing confirmed booking is still upcoming until it ends.
    const ongoingConfirmed = createClientBooking({
      startsAt: '2026-12-26T09:00:00.000Z',
      endsAt: '2026-12-26T11:00:00.000Z',
    });
    expect(matchesClientBookingFilter(ongoingConfirmed, 'upcoming', now)).toBe(true);
    expect(matchesClientBookingFilter(ongoingConfirmed, 'past', now)).toBe(false);

    // Boundary: endsAt equal to now is already past, not upcoming.
    const endingNowConfirmed = createClientBooking({
      startsAt: '2026-12-26T09:00:00.000Z',
      endsAt: '2026-12-26T10:00:00.000Z',
    });
    expect(matchesClientBookingFilter(endingNowConfirmed, 'upcoming', now)).toBe(false);
    expect(matchesClientBookingFilter(endingNowConfirmed, 'past', now)).toBe(true);

    for (const bookingStatus of ['completed', 'no_show'] as const) {
      const endedBooking = createClientBooking({
        status: bookingStatus,
        startsAt: '2026-12-26T08:00:00.000Z',
        endsAt: '2026-12-26T09:00:00.000Z',
      });
      expect(matchesClientBookingFilter(endedBooking, 'past', now)).toBe(true);
      expect(matchesClientBookingFilter(endedBooking, 'upcoming', now)).toBe(false);
    }

    const cancelledFuture = createClientBooking({
      status: 'cancelled',
      startsAt: '2026-12-27T11:00:00.000Z',
      endsAt: '2026-12-27T12:00:00.000Z',
    });
    expect(matchesClientBookingFilter(cancelledFuture, 'cancelled', now)).toBe(true);
    expect(matchesClientBookingFilter(cancelledFuture, 'upcoming', now)).toBe(false);
    expect(matchesClientBookingFilter(cancelledFuture, 'past', now)).toBe(false);

    const cancelledPast = createClientBooking({
      status: 'cancelled',
      startsAt: '2026-12-25T11:00:00.000Z',
      endsAt: '2026-12-25T12:00:00.000Z',
    });
    expect(matchesClientBookingFilter(cancelledPast, 'cancelled', now)).toBe(true);
    expect(matchesClientBookingFilter(cancelledPast, 'past', now)).toBe(false);
  });

  it('sorts upcoming ascending and past/cancelled descending', () => {
    const earlyBooking = createClientBooking({
      id: 'early',
      startsAt: '2026-12-26T11:00:00.000Z',
      endsAt: '2026-12-26T12:00:00.000Z',
    });
    const lateBooking = createClientBooking({
      id: 'late',
      startsAt: '2026-12-28T11:00:00.000Z',
      endsAt: '2026-12-28T12:00:00.000Z',
    });
    const middleBooking = createClientBooking({
      id: 'middle',
      startsAt: '2026-12-27T11:00:00.000Z',
      endsAt: '2026-12-27T12:00:00.000Z',
    });

    expect(
      sortClientBookings([lateBooking, earlyBooking, middleBooking], 'upcoming').map(
        (booking) => booking.id,
      ),
    ).toEqual(['early', 'middle', 'late']);
    expect(
      sortClientBookings([earlyBooking, lateBooking, middleBooking], 'past').map(
        (booking) => booking.id,
      ),
    ).toEqual(['late', 'middle', 'early']);
    expect(
      sortClientBookings([earlyBooking, lateBooking, middleBooking], 'cancelled').map(
        (booking) => booking.id,
      ),
    ).toEqual(['late', 'middle', 'early']);

    const firstTieBooking = createClientBooking({
      id: 'tie-a',
      startsAt: '2026-12-26T11:00:00.000Z',
      endsAt: '2026-12-26T12:00:00.000Z',
      createdAt: '2026-12-25T10:00:00.000Z',
    });
    const secondTieBooking = createClientBooking({
      id: 'tie-b',
      startsAt: '2026-12-26T11:00:00.000Z',
      endsAt: '2026-12-26T12:00:00.000Z',
      createdAt: '2026-12-25T10:01:00.000Z',
    });
    expect(
      sortClientBookings([secondTieBooking, firstTieBooking], 'upcoming').map(
        (booking) => booking.id,
      ),
    ).toEqual(['tie-a', 'tie-b']);
  });
});

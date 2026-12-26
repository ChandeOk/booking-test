import type { BookingStatus, ClientBooking, MyBookingsFilter } from '@booking/contracts';
import { DomainError } from '../../../common/errors/domain-error';

/**
 * Outcome of checking whether the client may cancel a booking.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
 */
export type ClientCancellationDecision =
  'allowed' | 'not_owner' | 'not_confirmed' | 'already_started';

/**
 * Pure rule for client cancellation: only the owner, only a `confirmed` booking and only before it starts (`now < startsAt`).
 *
 * @param booking - Booking ownership (`clientUserId`), status and start instant.
 * @param actorUserId - Authenticated user id trying to cancel.
 * @param now - Current instant.
 * @returns `allowed` when cancellation is permitted; otherwise the rejection reason (`not_owner`, `not_confirmed`, `already_started`).
 * @remarks Ownership is checked first, then status, then start time. See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
 */
export function decideClientCancellation(
  booking: {
    readonly clientUserId: string | null;
    readonly status: BookingStatus;
    readonly startsAt: Date;
  },
  actorUserId: string,
  now: Date,
): ClientCancellationDecision {
  if (booking.clientUserId !== actorUserId) {
    return 'not_owner';
  }
  if (booking.status !== 'confirmed') {
    return 'not_confirmed';
  }
  if (now.getTime() >= booking.startsAt.getTime()) {
    return 'already_started';
  }
  return 'allowed';
}

/**
 * Throws the domain error for a disallowed client cancellation.
 *
 * @param booking - Booking ownership (`clientUserId`), status and start instant.
 * @param actorUserId - Authenticated user id trying to cancel.
 * @param now - Current instant.
 * @throws {DomainError} `BOOKING_NOT_FOUND` (404) for a foreign booking; `INVALID_STATUS_TRANSITION` (409) for a non-confirmed or already started booking.
 * @remarks Foreign bookings are hidden behind `BOOKING_NOT_FOUND`. See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
 */
export function assertClientCanCancelBooking(
  booking: {
    readonly clientUserId: string | null;
    readonly status: BookingStatus;
    readonly startsAt: Date;
  },
  actorUserId: string,
  now: Date,
): void {
  const cancellationDecision = decideClientCancellation(booking, actorUserId, now);
  switch (cancellationDecision) {
    case 'allowed':
      return;
    case 'not_owner':
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    case 'not_confirmed':
      throw new DomainError(
        'INVALID_STATUS_TRANSITION',
        'Only confirmed bookings can be cancelled',
      );
    case 'already_started':
      throw new DomainError(
        'INVALID_STATUS_TRANSITION',
        'Booking can be cancelled only before it starts',
      );
  }
}

/**
 * Checks whether a client booking belongs to the selected filter tab.
 *
 * @param booking - Client booking status and interval.
 * @param filter - Filter tab: `upcoming` (`confirmed` and `endsAt > now`), `past` (`endsAt <= now`, not cancelled), `cancelled` (`status = cancelled`).
 * @param now - Current instant.
 * @returns `true` when the booking is shown on the tab.
 * @remarks An ongoing confirmed booking (`startsAt <= now < endsAt`) is still `upcoming`. See {@link http://localhost:3002/docs/features/client-account#filters | Client account filters}.
 */
export function matchesClientBookingFilter(
  booking: Pick<ClientBooking, 'status' | 'startsAt' | 'endsAt'>,
  filter: MyBookingsFilter,
  now: Date,
): boolean {
  const endsAtMs = new Date(booking.endsAt).getTime();
  const nowMs = now.getTime();
  switch (filter) {
    case 'upcoming':
      return booking.status === 'confirmed' && endsAtMs > nowMs;
    case 'past':
      return booking.status !== 'cancelled' && endsAtMs <= nowMs;
    case 'cancelled':
      return booking.status === 'cancelled';
  }
}

/**
 * Sorts client bookings for the selected filter tab.
 *
 * @param bookings - Client bookings of the tab.
 * @param filter - Filter tab: `upcoming` is sorted by `startsAt` ascending (soonest first); `past` and `cancelled` are sorted by `startsAt` descending (most recent first).
 * @returns New sorted array.
 * @remarks Ties are broken by `createdAt` and `id`. See {@link http://localhost:3002/docs/features/client-account#filters | Client account filters}.
 */
export function sortClientBookings(
  bookings: readonly ClientBooking[],
  filter: MyBookingsFilter,
): ClientBooking[] {
  const direction = filter === 'upcoming' ? 1 : -1;
  return [...bookings].sort((leftBooking, rightBooking) => {
    const startDifference =
      direction *
      (new Date(leftBooking.startsAt).getTime() - new Date(rightBooking.startsAt).getTime());
    if (startDifference !== 0) {
      return startDifference;
    }
    const createdDifference = leftBooking.createdAt.localeCompare(rightBooking.createdAt);
    if (createdDifference !== 0) {
      return createdDifference;
    }
    return leftBooking.id.localeCompare(rightBooking.id);
  });
}

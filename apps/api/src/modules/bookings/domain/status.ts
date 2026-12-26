import type { BookingStatus } from '@booking/contracts';
import { DomainError } from '../../../common/errors/domain-error';

const TERMINAL_BOOKING_STATUSES: readonly BookingStatus[] = ['cancelled', 'completed', 'no_show'];

const ALLOWED_BOOKING_STATUS_TRANSITIONS: Readonly<
  Record<BookingStatus, readonly BookingStatus[]>
> = {
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: [],
  no_show: [],
};

/**
 * Checks whether a booking status is terminal (no further transitions are allowed).
 *
 * @param bookingStatus - Current booking status.
 * @returns `true` for `cancelled`, `completed` and `no_show`.
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#statuses | Booking statuses}.
 */
export function isTerminalBookingStatus(bookingStatus: BookingStatus): boolean {
  return TERMINAL_BOOKING_STATUSES.includes(bookingStatus);
}

/**
 * Lists statuses a booking may move to from its current status.
 *
 * @param fromStatus - Current booking status.
 * @returns Allowed target statuses: `completed`, `cancelled`, `no_show` from `confirmed`; none from terminal statuses.
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#statuses | Booking statuses}.
 */
export function getAllowedBookingStatusTransitions(
  fromStatus: BookingStatus,
): readonly BookingStatus[] {
  return ALLOWED_BOOKING_STATUS_TRANSITIONS[fromStatus];
}

/**
 * Checks whether a status transition is allowed by the booking state machine.
 *
 * @param fromStatus - Current booking status.
 * @param toStatus - Requested target status.
 * @returns `true` when `confirmed → completed | cancelled | no_show`; `false` otherwise (including same-status and transitions from terminal statuses).
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#statuses | Booking statuses}.
 */
export function isBookingStatusTransitionAllowed(
  fromStatus: BookingStatus,
  toStatus: BookingStatus,
): boolean {
  return ALLOWED_BOOKING_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

/**
 * Throws `INVALID_STATUS_TRANSITION` when a booking status transition is not allowed.
 *
 * @param fromStatus - Current booking status.
 * @param toStatus - Requested target status.
 * @throws {DomainError} `INVALID_STATUS_TRANSITION` (409) for disallowed transitions.
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#statuses | Booking statuses}.
 */
export function assertBookingStatusTransition(
  fromStatus: BookingStatus,
  toStatus: BookingStatus,
): void {
  if (!isBookingStatusTransitionAllowed(fromStatus, toStatus)) {
    throw new DomainError(
      'INVALID_STATUS_TRANSITION',
      `Booking status cannot be changed from ${fromStatus} to ${toStatus}`,
    );
  }
}

/**
 * Ensures the booking is still `confirmed` before an action such as reschedule or cancel.
 *
 * @param bookingStatus - Current booking status.
 * @param actionDescription - Past-participle action used in the error message, for example `rescheduled` or `cancelled`.
 * @throws {DomainError} `INVALID_STATUS_TRANSITION` (409) when the booking is terminal.
 * @remarks Terminal bookings (`cancelled`, `completed`, `no_show`) cannot be rescheduled or cancelled. See {@link http://localhost:3002/docs/features/booking-rules#statuses | Booking statuses}.
 */
export function assertBookingIsConfirmed(
  bookingStatus: BookingStatus,
  actionDescription: string,
): void {
  if (bookingStatus !== 'confirmed') {
    throw new DomainError(
      'INVALID_STATUS_TRANSITION',
      `Only confirmed bookings can be ${actionDescription}`,
    );
  }
}

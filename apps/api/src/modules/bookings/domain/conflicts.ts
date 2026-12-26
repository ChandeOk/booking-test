import type { BookingStatus } from '@booking/contracts';

/**
 * Booking projected to the fields needed for overlap checks.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#overlaps | Booking overlaps}.
 */
export interface BookingSlot {
  readonly id: string;
  readonly hallId: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: BookingStatus;
}

/**
 * Candidate booking (new or rescheduled) being checked against existing bookings.
 *
 * @remarks `status` is optional: a candidate is treated as `confirmed` when omitted. See {@link http://localhost:3002/docs/features/booking-rules#overlaps | Booking overlaps}.
 */
export interface BookingSlotCandidate {
  readonly id?: string;
  readonly hallId: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status?: BookingStatus;
}

/**
 * Checks whether two half-open intervals `[startsAt, endsAt)` overlap.
 *
 * @param leftInterval - First interval.
 * @param rightInterval - Second interval.
 * @returns `true` when intervals share at least one instant; touching boundaries (`end == start`) do not overlap.
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#overlaps | Booking overlaps}.
 */
export function doBookingIntervalsOverlap(
  leftInterval: { readonly startsAt: Date; readonly endsAt: Date },
  rightInterval: { readonly startsAt: Date; readonly endsAt: Date },
): boolean {
  return (
    leftInterval.startsAt.getTime() < rightInterval.endsAt.getTime() &&
    rightInterval.startsAt.getTime() < leftInterval.endsAt.getTime()
  );
}

/**
 * Finds an existing confirmed booking of the same hall overlapping the candidate interval.
 *
 * @param candidateBooking - New or rescheduled booking interval.
 * @param existingBookings - Existing bookings (any status; only `confirmed` ones block slots).
 * @param options - `excludeBookingId` skips the booking being rescheduled so it can overlap its own previous slot.
 * @returns The first conflicting `confirmed` booking, or `undefined` when the slot is free.
 * @remarks Only `confirmed` bookings of the same hall block; `cancelled`, `completed` and `no_show` do not. The database exclusion constraint `bookings_hall_no_overlap` backs this check against races. See {@link http://localhost:3002/docs/features/booking-rules#overlaps | Booking overlaps}.
 */
export function findConflictingBooking(
  candidateBooking: BookingSlotCandidate,
  existingBookings: readonly BookingSlot[],
  options: { readonly excludeBookingId?: string } = {},
): BookingSlot | undefined {
  return existingBookings.find(
    (existingBooking) =>
      existingBooking.status === 'confirmed' &&
      existingBooking.hallId === candidateBooking.hallId &&
      existingBooking.id !== options.excludeBookingId &&
      doBookingIntervalsOverlap(candidateBooking, existingBooking),
  );
}

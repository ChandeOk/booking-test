import { MAX_BOOKING_DURATION_MINUTES, MIN_BOOKING_DURATION_MINUTES } from '@booking/contracts';
import { DomainError } from '../../../common/errors/domain-error';

const MILLISECONDS_PER_MINUTE = 60_000;

/**
 * Validated booking interval `[startsAt, endsAt)` with its duration in minutes.
 *
 * @remarks Shared by booking creation, rescheduling and quote endpoints. See {@link http://localhost:3002/docs/features/booking-rules#limits | Booking limits}.
 */
export interface BookingInterval {
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly totalMinutes: number;
}

/**
 * Validates a booking interval: positive range, whole-minute alignment and duration limits (30 minutes – 24 hours).
 *
 * @param startsAt - Inclusive start instant.
 * @param endsAt - Exclusive end instant.
 * @returns Validated interval with the total duration in minutes.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the range is empty, inverted or not aligned to whole minutes; `BOOKING_DURATION_OUT_OF_RANGE` when the duration is outside 30–1440 minutes.
 * @remarks The same rules are used by quote endpoints and admin booking create/reschedule; see {@link http://localhost:3002/docs/features/booking-rules#limits | Booking limits}.
 */
export function validateBookingInterval(startsAt: Date, endsAt: Date): BookingInterval {
  const startsAtMs = startsAt.getTime();
  const endsAtMs = endsAt.getTime();
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(endsAtMs) || startsAtMs >= endsAtMs) {
    throw new DomainError('INVALID_TIME_RANGE', 'endsAt must be after startsAt');
  }
  if (startsAtMs % MILLISECONDS_PER_MINUTE !== 0 || endsAtMs % MILLISECONDS_PER_MINUTE !== 0) {
    throw new DomainError(
      'INVALID_TIME_RANGE',
      'Booking interval must be aligned to whole minutes',
    );
  }

  const totalMinutes = (endsAtMs - startsAtMs) / MILLISECONDS_PER_MINUTE;
  if (totalMinutes < MIN_BOOKING_DURATION_MINUTES || totalMinutes > MAX_BOOKING_DURATION_MINUTES) {
    throw new DomainError(
      'BOOKING_DURATION_OUT_OF_RANGE',
      `Booking duration must be between ${MIN_BOOKING_DURATION_MINUTES} and ${MAX_BOOKING_DURATION_MINUTES} minutes`,
      {
        totalMinutes,
        minMinutes: MIN_BOOKING_DURATION_MINUTES,
        maxMinutes: MAX_BOOKING_DURATION_MINUTES,
      },
    );
  }

  return { startsAt, endsAt, totalMinutes };
}

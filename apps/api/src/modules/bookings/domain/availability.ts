import type { HallScheduleDay } from '@booking/contracts';
import { DateTime } from 'luxon';
import { DomainError } from '../../../common/errors/domain-error';
import { getWorkingIntervalsForDate } from '../../halls/domain/schedule';

const MAX_AVAILABILITY_RANGE_DAYS = 370;

/**
 * Busy instant interval `[startsAt, endsAt)` occupied by a confirmed booking.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
 */
export interface BusyInterval {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/**
 * Free half-open interval `[from, to)` available for booking.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
 */
export interface FreeInterval {
  readonly from: Date;
  readonly to: Date;
}

/**
 * Input of {@link calculateAvailableSlots}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
 */
export interface AvailableSlotsInput {
  readonly scheduleDays: readonly HallScheduleDay[];
  readonly businessTimeZone: string;
  readonly rangeStart: Date;
  readonly rangeEnd: Date;
  readonly busyIntervals: readonly BusyInterval[];
}

interface InstantRange {
  readonly fromMs: number;
  readonly toMs: number;
}

function mergeInstantRanges(instantRanges: readonly InstantRange[]): InstantRange[] {
  const sortedRanges = [...instantRanges].sort(
    (leftRange, rightRange) => leftRange.fromMs - rightRange.fromMs,
  );
  const mergedRanges: InstantRange[] = [];
  for (const instantRange of sortedRanges) {
    const previousRange = mergedRanges[mergedRanges.length - 1];
    if (previousRange !== undefined && instantRange.fromMs <= previousRange.toMs) {
      mergedRanges[mergedRanges.length - 1] = {
        fromMs: previousRange.fromMs,
        toMs: Math.max(previousRange.toMs, instantRange.toMs),
      };
    } else {
      mergedRanges.push(instantRange);
    }
  }
  return mergedRanges;
}

/**
 * Calculates free intervals of a hall: working windows clamped to the requested range minus busy intervals.
 *
 * @param input - Hall weekly schedule, business timezone, requested range and busy intervals of confirmed bookings.
 * @returns Sorted, merged free half-open intervals `[from, to)` inside the requested range.
 * @throws {DomainError} `INVALID_TIME_RANGE` when `rangeEnd <= rangeStart`, the range exceeds 370 days or the timezone/date is invalid.
 * @remarks Closed days yield no intervals; adjacent free intervals are merged. Busy intervals are clipped to the range and merged, so adjacent bookings leave no zero-length gaps. See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
 */
export function calculateAvailableSlots(input: AvailableSlotsInput): FreeInterval[] {
  const rangeStartMs = input.rangeStart.getTime();
  const rangeEndMs = input.rangeEnd.getTime();
  if (
    !Number.isFinite(rangeStartMs) ||
    !Number.isFinite(rangeEndMs) ||
    rangeStartMs >= rangeEndMs
  ) {
    throw new DomainError('INVALID_TIME_RANGE', 'Availability range must have to after from');
  }

  const startLocalDate = DateTime.fromJSDate(input.rangeStart, { zone: 'utc' })
    .setZone(input.businessTimeZone)
    .toISODate();
  const endLocalDate = DateTime.fromJSDate(new Date(rangeEndMs - 1), { zone: 'utc' })
    .setZone(input.businessTimeZone)
    .toISODate();
  if (startLocalDate === null || endLocalDate === null) {
    throw new DomainError(
      'INVALID_TIME_RANGE',
      'Availability range is outside the supported dates',
    );
  }

  const workingRanges: InstantRange[] = [];
  let cursorDate = DateTime.fromISO(startLocalDate, { zone: input.businessTimeZone });
  const finalDate = DateTime.fromISO(endLocalDate, { zone: input.businessTimeZone });
  for (let dayOffset = 0; cursorDate.toMillis() <= finalDate.toMillis(); dayOffset += 1) {
    if (dayOffset >= MAX_AVAILABILITY_RANGE_DAYS) {
      throw new DomainError(
        'INVALID_TIME_RANGE',
        `Availability range must not exceed ${MAX_AVAILABILITY_RANGE_DAYS} days`,
      );
    }
    const localDate = cursorDate.toISODate();
    if (localDate === null) {
      throw new DomainError('INVALID_TIME_RANGE', 'Invalid local date in the availability range');
    }
    const workingIntervals = getWorkingIntervalsForDate(
      input.scheduleDays,
      localDate,
      input.businessTimeZone,
    );
    for (const workingInterval of workingIntervals) {
      const clampedFromMs = Math.max(workingInterval.startsAt.getTime(), rangeStartMs);
      const clampedToMs = Math.min(workingInterval.endsAt.getTime(), rangeEndMs);
      if (clampedToMs > clampedFromMs) {
        workingRanges.push({ fromMs: clampedFromMs, toMs: clampedToMs });
      }
    }
    cursorDate = cursorDate.plus({ days: 1 });
  }

  const mergedWorkingRanges = mergeInstantRanges(workingRanges);
  const busyRanges = mergeInstantRanges(
    input.busyIntervals
      .map((busyInterval) => ({
        fromMs: Math.max(busyInterval.startsAt.getTime(), rangeStartMs),
        toMs: Math.min(busyInterval.endsAt.getTime(), rangeEndMs),
      }))
      .filter(
        (busyRange) => Number.isFinite(busyRange.fromMs) && busyRange.toMs > busyRange.fromMs,
      ),
  );

  const freeIntervals: FreeInterval[] = [];
  let busyIndex = 0;
  for (const workingRange of mergedWorkingRanges) {
    while (
      busyIndex < busyRanges.length &&
      (busyRanges[busyIndex]?.toMs ?? 0) <= workingRange.fromMs
    ) {
      busyIndex += 1;
    }
    let freeCursorMs = workingRange.fromMs;
    for (let index = busyIndex; index < busyRanges.length; index += 1) {
      const busyRange = busyRanges[index];
      if (busyRange === undefined || busyRange.fromMs >= workingRange.toMs) {
        break;
      }
      if (busyRange.toMs <= freeCursorMs) {
        continue;
      }
      if (busyRange.fromMs > freeCursorMs) {
        freeIntervals.push({
          from: new Date(freeCursorMs),
          to: new Date(busyRange.fromMs),
        });
      }
      freeCursorMs = Math.max(freeCursorMs, busyRange.toMs);
      if (freeCursorMs >= workingRange.toMs) {
        break;
      }
    }
    if (freeCursorMs < workingRange.toMs) {
      freeIntervals.push({
        from: new Date(freeCursorMs),
        to: new Date(workingRange.toMs),
      });
    }
  }

  return freeIntervals;
}

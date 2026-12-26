import type { HallSchedule, HallScheduleDay, ValidationIssue } from '@booking/contracts';
import { DateTime } from 'luxon';
import { DomainError } from '../../../common/errors/domain-error';
import { businessTimeToUtc, toBusinessDateTime } from '../../../common/time/time';

const MINUTES_PER_DAY = 1440;
const MAX_DAYS_A_BOOKING_MAY_SPAN = 370;

/**
 * Working interval of a single local calendar day in the business timezone.
 *
 * @remarks `startsAt`/`endsAt` are absolute UTC instants; the interval is half-open `[startsAt, endsAt)`. See {@link http://localhost:3002/docs/features/schedule#model | Schedule model}.
 */
export interface WorkingInterval {
  readonly localDate: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

function isMinuteInDayRange(minuteOfDay: number): boolean {
  return Number.isInteger(minuteOfDay) && minuteOfDay >= 0 && minuteOfDay <= MINUTES_PER_DAY;
}

/**
 * Validates a weekly hall schedule and returns all issues found.
 *
 * @param hallSchedule - Weekly schedule with days 1–7.
 * @returns Validation issues with dotted paths; an empty array means the schedule is valid.
 * @remarks Checks 7 distinct ISO weekdays, minute bounds `0..1440` and `opensAtMinute < closesAtMinute` for working days. See {@link http://localhost:3002/docs/features/schedule#validation | Schedule validation}.
 */
export function getScheduleValidationIssues(hallSchedule: HallSchedule): ValidationIssue[] {
  const validationIssues: ValidationIssue[] = [];
  const seenWeekdays = new Set<number>();

  if (hallSchedule.days.length !== 7) {
    validationIssues.push({
      path: 'days',
      message: 'Schedule must contain exactly 7 days',
    });
  }

  hallSchedule.days.forEach((scheduleDay, dayIndex) => {
    const dayPath = `days.${dayIndex}`;
    if (
      !Number.isInteger(scheduleDay.dayOfWeek) ||
      scheduleDay.dayOfWeek < 1 ||
      scheduleDay.dayOfWeek > 7
    ) {
      validationIssues.push({
        path: `${dayPath}.dayOfWeek`,
        message: 'dayOfWeek must be between 1 and 7',
      });
    } else if (seenWeekdays.has(scheduleDay.dayOfWeek)) {
      validationIssues.push({
        path: `${dayPath}.dayOfWeek`,
        message: `Day ${scheduleDay.dayOfWeek} is listed more than once`,
      });
    } else {
      seenWeekdays.add(scheduleDay.dayOfWeek);
    }

    const hasValidMinutes =
      isMinuteInDayRange(scheduleDay.opensAtMinute) &&
      isMinuteInDayRange(scheduleDay.closesAtMinute);
    if (!hasValidMinutes) {
      validationIssues.push({
        path: dayPath,
        message: 'Working hours must be between 00:00 and 24:00',
      });
      return;
    }

    if (scheduleDay.isWorking && scheduleDay.opensAtMinute >= scheduleDay.closesAtMinute) {
      validationIssues.push({
        path: `${dayPath}.closesAtMinute`,
        message: 'closesAtMinute must be greater than opensAtMinute for a working day',
      });
    }
  });

  if (hallSchedule.days.length === 7 && seenWeekdays.size < 7) {
    validationIssues.push({
      path: 'days',
      message: 'Schedule must contain each day of week exactly once',
    });
  }

  return validationIssues;
}

/**
 * Throws `SCHEDULE_INVALID` when the weekly schedule fails domain validation.
 *
 * @param hallSchedule - Weekly schedule with days 1–7.
 * @throws {DomainError} `SCHEDULE_INVALID` (422) with `details` as `ValidationIssue[]`.
 * @remarks Service-level guard in addition to `hallScheduleSchema` validated by the request pipe. See {@link http://localhost:3002/docs/features/schedule#validation | Schedule validation}.
 */
export function assertValidHallSchedule(hallSchedule: HallSchedule): void {
  const validationIssues = getScheduleValidationIssues(hallSchedule);
  if (validationIssues.length > 0) {
    throw new DomainError('SCHEDULE_INVALID', 'Hall schedule is invalid', validationIssues);
  }
}

/**
 * Resolves the working intervals of a hall for one local calendar date in the business timezone.
 *
 * @param scheduleDays - Weekly schedule days of the hall.
 * @param localDate - Local calendar date in `YYYY-MM-DD` format in the business timezone.
 * @param businessTimeZone - IANA timezone of the business, for example `Europe/Moscow`.
 * @returns Zero intervals for a closed day or an empty array; one half-open interval `[startsAt, endsAt)` for a working day.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the date, timezone or minute bounds are invalid.
 * @remarks A non-working day ignores `opensAtMinute`/`closesAtMinute`; an inverted interval yields no intervals. See {@link http://localhost:3002/docs/features/schedule#algorithm | Schedule algorithm}.
 */
export function getWorkingIntervalsForDate(
  scheduleDays: readonly HallScheduleDay[],
  localDate: string,
  businessTimeZone: string,
): WorkingInterval[] {
  const localDateTime = DateTime.fromISO(localDate, { zone: businessTimeZone });
  if (!localDateTime.isValid || localDateTime.toISODate() !== localDate) {
    throw new DomainError('INVALID_TIME_RANGE', `Invalid local date: ${localDate}`);
  }

  const scheduleDay = scheduleDays.find(
    (candidateDay) => candidateDay.dayOfWeek === localDateTime.weekday,
  );
  if (scheduleDay === undefined || !scheduleDay.isWorking) {
    return [];
  }
  if (
    !isMinuteInDayRange(scheduleDay.opensAtMinute) ||
    !isMinuteInDayRange(scheduleDay.closesAtMinute) ||
    scheduleDay.opensAtMinute >= scheduleDay.closesAtMinute
  ) {
    return [];
  }

  const startsAt = businessTimeToUtc(localDate, scheduleDay.opensAtMinute, businessTimeZone);
  const endsAt = businessTimeToUtc(localDate, scheduleDay.closesAtMinute, businessTimeZone);
  if (startsAt.getTime() >= endsAt.getTime()) {
    return [];
  }
  return [{ localDate, startsAt, endsAt }];
}

/**
 * Checks whether a half-open interval `[startsAt, endsAt)` is completely covered by the hall working hours.
 *
 * @param scheduleDays - Weekly schedule days of the hall.
 * @param bookingStartsAt - Inclusive start instant of the interval.
 * @param bookingEndsAt - Exclusive end instant of the interval.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `true` when every moment of the interval belongs to a working interval of its local date.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the instants or timezone are invalid.
 * @remarks An interval ending exactly at `closesAt` is allowed; starting at `opensAt` is allowed. Consecutive working days may cover an interval across midnight when one day closes at 24:00 and the next opens at 00:00. See {@link http://localhost:3002/docs/features/schedule#algorithm | Schedule algorithm}.
 */
export function isIntervalWithinWorkingHours(
  scheduleDays: readonly HallScheduleDay[],
  bookingStartsAt: Date,
  bookingEndsAt: Date,
  businessTimeZone: string,
): boolean {
  const bookingStartMs = bookingStartsAt.getTime();
  const bookingEndMs = bookingEndsAt.getTime();
  if (bookingStartMs >= bookingEndMs) {
    return false;
  }

  const startDate = toBusinessDateTime(bookingStartsAt, businessTimeZone).toISODate();
  // The interval is half-open, so its last touched local date is the date of endsAt minus one millisecond.
  const lastTouchedDate = toBusinessDateTime(bookingEndsAt, businessTimeZone)
    .minus({ milliseconds: 1 })
    .toISODate();
  if (startDate === null || lastTouchedDate === null) {
    return false;
  }

  let cursorDate = DateTime.fromISO(startDate, { zone: businessTimeZone });
  const finalDate = DateTime.fromISO(lastTouchedDate, { zone: businessTimeZone });
  let coveredUntilMs = bookingStartMs;

  for (let dayOffset = 0; dayOffset < MAX_DAYS_A_BOOKING_MAY_SPAN; dayOffset += 1) {
    if (cursorDate.toMillis() > finalDate.toMillis()) {
      return coveredUntilMs >= bookingEndMs;
    }
    const localDate = cursorDate.toISODate();
    if (localDate === null) {
      return false;
    }

    const workingIntervals = getWorkingIntervalsForDate(scheduleDays, localDate, businessTimeZone);
    for (const workingInterval of workingIntervals) {
      const intervalStartMs = workingInterval.startsAt.getTime();
      const intervalEndMs = workingInterval.endsAt.getTime();
      if (intervalEndMs <= coveredUntilMs) {
        continue;
      }
      if (intervalStartMs > coveredUntilMs) {
        return false;
      }
      coveredUntilMs = intervalEndMs;
      if (coveredUntilMs >= bookingEndMs) {
        return true;
      }
    }

    cursorDate = cursorDate.plus({ days: 1 });
  }

  return false;
}

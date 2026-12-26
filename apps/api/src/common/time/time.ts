import { DateTime } from 'luxon';
import { DomainError } from '../errors/domain-error';

function assertValidDateTime(dateTime: DateTime, inputDescription: string): DateTime {
  if (!dateTime.isValid) {
    throw new DomainError(
      'INVALID_TIME_RANGE',
      `Invalid time value: ${inputDescription} (${dateTime.invalidReason ?? 'unknown reason'})`,
    );
  }
  return dateTime;
}

/**
 * Converts an instant (JS `Date` or ISO-8601 string with `Z` or numeric offset) into a Luxon
 * `DateTime` in the business IANA timezone.
 *
 * @param instant - UTC `Date` or ISO-8601 timestamp string.
 * @param businessTimeZone - IANA timezone of the business, for example `Europe/Moscow`.
 * @returns Luxon DateTime in the business timezone.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the instant or timezone is invalid.
 * @remarks All schedule and pricing math is done in the business timezone; storage stays UTC. See {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export function toBusinessDateTime(instant: Date | string, businessTimeZone: string): DateTime {
  const parsedDateTime =
    typeof instant === 'string'
      ? DateTime.fromISO(instant, { setZone: true })
      : DateTime.fromJSDate(instant, { zone: 'utc' });

  return assertValidDateTime(parsedDateTime.setZone(businessTimeZone), String(instant));
}

/**
 * Returns the ISO weekday of an instant in the business timezone.
 *
 * @param instant - UTC `Date` or ISO-8601 timestamp string.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns ISO weekday: 1 = Monday … 7 = Sunday.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the instant or timezone is invalid.
 * @remarks See {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export function getIsoWeekday(instant: Date | string, businessTimeZone: string): number {
  return toBusinessDateTime(instant, businessTimeZone).weekday;
}

/**
 * Returns how many minutes have passed since local midnight at the instant, in the business timezone.
 *
 * @param instant - UTC `Date` or ISO-8601 timestamp string.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Minute of day in the range `0..1439`.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the instant or timezone is invalid.
 * @remarks See {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export function getMinuteOfDay(instant: Date | string, businessTimeZone: string): number {
  const businessDateTime = toBusinessDateTime(instant, businessTimeZone);
  return businessDateTime.hour * 60 + businessDateTime.minute;
}

/**
 * Converts a local calendar date and minute of day in the business timezone into the UTC instant.
 *
 * @param localDate - Calendar date in `YYYY-MM-DD` format in the business timezone.
 * @param minuteOfDay - Minute of day, `0` is 00:00 and `1440` is 24:00 of the same local day.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns UTC `Date` corresponding to the local wall-clock time.
 * @throws {DomainError} `INVALID_TIME_RANGE` when the date, minute or timezone is invalid.
 * @remarks The result is a wall-clock time in the business timezone, so DST transition days map to the real local offset (nonexistent local times shift forward, as Luxon does). See {@link http://localhost:3002/docs/adr/002-time-handling | Time handling}.
 */
export function businessTimeToUtc(
  localDate: string,
  minuteOfDay: number,
  businessTimeZone: string,
): Date {
  const localDayStart = assertValidDateTime(
    DateTime.fromISO(localDate, { zone: businessTimeZone }),
    `${localDate} ${businessTimeZone}`,
  ).startOf('day');

  if (!Number.isInteger(minuteOfDay) || minuteOfDay < 0 || minuteOfDay > 1440) {
    throw new DomainError('INVALID_TIME_RANGE', `Invalid minute of day: ${minuteOfDay}`);
  }

  if (minuteOfDay === 1440) {
    return localDayStart.plus({ days: 1 }).toUTC().toJSDate();
  }

  const localDateTime = assertValidDateTime(
    localDayStart.set({
      hour: Math.floor(minuteOfDay / 60),
      minute: minuteOfDay % 60,
      second: 0,
      millisecond: 0,
    }),
    `${localDate} ${businessTimeZone} minute ${minuteOfDay}`,
  );

  return localDateTime.toUTC().toJSDate();
}

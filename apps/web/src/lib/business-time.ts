import { DateTime } from 'luxon';

const MINUTES_PER_DAY = 1440;

/**
 * Returns today's calendar date (`YYYY-MM-DD`) in the business timezone.
 *
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Local date string for initializing the pricing calculator.
 * @remarks Time math for the admin UI uses Luxon with the business timezone, mirroring the API. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function getTodayDateInTimeZone(businessTimeZone: string): string {
  return DateTime.now().setZone(businessTimeZone).toISODate() ?? '';
}

/**
 * Checks that a `YYYY-MM-DD` string is a real calendar date in the business timezone.
 *
 * @param localDate - Date input value.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `true` when Luxon parses the date without overflow.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function isValidLocalDate(localDate: string, businessTimeZone: string): boolean {
  const parsedDate = DateTime.fromISO(localDate, { zone: businessTimeZone });
  return parsedDate.isValid && parsedDate.toISODate() === localDate;
}

/**
 * Converts a local calendar date and minute of day in the business timezone into a UTC ISO interval.
 *
 * @param localDate - Date in `YYYY-MM-DD` format in the business timezone.
 * @param startsAtMinute - Start minute from local midnight (`0..1439`).
 * @param durationMinutes - Duration in positive whole minutes.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `{ startsAt, endsAt }` ISO strings with `Z`, or `null` when the inputs are invalid.
 * @remarks Used by the pricing calculator to call the admin quote endpoint. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function buildUtcIntervalFromLocalInput(
  localDate: string,
  startsAtMinute: number,
  durationMinutes: number,
  businessTimeZone: string,
): { startsAt: string; endsAt: string } | null {
  if (
    !Number.isInteger(startsAtMinute) ||
    startsAtMinute < 0 ||
    startsAtMinute >= MINUTES_PER_DAY ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return null;
  }
  const localDayStart = DateTime.fromISO(localDate, { zone: businessTimeZone }).startOf('day');
  if (!localDayStart.isValid || localDayStart.toISODate() !== localDate) {
    return null;
  }
  const startsAt = localDayStart.plus({ minutes: startsAtMinute });
  const endsAt = startsAt.plus({ minutes: durationMinutes });
  const startsAtIso = startsAt.toUTC().toISO();
  const endsAtIso = endsAt.toUTC().toISO();
  if (startsAtIso === null || endsAtIso === null) {
    return null;
  }
  return { startsAt: startsAtIso, endsAt: endsAtIso };
}

/**
 * Formats a UTC ISO instant as local time `HH:MM` in the business timezone.
 *
 * @param isoInstant - ISO-8601 timestamp.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Local `HH:MM` label.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function formatLocalTimeInTimeZone(isoInstant: string, businessTimeZone: string): string {
  const localDateTime = DateTime.fromISO(isoInstant, { setZone: true }).setZone(businessTimeZone);
  if (!localDateTime.isValid) {
    return isoInstant;
  }
  return localDateTime.toFormat('HH:mm');
}

/**
 * Formats a UTC ISO interval as a short local label, for example `28.12 13:00–14:00` or `28.12 23:00–29.12 00:00`.
 *
 * @param fromIso - Inclusive start instant.
 * @param toIso - Exclusive end instant.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Local date/time range label for the quote breakdown.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function formatLocalIntervalInTimeZone(
  fromIso: string,
  toIso: string,
  businessTimeZone: string,
): string {
  const fromLocal = DateTime.fromISO(fromIso, { setZone: true }).setZone(businessTimeZone);
  const toLocal = DateTime.fromISO(toIso, { setZone: true }).setZone(businessTimeZone);
  if (!fromLocal.isValid || !toLocal.isValid) {
    return `${fromIso}–${toIso}`;
  }
  if (fromLocal.hasSame(toLocal, 'day')) {
    return `${fromLocal.toFormat('dd.MM')} ${fromLocal.toFormat('HH:mm')}–${toLocal.toFormat('HH:mm')}`;
  }
  return `${fromLocal.toFormat('dd.MM')} ${fromLocal.toFormat('HH:mm')}–${toLocal.toFormat('dd.MM')} ${toLocal.toFormat('HH:mm')}`;
}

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

/**
 * Adds calendar days to a local `YYYY-MM-DD` date in the business timezone.
 *
 * @param localDate - Source local date.
 * @param dayOffset - Number of days to add (may be negative).
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Resulting local date or `null` when the input date is invalid.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#navigation | Calendar navigation}.
 */
export function addLocalDays(
  localDate: string,
  dayOffset: number,
  businessTimeZone: string,
): string | null {
  const dateTime = DateTime.fromISO(localDate, { zone: businessTimeZone }).plus({
    days: dayOffset,
  });
  return dateTime.isValid ? dateTime.toISODate() : null;
}

/**
 * Returns the UTC ISO interval of one local calendar day `[00:00, next 00:00)` in the business timezone.
 *
 * @param localDate - Local date in `YYYY-MM-DD` format.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `{ from, to }` UTC ISO strings or `null` when the date is invalid.
 * @remarks Used for calendar day ranges and booking clipping. See {@link http://localhost:3002/docs/features/admin-calendar#navigation | Calendar navigation}.
 */
export function getLocalDayRangeUtc(
  localDate: string,
  businessTimeZone: string,
): { readonly from: string; readonly to: string } | null {
  const dayStart = DateTime.fromISO(localDate, { zone: businessTimeZone }).startOf('day');
  if (!dayStart.isValid || dayStart.toISODate() !== localDate) {
    return null;
  }
  const fromIso = dayStart.toUTC().toISO();
  const toIso = dayStart.plus({ days: 1 }).toUTC().toISO();
  if (fromIso === null || toIso === null) {
    return null;
  }
  return { from: fromIso, to: toIso };
}

/**
 * Lists the 7 local dates of the ISO week (Monday → Sunday) containing the anchor date.
 *
 * @param anchorLocalDate - Any local date of the week in `YYYY-MM-DD` format.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Seven local dates Monday → Sunday, or an empty array for an invalid date.
 * @remarks Weeks start on Monday (ISO weekday 1). See {@link http://localhost:3002/docs/features/admin-calendar#navigation | Calendar navigation}.
 */
export function getWeekLocalDates(anchorLocalDate: string, businessTimeZone: string): string[] {
  const anchorDateTime = DateTime.fromISO(anchorLocalDate, { zone: businessTimeZone }).startOf(
    'day',
  );
  if (!anchorDateTime.isValid) {
    return [];
  }
  const monday = anchorDateTime.minus({ days: anchorDateTime.weekday - 1 });
  return [0, 1, 2, 3, 4, 5, 6].map(
    (dayOffset) => monday.plus({ days: dayOffset }).toISODate() ?? '',
  );
}

/**
 * Returns the UTC ISO range of the ISO week containing the anchor date and the 7 local dates.
 *
 * @param anchorLocalDate - Any local date of the week.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns `{ from, to, dates }` where `[from, to)` covers Monday 00:00 → next Monday 00:00 local time.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#navigation | Calendar navigation}.
 */
export function getWeekRangeUtc(
  anchorLocalDate: string,
  businessTimeZone: string,
): { readonly from: string; readonly to: string; readonly dates: string[] } | null {
  const dates = getWeekLocalDates(anchorLocalDate, businessTimeZone);
  const firstDate = dates[0];
  if (firstDate === undefined || firstDate === '') {
    return null;
  }
  const weekStart = DateTime.fromISO(firstDate, { zone: businessTimeZone }).startOf('day');
  if (!weekStart.isValid) {
    return null;
  }
  const fromIso = weekStart.toUTC().toISO();
  const toIso = weekStart.plus({ days: 7 }).toUTC().toISO();
  if (fromIso === null || toIso === null) {
    return null;
  }
  return { from: fromIso, to: toIso, dates };
}

/**
 * Extracts the local calendar date (`YYYY-MM-DD`) of an ISO instant in the business timezone.
 *
 * @param isoInstant - ISO-8601 timestamp.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Local date string or an empty string for an invalid instant.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#grid | Calendar grid}.
 */
export function getLocalDateInTimeZone(isoInstant: string, businessTimeZone: string): string {
  return (
    DateTime.fromISO(isoInstant, { setZone: true }).setZone(businessTimeZone).toISODate() ?? ''
  );
}

/**
 * Returns minutes elapsed since local midnight in the business timezone.
 *
 * @param isoInstant - ISO-8601 timestamp.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Minute of day (`0..1439`) or `0` for an invalid instant.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#grid | Calendar grid}.
 */
export function getLocalMinuteOfDay(isoInstant: string, businessTimeZone: string): number {
  const localDateTime = DateTime.fromISO(isoInstant, { setZone: true }).setZone(businessTimeZone);
  if (!localDateTime.isValid) {
    return 0;
  }
  return localDateTime.hour * 60 + localDateTime.minute;
}

/**
 * Returns the ISO weekday (`1` = Monday … `7` = Sunday) of a local calendar date.
 *
 * @param localDate - Local date in `YYYY-MM-DD` format.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns ISO weekday or `0` for an invalid date.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#grid | Calendar grid}.
 */
export function getLocalWeekday(localDate: string, businessTimeZone: string): number {
  const dateTime = DateTime.fromISO(localDate, { zone: businessTimeZone });
  return dateTime.isValid ? dateTime.weekday : 0;
}

/**
 * Formats a local date as a long Russian label, for example `28 декабря 2026 г., понедельник`.
 *
 * @param localDate - Local date in `YYYY-MM-DD` format.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Human-readable period label.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#navigation | Calendar navigation}.
 */
export function formatLocalDateLong(localDate: string, businessTimeZone: string): string {
  const dateTime = DateTime.fromISO(localDate, { zone: businessTimeZone }).setLocale('ru');
  return dateTime.isValid ? dateTime.toFormat('d MMMM yyyy, cccc') : localDate;
}

/**
 * Formats a local date as a short Russian label for calendar headers, for example `Пн 28.12`.
 *
 * @param localDate - Local date in `YYYY-MM-DD` format.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Short weekday and `dd.MM` label.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#grid | Calendar grid}.
 */
export function formatCalendarDayTitle(localDate: string, businessTimeZone: string): string {
  const dateTime = DateTime.fromISO(localDate, { zone: businessTimeZone }).setLocale('ru');
  if (!dateTime.isValid) {
    return localDate;
  }
  return `${dateTime.toFormat('ccc')} ${dateTime.toFormat('dd.MM')}`;
}

/**
 * Formats the 7 local dates of a week as a compact period label, for example `28 дек. – 3 янв. 2027 г.`.
 *
 * @param weekDates - Seven local dates Monday → Sunday.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Short period label for the week view toolbar.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#navigation | Calendar navigation}.
 */
export function formatWeekRangeLabel(
  weekDates: readonly string[],
  businessTimeZone: string,
): string {
  const firstDate = weekDates[0];
  const lastDate = weekDates[weekDates.length - 1];
  if (firstDate === undefined || lastDate === undefined) {
    return '';
  }
  const firstDateTime = DateTime.fromISO(firstDate, { zone: businessTimeZone }).setLocale('ru');
  const lastDateTime = DateTime.fromISO(lastDate, { zone: businessTimeZone }).setLocale('ru');
  if (!firstDateTime.isValid || !lastDateTime.isValid) {
    return `${firstDate} – ${lastDate}`;
  }
  return `${firstDateTime.toFormat('d MMM')} – ${lastDateTime.toFormat('d MMM yyyy')}`;
}

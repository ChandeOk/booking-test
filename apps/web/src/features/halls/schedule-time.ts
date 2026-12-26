/**
 * Russian weekday names keyed by ISO day of week (1 = Monday … 7 = Sunday).
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule#model | Schedule model}.
 */
export const WEEKDAY_NAMES: Readonly<Record<number, string>> = {
  1: 'Понедельник',
  2: 'Вторник',
  3: 'Среда',
  4: 'Четверг',
  5: 'Пятница',
  6: 'Суббота',
  7: 'Воскресенье',
};

const MINUTES_PER_HOUR = 60;
const MAX_MINUTE_OF_DAY = 1440;

/**
 * Formats a minute of day as `HH:MM`; `1440` is rendered as `24:00`.
 *
 * @param minuteOfDay - Minutes from local midnight in the business timezone (`0..1440`).
 * @returns Zero-padded `HH:MM` string.
 * @remarks See {@link http://localhost:3002/docs/features/schedule#model | Schedule model}.
 */
export function formatMinuteOfDay(minuteOfDay: number): string {
  const hours = Math.floor(minuteOfDay / MINUTES_PER_HOUR);
  const minutes = minuteOfDay % MINUTES_PER_HOUR;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Parses a `HH:MM` time input into minutes from midnight.
 *
 * @param rawTime - User input such as `10:00`, `9:30` or `24:00`.
 * @returns Minute of day (`0..1440`) or `null` when the input is not a valid time.
 * @remarks Used by the schedule editor; see {@link http://localhost:3002/docs/features/schedule#validation | Schedule validation}.
 */
export function parseTimeOfDay(rawTime: string): number | null {
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(rawTime.trim());
  if (timeMatch === null) {
    return null;
  }
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) {
    return null;
  }
  const minuteOfDay = hours * MINUTES_PER_HOUR + minutes;
  if (minuteOfDay < 0 || minuteOfDay > MAX_MINUTE_OF_DAY) {
    return null;
  }
  return minuteOfDay;
}

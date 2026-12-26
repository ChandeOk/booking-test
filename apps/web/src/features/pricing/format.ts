import type { UncoveredPricingInterval } from '@booking/contracts';
import { formatMinuteOfDay, WEEKDAY_NAMES } from '../halls/schedule-time';

/**
 * Formats a duration threshold of a pricing rule for the admin UI.
 *
 * @param durationFromMinutes - Threshold in minutes (`0` means any booking duration).
 * @returns Human-readable Russian label such as `для любой длительности`, `от 30 мин`, `от 3 ч` or `от 1 ч 30 мин`.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export function formatDurationThreshold(durationFromMinutes: number): string {
  if (durationFromMinutes === 0) {
    return 'для любой длительности';
  }
  const hours = Math.floor(durationFromMinutes / 60);
  const minutes = durationFromMinutes % 60;
  if (hours === 0) {
    return `от ${minutes} мин`;
  }
  if (minutes === 0) {
    return `от ${hours} ч`;
  }
  return `от ${hours} ч ${minutes} мин`;
}

/**
 * Groups uncovered pricing intervals by weekday into a compact Russian warning text.
 *
 * @param uncoveredIntervals - Result of `getUncoveredPricingIntervals`.
 * @returns Text like `Понедельник: 00:00–10:00, 22:00–24:00; Вторник: 00:00–10:00`.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#coverage | Pricing coverage}.
 */
export function describeUncoveredIntervals(
  uncoveredIntervals: readonly UncoveredPricingInterval[],
): string {
  const rangesByDay = new Map<number, string[]>();
  for (const uncoveredInterval of uncoveredIntervals) {
    const ranges = rangesByDay.get(uncoveredInterval.dayOfWeek) ?? [];
    ranges.push(
      `${formatMinuteOfDay(uncoveredInterval.startsAtMinute)}–${formatMinuteOfDay(
        uncoveredInterval.endsAtMinute,
      )}`,
    );
    rangesByDay.set(uncoveredInterval.dayOfWeek, ranges);
  }

  return [...rangesByDay.entries()]
    .sort(([leftDay], [rightDay]) => leftDay - rightDay)
    .map(
      ([dayOfWeek, ranges]) =>
        `${WEEKDAY_NAMES[dayOfWeek] ?? `День ${dayOfWeek}`}: ${ranges.join(', ')}`,
    )
    .join('; ');
}

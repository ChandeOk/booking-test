import type { Booking, BookingSource, BookingStatus } from '@booking/contracts';

/**
 * Duration options offered by the booking create/reschedule dialog.
 *
 * @remarks Values are minutes as strings for the UI SDK Select; all are multiples of 30 minutes inside the 30–1440 limit. See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export const BOOKING_DURATION_OPTIONS: readonly {
  readonly value: string;
  readonly label: string;
}[] = [
  { value: '30', label: '30 минут' },
  { value: '60', label: '1 час' },
  { value: '90', label: '1,5 часа' },
  { value: '120', label: '2 часа' },
  { value: '150', label: '2,5 часа' },
  { value: '180', label: '3 часа' },
  { value: '240', label: '4 часа' },
  { value: '300', label: '5 часов' },
  { value: '360', label: '6 часов' },
  { value: '480', label: '8 часов' },
  { value: '720', label: '12 часов' },
  { value: '1440', label: '24 часа' },
];

/**
 * Russian labels of booking statuses.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#statuses | Booking statuses}.
 */
export const BOOKING_STATUS_LABELS: Readonly<Record<BookingStatus, string>> = {
  confirmed: 'Подтверждена',
  completed: 'Завершена',
  cancelled: 'Отменена',
  no_show: 'Не пришёл',
};

/**
 * Russian labels of booking sources.
 *
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#card | Booking card}.
 */
export const BOOKING_SOURCE_LABELS: Readonly<Record<BookingSource, string>> = {
  admin: 'Админ',
  public: 'Клиент',
  external: 'Интеграция',
};

/**
 * Returns the duration of a booking in whole minutes.
 *
 * @param booking - Booking with `startsAt` and `endsAt` ISO timestamps.
 * @returns Duration in minutes (at least 0).
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export function getBookingDurationMinutes(booking: Pick<Booking, 'startsAt' | 'endsAt'>): number {
  const durationMs = new Date(booking.endsAt).getTime() - new Date(booking.startsAt).getTime();
  return Math.max(0, Math.round(durationMs / 60_000));
}

/**
 * Formats a duration in minutes as a short Russian label: `30 мин`, `1 ч`, `1 ч 30 мин`.
 *
 * @param durationMinutes - Non-negative duration in minutes.
 * @returns Compact human-readable duration.
 * @remarks See {@link http://localhost:3002/docs/features/admin-calendar#dialogs | Booking dialogs}.
 */
export function formatDurationLabel(durationMinutes: number): string {
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  if (hours === 0) {
    return `${minutes} мин`;
  }
  if (minutes === 0) {
    return `${hours} ч`;
  }
  return `${hours} ч ${minutes} мин`;
}

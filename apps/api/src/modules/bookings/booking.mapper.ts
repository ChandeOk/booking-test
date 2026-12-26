import type { Booking } from '@booking/contracts';
import type { BookingRow } from '../../database/schema';

/**
 * Maps a booking row to the API entity with ISO timestamps.
 *
 * @param bookingRow - Row of the `bookings` table.
 * @returns Booking entity returned by the admin API, client API and webhook envelopes.
 * @remarks Shared by `BookingsService`, `BookingsRepository` (webhook outbox) and incoming integrations. See {@link http://localhost:3002/docs/features/booking-rules#model | Booking model}.
 */
export function mapBookingRow(bookingRow: BookingRow): Booking {
  return {
    id: bookingRow.id,
    businessId: bookingRow.businessId,
    hallId: bookingRow.hallId,
    clientUserId: bookingRow.clientUserId,
    clientName: bookingRow.clientName,
    clientPhone: bookingRow.clientPhone,
    createdByUserId: bookingRow.createdByUserId,
    startsAt: bookingRow.startsAt.toISOString(),
    endsAt: bookingRow.endsAt.toISOString(),
    status: bookingRow.status,
    source: bookingRow.source,
    baseAmount: bookingRow.baseAmount,
    discountAmount: bookingRow.discountAmount,
    totalAmount: bookingRow.totalAmount,
    promoCodeId: bookingRow.promoCodeId,
    version: bookingRow.version,
    cancelledAt: bookingRow.cancelledAt === null ? null : bookingRow.cancelledAt.toISOString(),
    createdAt: bookingRow.createdAt.toISOString(),
    updatedAt: bookingRow.updatedAt.toISOString(),
  };
}

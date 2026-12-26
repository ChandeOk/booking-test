import {
  type AvailabilityQuery,
  type AvailabilityResponse,
  type Booking,
  type BookingsListQuery,
  type CancelBookingInput,
  type CreateAdminBookingInput,
  type RescheduleBookingInput,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import type { BookingRow } from '../../database/schema';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { HallsRepository } from '../halls/halls.repository';
import { HallsService, mapScheduleRows } from '../halls/halls.service';
import { PricingService } from '../pricing/pricing.service';
import { BookingsRepository } from './bookings.repository';
import { type BusyInterval, calculateAvailableSlots } from './domain/availability';
import { findConflictingBooking } from './domain/conflicts';
import { assertBookingIsConfirmed } from './domain/status';

/**
 * Maps a booking row to the API entity with ISO timestamps.
 *
 * @param bookingRow - Row of the `bookings` table.
 * @returns Booking entity returned by the admin API.
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#model | Booking model}.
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

/**
 * Admin booking use cases: calendar list, creation, reschedule, cancellation and availability.
 *
 * @remarks Price and interval checks reuse `PricingService.quoteForAdmin` (duration 30–1440 minutes, working hours,
 * pricing coverage); overlaps are checked against confirmed bookings of the same hall before saving and are backed
 * by the database exclusion constraint `bookings_hall_no_overlap`. Every mutation writes a `booking_events` row in
 * the same transaction with `actorType: 'admin'`. `promoCode` is ignored until stage 8 (`discountAmount = 0`).
 * See {@link http://localhost:3002/docs/features/booking-rules | Booking rules}.
 */
@Injectable()
export class BookingsService {
  constructor(
    private readonly bookingsRepository: BookingsRepository,
    private readonly pricingService: PricingService,
    private readonly hallsService: HallsService,
    private readonly hallsRepository: HallsRepository,
    private readonly businessesRepository: BusinessesRepository,
  ) {}

  /**
   * Lists bookings of the business intersecting the range `[from, to)`, optionally filtered by hall.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingsQuery - Validated `bookingsListQuerySchema` query `{ from, to, hallId? }`.
   * @returns Bookings of all statuses ordered by start instant; straddling bookings are included.
   * @throws {DomainError} `HALL_NOT_FOUND` when `hallId` does not belong to the business.
   * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
   */
  async listBookings(
    tenantScope: TenantScope,
    bookingsQuery: BookingsListQuery,
  ): Promise<Booking[]> {
    if (bookingsQuery.hallId !== undefined) {
      await this.hallsService.getHall(tenantScope, bookingsQuery.hallId);
    }
    const bookingRows = await this.bookingsRepository.listByBusinessInRange(
      tenantScope.businessId,
      {
        from: new Date(bookingsQuery.from),
        to: new Date(bookingsQuery.to),
        hallId: bookingsQuery.hallId,
      },
    );
    return bookingRows.map(mapBookingRow);
  }

  /**
   * Creates a confirmed admin booking with the price calculated by the pricing engine.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingInput - Validated `createAdminBookingSchema` body.
   * @returns Created booking entity (`status: 'confirmed'`, `source: 'admin'`, `clientUserId: null`).
   * @throws {DomainError} `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`, `BOOKING_SLOT_TAKEN` (409) or `VALIDATION_FAILED` from the pricing quote.
   * @remarks `clientPhone` is the normalized `+7XXXXXXXXXX` phone. `promoCode` is ignored until stage 8. The booking and a `created` audit event are written in one transaction. See {@link http://localhost:3002/docs/features/booking-rules#create | Create booking}.
   */
  async createBooking(
    tenantScope: TenantScope,
    bookingInput: CreateAdminBookingInput,
  ): Promise<Booking> {
    const quoteResponse = await this.pricingService.quoteForAdmin(tenantScope, {
      hallId: bookingInput.hallId,
      startsAt: bookingInput.startsAt,
      endsAt: bookingInput.endsAt,
    });
    const startsAt = new Date(bookingInput.startsAt);
    const endsAt = new Date(bookingInput.endsAt);

    const overlappingBookings = await this.bookingsRepository.findConfirmedOverlapping(
      bookingInput.hallId,
      startsAt,
      endsAt,
    );
    const conflictingBooking = findConflictingBooking(
      { hallId: bookingInput.hallId, startsAt, endsAt },
      overlappingBookings,
    );
    if (conflictingBooking !== undefined) {
      throw new DomainError('BOOKING_SLOT_TAKEN', 'Booking slot is already taken', {
        conflictingBookingId: conflictingBooking.id,
      });
    }

    const createdBooking = await this.bookingsRepository.createWithEvent(
      {
        businessId: tenantScope.businessId,
        hallId: bookingInput.hallId,
        clientUserId: null,
        clientName: bookingInput.clientName,
        clientPhone: bookingInput.clientPhone,
        createdByUserId: tenantScope.userId,
        startsAt,
        endsAt,
        status: 'confirmed',
        source: 'admin',
        baseAmount: quoteResponse.baseAmount,
        discountAmount: quoteResponse.discountAmount,
        totalAmount: quoteResponse.totalAmount,
        promoCodeId: null,
      },
      {
        type: 'created',
        actorType: 'admin',
        actorUserId: tenantScope.userId,
        payload: {
          hallId: bookingInput.hallId,
          startsAt: bookingInput.startsAt,
          endsAt: bookingInput.endsAt,
          baseAmount: quoteResponse.baseAmount,
          discountAmount: quoteResponse.discountAmount,
          totalAmount: quoteResponse.totalAmount,
          source: 'admin',
        },
      },
    );
    return mapBookingRow(createdBooking);
  }

  /**
   * Reschedules a confirmed booking to a new interval and recalculates its price.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingId - Booking id from the route.
   * @param rescheduleInput - Validated `rescheduleBookingSchema` body `{ startsAt, endsAt }`.
   * @returns Updated booking entity with incremented `version`.
   * @throws {DomainError} `BOOKING_NOT_FOUND`, `INVALID_STATUS_TRANSITION` (409) for non-confirmed bookings, `BOOKING_SLOT_TAKEN` (409), `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`.
   * @remarks The booking may overlap its own previous slot (`excludeBookingId`); conflicts with other confirmed bookings of the hall are rejected. An `updated` audit event with previous and new intervals is written in the same transaction. See {@link http://localhost:3002/docs/features/booking-rules#reschedule | Reschedule}.
   */
  async rescheduleBooking(
    tenantScope: TenantScope,
    bookingId: string,
    rescheduleInput: RescheduleBookingInput,
  ): Promise<Booking> {
    const existingBooking = await this.findBookingRow(tenantScope, bookingId);
    assertBookingIsConfirmed(existingBooking.status, 'rescheduled');

    const quoteResponse = await this.pricingService.quoteForAdmin(tenantScope, {
      hallId: existingBooking.hallId,
      startsAt: rescheduleInput.startsAt,
      endsAt: rescheduleInput.endsAt,
    });
    const startsAt = new Date(rescheduleInput.startsAt);
    const endsAt = new Date(rescheduleInput.endsAt);

    const overlappingBookings = await this.bookingsRepository.findConfirmedOverlapping(
      existingBooking.hallId,
      startsAt,
      endsAt,
      existingBooking.id,
    );
    const conflictingBooking = findConflictingBooking(
      { hallId: existingBooking.hallId, startsAt, endsAt },
      overlappingBookings,
      { excludeBookingId: existingBooking.id },
    );
    if (conflictingBooking !== undefined) {
      throw new DomainError('BOOKING_SLOT_TAKEN', 'Booking slot is already taken', {
        conflictingBookingId: conflictingBooking.id,
      });
    }

    const updatedBooking = await this.bookingsRepository.rescheduleWithEvent(
      tenantScope.businessId,
      existingBooking.id,
      {
        startsAt,
        endsAt,
        baseAmount: quoteResponse.baseAmount,
        discountAmount: quoteResponse.discountAmount,
        totalAmount: quoteResponse.totalAmount,
      },
      {
        type: 'updated',
        actorType: 'admin',
        actorUserId: tenantScope.userId,
        payload: {
          previousStartsAt: existingBooking.startsAt.toISOString(),
          previousEndsAt: existingBooking.endsAt.toISOString(),
          startsAt: rescheduleInput.startsAt,
          endsAt: rescheduleInput.endsAt,
          previousTotalAmount: existingBooking.totalAmount,
          totalAmount: quoteResponse.totalAmount,
          baseAmount: quoteResponse.baseAmount,
        },
      },
    );
    if (updatedBooking === undefined) {
      throw new DomainError(
        'INVALID_STATUS_TRANSITION',
        'Only confirmed bookings can be rescheduled',
      );
    }
    return mapBookingRow(updatedBooking);
  }

  /**
   * Cancels a confirmed booking; the slot becomes free for other bookings immediately.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingId - Booking id from the route.
   * @param cancelInput - Validated `cancelBookingSchema` body with optional `reason`.
   * @returns Updated booking entity with `status: 'cancelled'` and `cancelledAt`.
   * @throws {DomainError} `BOOKING_NOT_FOUND`, `INVALID_STATUS_TRANSITION` (409) when the booking is not confirmed.
   * @remarks The booking row is kept for history; a `cancelled` audit event with the optional reason is written in the same transaction. See {@link http://localhost:3002/docs/features/booking-rules#cancel | Cancel}.
   */
  async cancelBooking(
    tenantScope: TenantScope,
    bookingId: string,
    cancelInput: CancelBookingInput,
  ): Promise<Booking> {
    const existingBooking = await this.findBookingRow(tenantScope, bookingId);
    assertBookingIsConfirmed(existingBooking.status, 'cancelled');

    const cancelledAt = new Date();
    const updatedBooking = await this.bookingsRepository.cancelWithEvent(
      tenantScope.businessId,
      existingBooking.id,
      cancelledAt,
      {
        type: 'cancelled',
        actorType: 'admin',
        actorUserId: tenantScope.userId,
        payload: {
          reason: cancelInput.reason ?? null,
          previousStatus: existingBooking.status,
          status: 'cancelled',
          cancelledAt: cancelledAt.toISOString(),
        },
      },
    );
    if (updatedBooking === undefined) {
      throw new DomainError(
        'INVALID_STATUS_TRANSITION',
        'Only confirmed bookings can be cancelled',
      );
    }
    return mapBookingRow(updatedBooking);
  }

  /**
   * Calculates free intervals of halls in the range from the hall schedule and confirmed bookings.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param availabilityQuery - Validated `availabilityQuerySchema` query `{ from, to, hallId? }`.
   * @returns `{ from, to, halls: [{ hallId, hallName, intervals }] }`; without `hallId` only active halls are returned, with `hallId` the requested hall of the business (including inactive).
   * @throws {DomainError} `HALL_NOT_FOUND` for a foreign/invalid `hallId`, `INVALID_TIME_RANGE` for an invalid or too long range.
   * @remarks Busy intervals are confirmed bookings only; `cancelled`, `completed` and `no_show` do not block slots. See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
   */
  async getAvailability(
    tenantScope: TenantScope,
    availabilityQuery: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    const businessRow = await this.businessesRepository.findById(tenantScope.businessId);
    if (businessRow === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }

    const halls =
      availabilityQuery.hallId !== undefined
        ? [await this.hallsService.getHall(tenantScope, availabilityQuery.hallId)]
        : (await this.hallsService.listHalls(tenantScope)).filter((hall) => hall.isActive);

    const rangeStart = new Date(availabilityQuery.from);
    const rangeEnd = new Date(availabilityQuery.to);
    const confirmedIntervals = await this.bookingsRepository.listConfirmedIntervalsInRange(
      tenantScope.businessId,
      {
        from: rangeStart,
        to: rangeEnd,
        hallId: availabilityQuery.hallId,
      },
    );
    const busyIntervalsByHall = new Map<string, BusyInterval[]>();
    for (const confirmedInterval of confirmedIntervals) {
      const hallIntervals = busyIntervalsByHall.get(confirmedInterval.hallId) ?? [];
      hallIntervals.push({
        startsAt: confirmedInterval.startsAt,
        endsAt: confirmedInterval.endsAt,
      });
      busyIntervalsByHall.set(confirmedInterval.hallId, hallIntervals);
    }

    const hallsAvailability = [];
    for (const hall of halls) {
      const scheduleRows = await this.hallsRepository.listScheduleDays(hall.id);
      const hallSchedule = mapScheduleRows(scheduleRows);
      const freeIntervals = calculateAvailableSlots({
        scheduleDays: hallSchedule.days,
        businessTimeZone: businessRow.timezone,
        rangeStart,
        rangeEnd,
        busyIntervals: busyIntervalsByHall.get(hall.id) ?? [],
      });
      hallsAvailability.push({
        hallId: hall.id,
        hallName: hall.name,
        intervals: freeIntervals.map((freeInterval) => ({
          from: freeInterval.from.toISOString(),
          to: freeInterval.to.toISOString(),
        })),
      });
    }

    return {
      from: availabilityQuery.from,
      to: availabilityQuery.to,
      halls: hallsAvailability,
    };
  }

  private async findBookingRow(tenantScope: TenantScope, bookingId: string): Promise<BookingRow> {
    const parsedBookingId = uuidSchema.safeParse(bookingId);
    if (!parsedBookingId.success) {
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    }
    const bookingRow = await this.bookingsRepository.findById(
      tenantScope.businessId,
      parsedBookingId.data,
    );
    if (bookingRow === undefined) {
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    }
    return bookingRow;
  }
}

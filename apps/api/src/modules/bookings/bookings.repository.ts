import type { ActorType, BookingEventType, BookingSource, BookingStatus } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm';
import { isExclusionViolation } from '../../common/database/postgres-error';
import { DomainError } from '../../common/errors/domain-error';
import { DatabaseService } from '../../database/database.service';
import {
  type BookingRow,
  bookingEvents,
  bookings,
  businesses,
  halls,
  promoCodes,
  promoRedemptions,
} from '../../database/schema';
import { enqueueBookingWebhookDeliveries } from '../integrations/webhook-outbox';
import { mapBookingRow } from './booking.mapper';

/**
 * Input of {@link BookingsRepository.createWithEvent}.
 *
 * @remarks Amounts are in kopecks; `clientUserId` is `null` for admin-created bookings. See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
 */
export interface CreateBookingRowInput {
  readonly businessId: string;
  readonly hallId: string;
  readonly clientUserId: string | null;
  readonly clientName: string;
  readonly clientPhone: string;
  readonly createdByUserId: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: BookingStatus;
  readonly source: BookingSource;
  readonly baseAmount: number;
  readonly discountAmount: number;
  readonly totalAmount: number;
  readonly promoCodeId: string | null;
}

/**
 * Promo code redemption written in the same transaction as a new booking.
 *
 * @remarks Reserving the usage limit (`used_count = used_count + 1` with the limit predicate) and inserting the
 * `promo_redemptions` row happen atomically with the booking insert, so concurrent bookings cannot exceed `max_uses`.
 * See {@link http://localhost:3002/docs/features/promo-codes#limits | Promo code limits}.
 */
export interface PromoRedemptionInput {
  readonly promoCodeId: string;
  readonly discountAmount: number;
  readonly clientUserId: string | null;
}

/**
 * Audit event written in the same transaction as a booking change.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#events | Booking audit events}.
 */
export interface BookingEventInput {
  readonly type: BookingEventType;
  readonly actorType: ActorType;
  readonly actorUserId: string | null;
  readonly payload: Record<string, unknown>;
}

/**
 * Range filter of booking queries: bookings intersecting `[from, to)` (straddling bookings are included).
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
 */
export interface BookingRangeFilter {
  readonly from: Date;
  readonly to: Date;
  readonly hallId?: string;
}

/**
 * New interval and recalculated price of a rescheduled booking.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#reschedule | Reschedule}.
 */
export interface BookingRescheduleValues {
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly baseAmount: number;
  readonly discountAmount: number;
  readonly totalAmount: number;
}

/**
 * Fields of a confirmed busy interval returned for availability calculation.
 *
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
 */
export interface ConfirmedBusyIntervalRow {
  readonly hallId: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/**
 * Booking row joined with business and hall names for the client account.
 *
 * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
export interface ClientBookingJoinedRow {
  readonly booking: BookingRow;
  readonly businessName: string;
  readonly businessSlug: string;
  readonly timezone: string;
  readonly hallName: string;
}

/**
 * Tenant-scoped repository of bookings and their audit events.
 *
 * @remarks Every query is filtered by `business_id`; overlapping `confirmed` bookings are prevented both by a
 * pre-check and by the PostgreSQL exclusion constraint `bookings_hall_no_overlap`, whose violation is mapped to
 * `409 BOOKING_SLOT_TAKEN`. Booking changes, `booking_events` rows, promo redemption rows and promo usage counters
 * are written in one transaction. See {@link http://localhost:3002/docs/features/booking-rules | Booking rules} and
 * {@link http://localhost:3002/docs/features/promo-codes | Promo codes}.
 */
@Injectable()
export class BookingsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists bookings of the business intersecting the range `[from, to)`.
   *
   * @param businessId - Business id from the tenant scope.
   * @param rangeFilter - Range `{ from, to, hallId? }`; bookings that start before `to` and end after `from` are included.
   * @returns Booking rows of all statuses ordered by `startsAt`, `createdAt` and `id`.
   * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
   */
  async listByBusinessInRange(
    businessId: string,
    rangeFilter: BookingRangeFilter,
  ): Promise<BookingRow[]> {
    const rangeConditions = [
      eq(bookings.businessId, businessId),
      lt(bookings.startsAt, rangeFilter.to),
      gt(bookings.endsAt, rangeFilter.from),
    ];
    if (rangeFilter.hallId !== undefined) {
      rangeConditions.push(eq(bookings.hallId, rangeFilter.hallId));
    }

    return this.databaseService.db
      .select()
      .from(bookings)
      .where(and(...rangeConditions))
      .orderBy(asc(bookings.startsAt), asc(bookings.createdAt), asc(bookings.id));
  }

  /**
   * Finds a booking of the business by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param bookingId - Booking id.
   * @returns Booking row or `undefined` when the booking does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
   */
  async findById(businessId: string, bookingId: string): Promise<BookingRow | undefined> {
    const bookingRows = await this.databaseService.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.businessId, businessId), eq(bookings.id, bookingId)))
      .limit(1);

    return bookingRows[0];
  }

  /**
   * Finds `confirmed` bookings of the hall overlapping the candidate interval.
   *
   * @param hallId - Hall id.
   * @param startsAt - Inclusive start of the candidate interval.
   * @param endsAt - Exclusive end of the candidate interval.
   * @param excludeBookingId - Booking being rescheduled, excluded from the check.
   * @returns Overlapping confirmed rows ordered by `startsAt`.
   * @remarks Back-to-back bookings (`endsAt == startsAt`) do not overlap. See {@link http://localhost:3002/docs/features/booking-rules#overlaps | Booking overlaps}.
   */
  async findConfirmedOverlapping(
    hallId: string,
    startsAt: Date,
    endsAt: Date,
    excludeBookingId?: string,
  ): Promise<BookingRow[]> {
    const overlapConditions = [
      eq(bookings.hallId, hallId),
      eq(bookings.status, 'confirmed'),
      lt(bookings.startsAt, endsAt),
      gt(bookings.endsAt, startsAt),
    ];
    if (excludeBookingId !== undefined) {
      overlapConditions.push(ne(bookings.id, excludeBookingId));
    }

    return this.databaseService.db
      .select()
      .from(bookings)
      .where(and(...overlapConditions))
      .orderBy(asc(bookings.startsAt), asc(bookings.id));
  }

  /**
   * Lists confirmed busy intervals of the business intersecting the range.
   *
   * @param businessId - Business id from the tenant scope.
   * @param rangeFilter - Range `{ from, to, hallId? }`.
   * @returns Confirmed intervals grouped later by hall in `BookingsService.getAvailability`.
   * @remarks Only `confirmed` bookings occupy time slots. See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
   */
  async listConfirmedIntervalsInRange(
    businessId: string,
    rangeFilter: BookingRangeFilter,
  ): Promise<ConfirmedBusyIntervalRow[]> {
    const rangeConditions = [
      eq(bookings.businessId, businessId),
      eq(bookings.status, 'confirmed'),
      lt(bookings.startsAt, rangeFilter.to),
      gt(bookings.endsAt, rangeFilter.from),
    ];
    if (rangeFilter.hallId !== undefined) {
      rangeConditions.push(eq(bookings.hallId, rangeFilter.hallId));
    }

    return this.databaseService.db
      .select({
        hallId: bookings.hallId,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
      })
      .from(bookings)
      .where(and(...rangeConditions))
      .orderBy(asc(bookings.startsAt));
  }

  /**
   * Lists all bookings of a client user across all businesses with business and hall names.
   *
   * @param clientUserId - Authenticated client user id (`bookings.client_user_id`).
   * @returns Joined booking rows ordered by `startsAt` and `id`; filtering by tab happens in the service.
   * @remarks Used by `GET /api/me/bookings` and `GET /api/me/bookings/:bookingId`. See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
   */
  async listByClientUserId(clientUserId: string): Promise<ClientBookingJoinedRow[]> {
    return this.databaseService.db
      .select({
        booking: bookings,
        businessName: businesses.name,
        businessSlug: businesses.slug,
        timezone: businesses.timezone,
        hallName: halls.name,
      })
      .from(bookings)
      .innerJoin(businesses, eq(businesses.id, bookings.businessId))
      .innerJoin(halls, eq(halls.id, bookings.hallId))
      .where(eq(bookings.clientUserId, clientUserId))
      .orderBy(asc(bookings.startsAt), asc(bookings.id));
  }

  /**
   * Finds a booking of a client user by id with business and hall names.
   *
   * @param clientUserId - Authenticated client user id.
   * @param bookingId - Booking id.
   * @returns Joined booking row or `undefined` when the booking does not belong to the user.
   * @remarks Foreign bookings are hidden behind `404 BOOKING_NOT_FOUND`. See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
   */
  async findClientBookingById(
    clientUserId: string,
    bookingId: string,
  ): Promise<ClientBookingJoinedRow | undefined> {
    const bookingRows = await this.databaseService.db
      .select({
        booking: bookings,
        businessName: businesses.name,
        businessSlug: businesses.slug,
        timezone: businesses.timezone,
        hallName: halls.name,
      })
      .from(bookings)
      .innerJoin(businesses, eq(businesses.id, bookings.businessId))
      .innerJoin(halls, eq(halls.id, bookings.hallId))
      .where(and(eq(bookings.clientUserId, clientUserId), eq(bookings.id, bookingId)))
      .limit(1);

    return bookingRows[0];
  }

  /**
   * Finds an owned booking row by id for client cancellation.
   *
   * @param clientUserId - Authenticated client user id.
   * @param bookingId - Booking id.
   * @returns Booking row or `undefined` when the booking is missing or belongs to another user.
   * @remarks See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
   */
  async findOwnedBookingById(
    clientUserId: string,
    bookingId: string,
  ): Promise<BookingRow | undefined> {
    const bookingRows = await this.databaseService.db
      .select()
      .from(bookings)
      .where(and(eq(bookings.clientUserId, clientUserId), eq(bookings.id, bookingId)))
      .limit(1);

    return bookingRows[0];
  }

  /**
   * Inserts a booking, its optional promo redemption and its `created` audit event in a single transaction.
   *
   * @param bookingInput - Booking fields.
   * @param eventInput - Audit event fields (`type: 'created'`).
   * @param promoRedemption - Optional promo redemption; when present, `used_count` is incremented atomically only while the usage limit allows it and a `promo_redemptions` row is inserted.
   * @returns Inserted booking row.
   * @throws {DomainError} `PROMO_CODE_LIMIT_REACHED` (422) when the atomic usage counter update finds the limit already reached, `BOOKING_SLOT_TAKEN` when the exclusion constraint `bookings_hall_no_overlap` rejects a concurrent overlap.
   * @remarks Reservation failure rolls the whole transaction back, so neither the booking nor the usage increment is kept. See {@link http://localhost:3002/docs/features/booking-rules#events | Booking audit events} and {@link http://localhost:3002/docs/features/promo-codes#limits | Promo code limits}.
   */
  async createWithEvent(
    bookingInput: CreateBookingRowInput,
    eventInput: BookingEventInput,
    promoRedemption?: PromoRedemptionInput,
  ): Promise<BookingRow> {
    try {
      return await this.databaseService.db.transaction(async (transaction) => {
        if (promoRedemption !== undefined) {
          const reservedPromoCodes = await transaction
            .update(promoCodes)
            .set({
              usedCount: sql`${promoCodes.usedCount} + 1`,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(promoCodes.id, promoRedemption.promoCodeId),
                sql`(${promoCodes.maxUses} is null or ${promoCodes.usedCount} < ${promoCodes.maxUses})`,
              ),
            )
            .returning({ id: promoCodes.id });
          if (reservedPromoCodes[0] === undefined) {
            throw new DomainError('PROMO_CODE_LIMIT_REACHED', 'Promo code usage limit is reached', {
              promoCodeId: promoRedemption.promoCodeId,
            });
          }
        }

        const insertedBookings = await transaction
          .insert(bookings)
          .values({
            businessId: bookingInput.businessId,
            hallId: bookingInput.hallId,
            clientUserId: bookingInput.clientUserId,
            clientName: bookingInput.clientName,
            clientPhone: bookingInput.clientPhone,
            createdByUserId: bookingInput.createdByUserId,
            startsAt: bookingInput.startsAt,
            endsAt: bookingInput.endsAt,
            status: bookingInput.status,
            source: bookingInput.source,
            baseAmount: bookingInput.baseAmount,
            discountAmount: bookingInput.discountAmount,
            totalAmount: bookingInput.totalAmount,
            promoCodeId: bookingInput.promoCodeId,
          })
          .returning();

        const createdBooking = insertedBookings[0];
        if (createdBooking === undefined) {
          throw new Error('Failed to create booking');
        }

        if (promoRedemption !== undefined) {
          await transaction.insert(promoRedemptions).values({
            promoCodeId: promoRedemption.promoCodeId,
            bookingId: createdBooking.id,
            clientUserId: promoRedemption.clientUserId,
            discountAmount: promoRedemption.discountAmount,
          });
        }

        await transaction.insert(bookingEvents).values({
          businessId: bookingInput.businessId,
          bookingId: createdBooking.id,
          type: eventInput.type,
          actorType: eventInput.actorType,
          actorUserId: eventInput.actorUserId,
          payload: eventInput.payload,
        });

        await enqueueBookingWebhookDeliveries(transaction, {
          businessId: bookingInput.businessId,
          eventType: 'booking.created',
          booking: mapBookingRow(createdBooking),
          occurredAt: createdBooking.createdAt,
        });

        return createdBooking;
      });
    } catch (error) {
      if (isExclusionViolation(error, 'bookings_hall_no_overlap')) {
        throw new DomainError('BOOKING_SLOT_TAKEN', 'Booking slot is already taken', {
          hallId: bookingInput.hallId,
          startsAt: bookingInput.startsAt.toISOString(),
          endsAt: bookingInput.endsAt.toISOString(),
        });
      }
      throw error;
    }
  }

  /**
   * Updates a rescheduled booking and writes an `updated` audit event in a single transaction.
   *
   * @param businessId - Business id from the tenant scope.
   * @param bookingId - Booking id.
   * @param rescheduleValues - New interval and recalculated amounts.
   * @param eventInput - Audit event fields (`type: 'updated'`).
   * @returns Updated booking row or `undefined` when the booking is missing or no longer `confirmed`.
   * @throws {DomainError} `BOOKING_SLOT_TAKEN` when the exclusion constraint rejects an overlap.
   * @remarks Locks the booking row (`SELECT ... FOR UPDATE`) and requires `status = 'confirmed'`, so a concurrent
   * cancellation wins cleanly instead of rescheduling a cancelled booking. Increments `version`; the exclusion
   * constraint excludes the booking's own previous row. When the booking has a promo code, the unreleased
   * `promo_redemptions` row gets the recalculated `discount_amount`. See
   * {@link http://localhost:3002/docs/features/booking-rules#reschedule | Reschedule} and
   * {@link http://localhost:3002/docs/architecture/reliability#races | Race checks}.
   */
  async rescheduleWithEvent(
    businessId: string,
    bookingId: string,
    rescheduleValues: BookingRescheduleValues,
    eventInput: BookingEventInput,
  ): Promise<BookingRow | undefined> {
    try {
      return await this.databaseService.db.transaction(async (transaction) => {
        const lockedBookingRows = await transaction
          .select()
          .from(bookings)
          .where(and(eq(bookings.businessId, businessId), eq(bookings.id, bookingId)))
          .limit(1)
          .for('update');
        const lockedBooking = lockedBookingRows[0];
        if (lockedBooking === undefined || lockedBooking.status !== 'confirmed') {
          return undefined;
        }

        const updatedBookings = await transaction
          .update(bookings)
          .set({
            startsAt: rescheduleValues.startsAt,
            endsAt: rescheduleValues.endsAt,
            baseAmount: rescheduleValues.baseAmount,
            discountAmount: rescheduleValues.discountAmount,
            totalAmount: rescheduleValues.totalAmount,
            version: sql`${bookings.version} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(bookings.businessId, businessId),
              eq(bookings.id, bookingId),
              eq(bookings.status, 'confirmed'),
            ),
          )
          .returning();

        const updatedBooking = updatedBookings[0];
        if (updatedBooking === undefined) {
          return undefined;
        }

        if (updatedBooking.promoCodeId !== null) {
          await transaction
            .update(promoRedemptions)
            .set({ discountAmount: rescheduleValues.discountAmount })
            .where(
              and(eq(promoRedemptions.bookingId, bookingId), isNull(promoRedemptions.releasedAt)),
            );
        }

        await transaction.insert(bookingEvents).values({
          businessId,
          bookingId,
          type: eventInput.type,
          actorType: eventInput.actorType,
          actorUserId: eventInput.actorUserId,
          payload: eventInput.payload,
        });

        await enqueueBookingWebhookDeliveries(transaction, {
          businessId,
          eventType: 'booking.updated',
          booking: mapBookingRow(updatedBooking),
          occurredAt: updatedBooking.updatedAt,
        });

        return updatedBooking;
      });
    } catch (error) {
      if (isExclusionViolation(error, 'bookings_hall_no_overlap')) {
        throw new DomainError('BOOKING_SLOT_TAKEN', 'Booking slot is already taken', {
          startsAt: rescheduleValues.startsAt.toISOString(),
          endsAt: rescheduleValues.endsAt.toISOString(),
        });
      }
      throw error;
    }
  }

  /**
   * Cancels a confirmed booking and writes a `cancelled` audit event in a single transaction.
   *
   * @param businessId - Business id from the tenant scope.
   * @param bookingId - Booking id.
   * @param cancelledAt - Cancellation instant written to `cancelled_at`.
   * @param eventInput - Audit event fields (`type: 'cancelled'`).
   * @returns Updated booking row or `undefined` when the booking is not confirmed anymore.
   * @remarks The slot becomes free for new bookings as soon as the status is `cancelled`. When the booking has an unreleased promo redemption, `released_at` is set and `used_count` is decremented atomically (`greatest(used_count − 1, 0)`) in the same transaction. See {@link http://localhost:3002/docs/features/booking-rules#cancel | Cancel} and {@link http://localhost:3002/docs/features/promo-codes#release | Promo code release}.
   */
  async cancelWithEvent(
    businessId: string,
    bookingId: string,
    cancelledAt: Date,
    eventInput: BookingEventInput,
  ): Promise<BookingRow | undefined> {
    return this.databaseService.db.transaction(async (transaction) => {
      const updatedBookings = await transaction
        .update(bookings)
        .set({
          status: 'cancelled',
          cancelledAt,
          version: sql`${bookings.version} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(bookings.businessId, businessId),
            eq(bookings.id, bookingId),
            eq(bookings.status, 'confirmed'),
          ),
        )
        .returning();

      const updatedBooking = updatedBookings[0];
      if (updatedBooking === undefined) {
        return undefined;
      }

      const releasedRedemptions = await transaction
        .update(promoRedemptions)
        .set({ releasedAt: cancelledAt })
        .where(and(eq(promoRedemptions.bookingId, bookingId), isNull(promoRedemptions.releasedAt)))
        .returning({ promoCodeId: promoRedemptions.promoCodeId });

      for (const releasedRedemption of releasedRedemptions) {
        await transaction
          .update(promoCodes)
          .set({
            usedCount: sql`greatest(${promoCodes.usedCount} - 1, 0)`,
            updatedAt: new Date(),
          })
          .where(eq(promoCodes.id, releasedRedemption.promoCodeId));
      }

      await transaction.insert(bookingEvents).values({
        businessId,
        bookingId,
        type: eventInput.type,
        actorType: eventInput.actorType,
        actorUserId: eventInput.actorUserId,
        payload: eventInput.payload,
      });

      await enqueueBookingWebhookDeliveries(transaction, {
        businessId,
        eventType: 'booking.cancelled',
        booking: mapBookingRow(updatedBooking),
        occurredAt: cancelledAt,
      });

      return updatedBooking;
    });
  }
}

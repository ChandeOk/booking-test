import {
  type AvailabilityQuery,
  type AvailabilityResponse,
  type Booking,
  type BookingsListQuery,
  type CancelBookingInput,
  type ClientBooking,
  type CreateAdminBookingInput,
  type CreatePublicBookingInput,
  type MyBookingsQuery,
  type PublicBusiness,
  type QuoteResponse,
  type RescheduleBookingInput,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { RequestActor, TenantScope } from '../../common/tenant/tenant-scope';
import type { BookingRow, BusinessRow, HallRow } from '../../database/schema';
import { UsersRepository } from '../auth/users.repository';
import { BusinessesRepository } from '../businesses/businesses.repository';
import { HallsRepository } from '../halls/halls.repository';
import { HallsService, mapScheduleRows } from '../halls/halls.service';
import { PricingService } from '../pricing/pricing.service';
import { PricingRulesRepository } from '../pricing/pricing-rules.repository';
import { type AppliedPromoCode, PromoCodesService } from '../promo-codes/promo-codes.service';
import { BookingsRepository, type ClientBookingJoinedRow } from './bookings.repository';
import { type BusyInterval, calculateAvailableSlots } from './domain/availability';
import {
  assertClientCanCancelBooking,
  matchesClientBookingFilter,
  sortClientBookings,
} from './domain/client-rules';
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
 * Maps a joined booking row to the client account entity with business and hall names.
 *
 * @param joinedRow - Booking row with `businessName`, `businessSlug`, `timezone` and `hallName`.
 * @returns Client booking entity returned by `/api/me/bookings`.
 * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
export function mapClientBookingRow(joinedRow: ClientBookingJoinedRow): ClientBooking {
  return {
    ...mapBookingRow(joinedRow.booking),
    businessName: joinedRow.businessName,
    businessSlug: joinedRow.businessSlug,
    hallName: joinedRow.hallName,
    timezone: joinedRow.timezone,
  };
}

function buildPromoRedemption(
  appliedPromoCode: AppliedPromoCode | null,
  clientUserId: string | null,
): { promoCodeId: string; discountAmount: number; clientUserId: string | null } | undefined {
  if (appliedPromoCode === null) {
    return undefined;
  }
  return {
    promoCodeId: appliedPromoCode.promoCodeRow.id,
    discountAmount: appliedPromoCode.discountAmount,
    clientUserId,
  };
}

/**
 * Admin, public and client booking use cases: calendar list, creation, reschedule, cancellation,
 * availability, public business profile and the client account.
 *
 * @remarks Price and interval checks reuse the pricing quote engine (`quoteForAdmin` for admin actions,
 * `quoteForPublic` for public bookings); overlaps are checked against confirmed bookings of the same hall
 * before saving and are backed by the database exclusion constraint `bookings_hall_no_overlap`. Every
 * mutation writes a `booking_events` row in the same transaction (`actorType: 'admin'` or `'client'`).
 * `promoCode` is resolved into `promoCodeId`, `discountAmount` and `totalAmount`; a `promo_redemptions` row and the
 * atomic `used_count` increment are written in the booking transaction, reschedule recalculates the discount with the
 * same code and cancellation releases the redemption and the usage limit. Admin-created bookings are linked to an
 * existing user when `clientPhone` matches a registered phone. See
 * {@link http://localhost:3002/docs/features/booking-rules | Booking rules},
 * {@link http://localhost:3002/docs/features/promo-codes | Promo codes},
 * {@link http://localhost:3002/docs/features/public-booking | Public booking} and
 * {@link http://localhost:3002/docs/features/client-account | Client account}.
 */
@Injectable()
export class BookingsService {
  constructor(
    private readonly bookingsRepository: BookingsRepository,
    private readonly pricingService: PricingService,
    private readonly hallsService: HallsService,
    private readonly hallsRepository: HallsRepository,
    private readonly businessesRepository: BusinessesRepository,
    private readonly pricingRulesRepository: PricingRulesRepository,
    private readonly usersRepository: UsersRepository,
    private readonly promoCodesService: PromoCodesService,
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
   * @returns Created booking entity (`status: 'confirmed'`, `source: 'admin'`); `clientUserId` is filled when a user with `clientPhone` exists.
   * @throws {DomainError} `HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`, `BOOKING_SLOT_TAKEN` (409), promo code errors `PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`, `PROMO_CODE_LIMIT_REACHED`, `PROMO_CODE_MIN_AMOUNT` (422) or `VALIDATION_FAILED` from the pricing quote.
   * @remarks `clientPhone` is the normalized `+7XXXXXXXXXX` phone; if a user with this phone exists, the booking is linked to them and appears in their client account. When `promoCode` is present, the discount is calculated from the quote base amount and a `promo_redemptions` row is inserted with the atomic `used_count` increment in the booking transaction. The booking and a `created` audit event are written in one transaction. See {@link http://localhost:3002/docs/features/booking-rules#create | Create booking} and {@link http://localhost:3002/docs/features/promo-codes#booking | Promo codes in bookings}.
   */
  async createBooking(
    tenantScope: TenantScope,
    bookingInput: CreateAdminBookingInput,
  ): Promise<Booking> {
    const quoteResponse = await this.pricingService.quoteForAdmin(tenantScope, {
      hallId: bookingInput.hallId,
      startsAt: bookingInput.startsAt,
      endsAt: bookingInput.endsAt,
      promoCode: bookingInput.promoCode,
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

    const existingClientUser = await this.usersRepository.findByPhone(bookingInput.clientPhone);
    const clientUserId = existingClientUser?.id ?? null;
    const appliedPromoCode = await this.resolvePromoCodeForBooking(
      tenantScope.businessId,
      bookingInput.promoCode,
      quoteResponse.baseAmount,
    );
    const discountAmount = appliedPromoCode?.discountAmount ?? 0;
    const totalAmount = quoteResponse.baseAmount - discountAmount;
    const promoCodeId = appliedPromoCode?.promoCodeRow.id ?? null;

    const createdBooking = await this.bookingsRepository.createWithEvent(
      {
        businessId: tenantScope.businessId,
        hallId: bookingInput.hallId,
        clientUserId,
        clientName: bookingInput.clientName,
        clientPhone: bookingInput.clientPhone,
        createdByUserId: tenantScope.userId,
        startsAt,
        endsAt,
        status: 'confirmed',
        source: 'admin',
        baseAmount: quoteResponse.baseAmount,
        discountAmount,
        totalAmount,
        promoCodeId,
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
          discountAmount,
          totalAmount,
          promoCodeId,
          promoCode: appliedPromoCode?.promoCodeRow.code ?? null,
          source: 'admin',
          clientUserId,
        },
      },
      buildPromoRedemption(appliedPromoCode, clientUserId),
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
   * @remarks The booking may overlap its own previous slot (`excludeBookingId`); conflicts with other confirmed bookings of the hall are rejected. A promo code attached to the booking is kept and its discount is recalculated from the new base without re-checking expiry, limit, activity or minimum amount; the redemption `discount_amount` is updated in the same transaction. An `updated` audit event with previous and new intervals is written in the same transaction. See {@link http://localhost:3002/docs/features/booking-rules#reschedule | Reschedule} and {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
   */
  async rescheduleBooking(
    tenantScope: TenantScope,
    bookingId: string,
    rescheduleInput: RescheduleBookingInput,
  ): Promise<Booking> {
    const existingBooking = await this.findBookingRow(tenantScope, bookingId);
    assertBookingIsConfirmed(existingBooking.status, 'rescheduled');

    const promoCodeRow = await this.promoCodesService.findLockedPromoCodeRow(
      tenantScope.businessId,
      existingBooking.promoCodeId,
    );
    const quoteResponse = await this.pricingService.quoteForReschedule(tenantScope, {
      hallId: existingBooking.hallId,
      startsAt: rescheduleInput.startsAt,
      endsAt: rescheduleInput.endsAt,
      promoCodeRow,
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
          discountAmount: quoteResponse.discountAmount,
          promoCodeId: existingBooking.promoCodeId,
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
   * Calculates a preview quote of a reschedule: the new interval price with the booking's promo code recalculated
   * without re-checking promo code eligibility.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingId - Booking id from the route.
   * @param rescheduleInput - Validated `rescheduleBookingSchema` body `{ startsAt, endsAt }`.
   * @returns `baseAmount`, recalculated `discountAmount`, `totalAmount`, `totalMinutes` and per-segment breakdown for the new interval.
   * @throws {DomainError} `BOOKING_NOT_FOUND`, `INVALID_STATUS_TRANSITION` (409) for non-confirmed bookings, quote validation errors (`HALL_NOT_FOUND`, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`).
   * @remarks Used by the admin reschedule dialog (`POST /api/businesses/:businessId/bookings/:bookingId/quote`); the response matches what `rescheduleBooking` will store. See {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
   */
  async quoteRescheduleBooking(
    tenantScope: TenantScope,
    bookingId: string,
    rescheduleInput: RescheduleBookingInput,
  ): Promise<QuoteResponse> {
    const existingBooking = await this.findBookingRow(tenantScope, bookingId);
    assertBookingIsConfirmed(existingBooking.status, 'rescheduled');
    const promoCodeRow = await this.promoCodesService.findLockedPromoCodeRow(
      tenantScope.businessId,
      existingBooking.promoCodeId,
    );
    return this.pricingService.quoteForReschedule(tenantScope, {
      hallId: existingBooking.hallId,
      startsAt: rescheduleInput.startsAt,
      endsAt: rescheduleInput.endsAt,
      promoCodeRow,
    });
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
          promoCodeId: existingBooking.promoCodeId,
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
   * Returns the public business profile by slug: active halls with schedules and base hourly rates.
   *
   * @param slug - Public business slug.
   * @returns `{ name, slug, timezone, halls: [{ id, name, description, capacity, baseHourlyRate, schedule }] }` for active halls only.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug.
   * @remarks No owner phones, pricing rules or internal ids are exposed; `baseHourlyRate` is the fallback rule rate. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
   */
  async getPublicBusiness(slug: string): Promise<PublicBusiness> {
    const businessRow = await this.findBusinessRowBySlug(slug);
    const businessHalls = (await this.hallsRepository.listByBusiness(businessRow.id)).filter(
      (hall) => hall.isActive,
    );
    const fallbackRuleRows = await this.pricingRulesRepository.listFallbackByBusiness(
      businessRow.id,
    );
    const fallbackRateByHall = new Map<string, number>();
    for (const fallbackRuleRow of fallbackRuleRows) {
      fallbackRateByHall.set(fallbackRuleRow.hallId, fallbackRuleRow.pricePerHour);
    }

    const publicHalls = [];
    for (const hall of businessHalls) {
      const scheduleRows = await this.hallsRepository.listScheduleDays(hall.id);
      publicHalls.push({
        id: hall.id,
        name: hall.name,
        description: hall.description,
        capacity: hall.capacity,
        baseHourlyRate: fallbackRateByHall.get(hall.id) ?? 0,
        schedule: mapScheduleRows(scheduleRows),
      });
    }

    return {
      name: businessRow.name,
      slug: businessRow.slug,
      timezone: businessRow.timezone,
      halls: publicHalls,
    };
  }

  /**
   * Calculates public free intervals by business slug; only active halls are visible.
   *
   * @param slug - Public business slug.
   * @param availabilityQuery - Query validated by `availabilityQuerySchema` `{ from, to, hallId? }`.
   * @returns `{ from, to, halls: [{ hallId, hallName, intervals }] }` for active halls (or the requested active hall).
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug; `HALL_NOT_FOUND` when the requested `hallId` is unknown, foreign or inactive; `INVALID_TIME_RANGE` for an invalid or too long range.
   * @remarks Public projection of the admin availability endpoint: confirmed bookings only, no personal client data. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
   */
  async getPublicAvailability(
    slug: string,
    availabilityQuery: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    const businessRow = await this.findBusinessRowBySlug(slug);
    if (availabilityQuery.hallId !== undefined) {
      const parsedHallId = uuidSchema.safeParse(availabilityQuery.hallId);
      if (!parsedHallId.success) {
        throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
      }
      const hallRow = await this.hallsRepository.findById(businessRow.id, parsedHallId.data);
      if (hallRow === undefined || !hallRow.isActive) {
        throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
      }
      return this.calculateAvailabilityForHalls(businessRow, [hallRow], {
        ...availabilityQuery,
        hallId: hallRow.id,
      });
    }
    const activeHalls = (await this.hallsRepository.listByBusiness(businessRow.id)).filter(
      (hall) => hall.isActive,
    );
    return this.calculateAvailabilityForHalls(businessRow, activeHalls, availabilityQuery);
  }

  /**
   * Creates a confirmed public booking for the authenticated client.
   *
   * @param actor - Authenticated client (`request.actor`); the client phone is taken from the session.
   * @param slug - Public business slug.
   * @param bookingInput - Validated `createPublicBookingSchema` body (`hallId`, `startsAt`, `endsAt`, `clientName`, optional `promoCode`).
   * @returns Created booking entity (`status: 'confirmed'`, `source: 'public'`, `clientUserId: actor.userId`, `createdByUserId: null`).
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug, `HALL_NOT_FOUND` for an inactive/foreign hall, `INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`, `BOOKING_SLOT_TAKEN` (409), promo code errors `PROMO_CODE_NOT_FOUND`, `PROMO_CODE_INACTIVE`, `PROMO_CODE_EXPIRED`, `PROMO_CODE_LIMIT_REACHED`, `PROMO_CODE_MIN_AMOUNT` (422).
   * @remarks The price is calculated on the server by the public quote; a promo code is redeemed atomically with the booking (redemption row and `used_count` increment) and a conflict is backed by the exclusion constraint. A `created` audit event with `actorType: 'client'` is written in the same transaction. See {@link http://localhost:3002/docs/features/public-booking#flow | Public booking flow} and {@link http://localhost:3002/docs/features/promo-codes#booking | Promo codes in bookings}.
   */
  async createPublicBooking(
    actor: RequestActor,
    slug: string,
    bookingInput: CreatePublicBookingInput,
  ): Promise<Booking> {
    const businessRow = await this.findBusinessRowBySlug(slug);
    const hallRow = await this.hallsRepository.findById(businessRow.id, bookingInput.hallId);
    if (hallRow === undefined || !hallRow.isActive) {
      throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
    }

    const quoteResponse = await this.pricingService.quoteForPublic(slug, {
      hallId: hallRow.id,
      startsAt: bookingInput.startsAt,
      endsAt: bookingInput.endsAt,
      promoCode: bookingInput.promoCode,
    });
    const startsAt = new Date(bookingInput.startsAt);
    const endsAt = new Date(bookingInput.endsAt);

    const overlappingBookings = await this.bookingsRepository.findConfirmedOverlapping(
      hallRow.id,
      startsAt,
      endsAt,
    );
    const conflictingBooking = findConflictingBooking(
      { hallId: hallRow.id, startsAt, endsAt },
      overlappingBookings,
    );
    if (conflictingBooking !== undefined) {
      throw new DomainError('BOOKING_SLOT_TAKEN', 'Booking slot is already taken', {
        conflictingBookingId: conflictingBooking.id,
      });
    }

    const appliedPromoCode = await this.resolvePromoCodeForBooking(
      businessRow.id,
      bookingInput.promoCode,
      quoteResponse.baseAmount,
    );
    const discountAmount = appliedPromoCode?.discountAmount ?? 0;
    const totalAmount = quoteResponse.baseAmount - discountAmount;
    const promoCodeId = appliedPromoCode?.promoCodeRow.id ?? null;

    const createdBooking = await this.bookingsRepository.createWithEvent(
      {
        businessId: businessRow.id,
        hallId: hallRow.id,
        clientUserId: actor.userId,
        clientName: bookingInput.clientName,
        clientPhone: actor.phone,
        createdByUserId: null,
        startsAt,
        endsAt,
        status: 'confirmed',
        source: 'public',
        baseAmount: quoteResponse.baseAmount,
        discountAmount,
        totalAmount,
        promoCodeId,
      },
      {
        type: 'created',
        actorType: 'client',
        actorUserId: actor.userId,
        payload: {
          hallId: hallRow.id,
          startsAt: bookingInput.startsAt,
          endsAt: bookingInput.endsAt,
          baseAmount: quoteResponse.baseAmount,
          discountAmount,
          totalAmount,
          promoCodeId,
          promoCode: appliedPromoCode?.promoCodeRow.code ?? null,
          source: 'public',
        },
      },
      buildPromoRedemption(appliedPromoCode, actor.userId),
    );
    return mapBookingRow(createdBooking);
  }

  /**
   * Lists bookings of the authenticated client across all businesses filtered by tab.
   *
   * @param actor - Authenticated client (`request.actor`).
   * @param bookingsQuery - Query validated by `myBookingsQuerySchema`; `filter` defaults to `upcoming`.
   * @returns Client bookings with business and hall names: `upcoming` sorted by `startsAt` ascending, `past` and `cancelled` descending.
   * @remarks `upcoming` = `confirmed` and `endsAt > now`; `past` = `endsAt <= now` and not cancelled; `cancelled` = `status = cancelled`. See {@link http://localhost:3002/docs/features/client-account#filters | Client account filters}.
   */
  async listMyBookings(
    actor: RequestActor,
    bookingsQuery: MyBookingsQuery,
  ): Promise<ClientBooking[]> {
    const bookingFilter = bookingsQuery.filter ?? 'upcoming';
    const joinedRows = await this.bookingsRepository.listByClientUserId(actor.userId);
    const now = new Date();
    const matchingBookings = joinedRows
      .map(mapClientBookingRow)
      .filter((clientBooking) => matchesClientBookingFilter(clientBooking, bookingFilter, now));
    return sortClientBookings(matchingBookings, bookingFilter);
  }

  /**
   * Loads one booking of the authenticated client with business and hall names.
   *
   * @param actor - Authenticated client (`request.actor`).
   * @param bookingId - Booking id from the route.
   * @returns Client booking entity.
   * @throws {DomainError} `BOOKING_NOT_FOUND` when the booking is missing, malformed or belongs to another user.
   * @remarks Foreign bookings are hidden behind `404 BOOKING_NOT_FOUND`. See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
   */
  async getMyBooking(actor: RequestActor, bookingId: string): Promise<ClientBooking> {
    const parsedBookingId = uuidSchema.safeParse(bookingId);
    if (!parsedBookingId.success) {
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    }
    const joinedRow = await this.bookingsRepository.findClientBookingById(
      actor.userId,
      parsedBookingId.data,
    );
    if (joinedRow === undefined) {
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    }
    return mapClientBookingRow(joinedRow);
  }

  /**
   * Cancels an own confirmed booking before it starts; the slot becomes free immediately.
   *
   * @param actor - Authenticated client (`request.actor`).
   * @param bookingId - Booking id from the route.
   * @param cancelInput - Validated `cancelBookingSchema` body with optional `reason`.
   * @returns Cancelled client booking entity with `status: 'cancelled'` and `cancelledAt`.
   * @throws {DomainError} `BOOKING_NOT_FOUND` for a foreign/missing/malformed booking; `INVALID_STATUS_TRANSITION` (409) when the booking is not `confirmed` or has already started (`now >= startsAt`).
   * @remarks The `cancelled` audit event records `actorType: 'client'`, `actorUserId` and `cancelledBy: 'client'`. See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
   */
  async cancelMyBooking(
    actor: RequestActor,
    bookingId: string,
    cancelInput: CancelBookingInput,
  ): Promise<ClientBooking> {
    const parsedBookingId = uuidSchema.safeParse(bookingId);
    if (!parsedBookingId.success) {
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    }
    const ownedBooking = await this.bookingsRepository.findOwnedBookingById(
      actor.userId,
      parsedBookingId.data,
    );
    if (ownedBooking === undefined) {
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    }

    const cancelledAt = new Date();
    assertClientCanCancelBooking(
      {
        clientUserId: ownedBooking.clientUserId,
        status: ownedBooking.status,
        startsAt: ownedBooking.startsAt,
      },
      actor.userId,
      cancelledAt,
    );

    const updatedBooking = await this.bookingsRepository.cancelWithEvent(
      ownedBooking.businessId,
      ownedBooking.id,
      cancelledAt,
      {
        type: 'cancelled',
        actorType: 'client',
        actorUserId: actor.userId,
        payload: {
          reason: cancelInput.reason ?? null,
          previousStatus: ownedBooking.status,
          status: 'cancelled',
          cancelledAt: cancelledAt.toISOString(),
          cancelledBy: 'client',
          promoCodeId: ownedBooking.promoCodeId,
        },
      },
    );
    if (updatedBooking === undefined) {
      throw new DomainError(
        'INVALID_STATUS_TRANSITION',
        'Only confirmed bookings can be cancelled',
      );
    }
    return this.getMyBooking(actor, ownedBooking.id);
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
    if (availabilityQuery.hallId !== undefined) {
      const hall = await this.hallsService.getHall(tenantScope, availabilityQuery.hallId);
      const hallRow = await this.hallsRepository.findById(tenantScope.businessId, hall.id);
      if (hallRow === undefined) {
        throw new DomainError('HALL_NOT_FOUND', 'Hall not found');
      }
      return this.calculateAvailabilityForHalls(businessRow, [hallRow], availabilityQuery);
    }
    const activeHalls = (await this.hallsRepository.listByBusiness(tenantScope.businessId)).filter(
      (hall) => hall.isActive,
    );
    return this.calculateAvailabilityForHalls(businessRow, activeHalls, availabilityQuery);
  }

  private async calculateAvailabilityForHalls(
    businessRow: BusinessRow,
    halls: readonly HallRow[],
    availabilityQuery: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    const rangeStart = new Date(availabilityQuery.from);
    const rangeEnd = new Date(availabilityQuery.to);
    const confirmedIntervals = await this.bookingsRepository.listConfirmedIntervalsInRange(
      businessRow.id,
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

  private async findBusinessRowBySlug(slug: string): Promise<BusinessRow> {
    const businessRow = await this.businessesRepository.findBySlug(slug);
    if (businessRow === undefined) {
      throw new DomainError('BUSINESS_NOT_FOUND', 'Business not found');
    }
    return businessRow;
  }

  private async resolvePromoCodeForBooking(
    businessId: string,
    promoCode: string | undefined,
    baseAmount: number,
  ): Promise<AppliedPromoCode | null> {
    if (promoCode === undefined) {
      return null;
    }
    return this.promoCodesService.resolvePromoCode({ businessId, promoCode, baseAmount });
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

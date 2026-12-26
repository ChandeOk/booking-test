import {
  type AvailabilityQuery,
  type AvailabilityResponse,
  availabilityQuerySchema,
  type Booking,
  type BookingsListQuery,
  bookingsListQuerySchema,
  type CancelBookingInput,
  type CreateAdminBookingInput,
  cancelBookingSchema,
  createAdminBookingSchema,
  type QuoteResponse,
  type RescheduleBookingInput,
  rescheduleBookingSchema,
} from '@booking/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { BookingsService } from './bookings.service';

/**
 * Admin HTTP endpoints of bookings, reschedule quote and availability under `/api/businesses/:businessId`.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner`
 * and `admin` manage bookings. Foreign ids are reported as `404 BUSINESS_NOT_FOUND`, `HALL_NOT_FOUND` or
 * `BOOKING_NOT_FOUND`. See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API} and
 * {@link http://localhost:3002/docs/features/promo-codes#api | Promo code API}.
 */
@Controller('businesses/:businessId')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  /**
   * `GET /api/businesses/:businessId/bookings?from=&to=&hallId=` — bookings of the range.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingsQuery - Query validated by `bookingsListQuerySchema`.
   * @returns Bookings of all statuses intersecting `[from, to)`, ordered by start instant.
   * @throws {DomainError} `HALL_NOT_FOUND` for a foreign `hallId`.
   * @remarks See {@link http://localhost:3002/docs/features/booking-rules#api | Booking API}.
   */
  @Get('bookings')
  listBookings(
    @CurrentTenant() tenantScope: TenantScope,
    @Query({ schema: bookingsListQuerySchema }) bookingsQuery: BookingsListQuery,
  ): Promise<Booking[]> {
    return this.bookingsService.listBookings(tenantScope, bookingsQuery);
  }

  /**
   * `POST /api/businesses/:businessId/bookings` — creates a confirmed admin booking.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingInput - Body validated by `createAdminBookingSchema`.
   * @returns Created booking with `201 Created`.
   * @throws {DomainError} `BOOKING_SLOT_TAKEN` (409), `BOOKING_OUTSIDE_WORKING_HOURS`, `BOOKING_DURATION_OUT_OF_RANGE`, `PRICING_RULE_MISSING`, `INVALID_TIME_RANGE`, `HALL_NOT_FOUND`.
   * @remarks See {@link http://localhost:3002/docs/features/booking-rules#create | Create booking}.
   */
  @Post('bookings')
  createBooking(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: createAdminBookingSchema }) bookingInput: CreateAdminBookingInput,
  ): Promise<Booking> {
    return this.bookingsService.createBooking(tenantScope, bookingInput);
  }

  /**
   * `PATCH /api/businesses/:businessId/bookings/:bookingId` — reschedules a confirmed booking.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingId - Booking id from the route.
   * @param rescheduleInput - Body validated by `rescheduleBookingSchema` (`{ startsAt, endsAt }`).
   * @returns Updated booking with recalculated price and incremented version.
   * @throws {DomainError} `BOOKING_NOT_FOUND`, `INVALID_STATUS_TRANSITION` (409), `BOOKING_SLOT_TAKEN` (409), quote validation errors.
   * @remarks See {@link http://localhost:3002/docs/features/booking-rules#reschedule | Reschedule}.
   */
  @Patch('bookings/:bookingId')
  rescheduleBooking(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('bookingId') bookingId: string,
    @Body({ schema: rescheduleBookingSchema }) rescheduleInput: RescheduleBookingInput,
  ): Promise<Booking> {
    return this.bookingsService.rescheduleBooking(tenantScope, bookingId, rescheduleInput);
  }

  /**
   * `POST /api/businesses/:businessId/bookings/:bookingId/quote` — previews the price of a reschedule.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingId - Booking id from the route.
   * @param rescheduleInput - Body validated by `rescheduleBookingSchema` (`{ startsAt, endsAt }`).
   * @returns Quote of the new interval with the booking's promo code recalculated without re-checking eligibility (`200 OK`).
   * @throws {DomainError} `BOOKING_NOT_FOUND`, `INVALID_STATUS_TRANSITION` (409) for non-confirmed bookings, quote validation errors (`INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`).
   * @remarks Used by the reschedule dialog to show «Скидка −X ₽» and «Итого Y ₽» for the locked promo code. See {@link http://localhost:3002/docs/features/promo-codes#reschedule | Promo code reschedule policy}.
   */
  @Post('bookings/:bookingId/quote')
  @HttpCode(HttpStatus.OK)
  quoteRescheduleBooking(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('bookingId') bookingId: string,
    @Body({ schema: rescheduleBookingSchema }) rescheduleInput: RescheduleBookingInput,
  ): Promise<QuoteResponse> {
    return this.bookingsService.quoteRescheduleBooking(tenantScope, bookingId, rescheduleInput);
  }

  /**
   * `POST /api/businesses/:businessId/bookings/:bookingId/cancel` — cancels a confirmed booking.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param bookingId - Booking id from the route.
   * @param cancelInput - Body validated by `cancelBookingSchema` (`{ reason? }`).
   * @returns Cancelled booking with `200 OK`.
   * @throws {DomainError} `BOOKING_NOT_FOUND`, `INVALID_STATUS_TRANSITION` (409) when the booking is not confirmed.
   * @remarks The slot is freed immediately; a `cancelled` audit event is recorded. See {@link http://localhost:3002/docs/features/booking-rules#cancel | Cancel}.
   */
  @Post('bookings/:bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  cancelBooking(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('bookingId') bookingId: string,
    @Body({ schema: cancelBookingSchema }) cancelInput: CancelBookingInput,
  ): Promise<Booking> {
    return this.bookingsService.cancelBooking(tenantScope, bookingId, cancelInput);
  }

  /**
   * `GET /api/businesses/:businessId/availability?from=&to=&hallId=` — free intervals per hall.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param availabilityQuery - Query validated by `availabilityQuerySchema`.
   * @returns `{ from, to, halls: [{ hallId, hallName, intervals }] }` where intervals are free half-open ranges.
   * @throws {DomainError} `HALL_NOT_FOUND` for a foreign/invalid `hallId`, `INVALID_TIME_RANGE` for an invalid or too long range.
   * @remarks Without `hallId` only active halls are returned. See {@link http://localhost:3002/docs/features/booking-rules#availability | Availability}.
   */
  @Get('availability')
  getAvailability(
    @CurrentTenant() tenantScope: TenantScope,
    @Query({ schema: availabilityQuerySchema }) availabilityQuery: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    return this.bookingsService.getAvailability(tenantScope, availabilityQuery);
  }
}

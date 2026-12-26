import {
  type AvailabilityQuery,
  type AvailabilityResponse,
  availabilityQuerySchema,
  type Booking,
  type CreatePublicBookingInput,
  createPublicBookingSchema,
  type PublicBusiness,
} from '@booking/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import type { RequestActor } from '../../common/tenant/tenant-scope';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { BookingsService } from './bookings.service';

/**
 * Public HTTP endpoints of a business booking page (`/api/public/businesses/:slug`).
 *
 * @remarks `GET /` and `GET /availability` are marked `@Public()` and expose only active halls and public
 * projections; `POST /bookings` requires an authenticated client session (`AuthGuard`), takes the client phone
 * from the session and creates a `source: 'public'` booking. The public pricing quote lives in
 * `PublicPricingController`. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
 */
@Controller('public/businesses/:slug')
export class PublicBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  /**
   * `GET /api/public/businesses/:slug` — public business profile with active halls, schedules and base rates.
   *
   * @param slug - Public business slug.
   * @returns `{ name, slug, timezone, halls: [{ id, name, description, capacity, baseHourlyRate, schedule }] }`.
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug.
   * @remarks No personal data, owner phones or pricing rules are returned. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
   */
  @Public()
  @Get()
  getPublicBusiness(@Param('slug') slug: string): Promise<PublicBusiness> {
    return this.bookingsService.getPublicBusiness(slug);
  }

  /**
   * `GET /api/public/businesses/:slug/availability?from=&to=&hallId=` — free intervals of active halls.
   *
   * @param slug - Public business slug.
   * @param availabilityQuery - Query validated by `availabilityQuerySchema` (`{ from, to, hallId? }`).
   * @returns Free intervals of active halls of the business (or the requested active hall).
   * @throws {DomainError} `BUSINESS_NOT_FOUND` for an unknown slug, `HALL_NOT_FOUND` for an inactive or foreign hall, `INVALID_TIME_RANGE` for an invalid or too long range.
   * @remarks Confirmed bookings only; no personal client data. See {@link http://localhost:3002/docs/features/public-booking#api | Public booking API}.
   */
  @Public()
  @Get('availability')
  getPublicAvailability(
    @Param('slug') slug: string,
    @Query({ schema: availabilityQuerySchema }) availabilityQuery: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    return this.bookingsService.getPublicAvailability(slug, availabilityQuery);
  }

  /**
   * `POST /api/public/businesses/:slug/bookings` — creates a public booking for the authenticated client.
   *
   * @param actor - Authenticated client injected by `@CurrentUser()` (phone is taken from the session).
   * @param slug - Public business slug.
   * @param bookingInput - Body validated by `createPublicBookingSchema` (`hallId`, `startsAt`, `endsAt`, `clientName`).
   * @returns Created confirmed booking with `201 Created`.
   * @throws {DomainError} `UNAUTHORIZED` without session, `BUSINESS_NOT_FOUND`, `HALL_NOT_FOUND`, `BOOKING_SLOT_TAKEN` (409), quote validation errors (`INVALID_TIME_RANGE`, `BOOKING_DURATION_OUT_OF_RANGE`, `BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`).
   * @remarks Not marked `@Public()`: requires a session cookie. `promoCode` is ignored until stage 8. See {@link http://localhost:3002/docs/features/public-booking#flow | Public booking flow}.
   */
  @Post('bookings')
  @HttpCode(HttpStatus.CREATED)
  createPublicBooking(
    @CurrentUser() actor: RequestActor,
    @Param('slug') slug: string,
    @Body({ schema: createPublicBookingSchema }) bookingInput: CreatePublicBookingInput,
  ): Promise<Booking> {
    return this.bookingsService.createPublicBooking(actor, slug, bookingInput);
  }
}

import {
  type CancelBookingInput,
  type ClientBooking,
  cancelBookingSchema,
  type MyBookingsQuery,
  myBookingsQuerySchema,
} from '@booking/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import type { RequestActor } from '../../common/tenant/tenant-scope';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { BookingsService } from './bookings.service';

/**
 * Client account HTTP endpoints (`/api/me/bookings`): list, single booking and cancellation.
 *
 * @remarks Protected by the global `AuthGuard` (session cookie required): every query is scoped to
 * `client_user_id = actor.userId`, foreign bookings are hidden behind `404 BOOKING_NOT_FOUND`. See
 * {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
 */
@Controller('me/bookings')
export class MeBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  /**
   * `GET /api/me/bookings?filter=upcoming|past|cancelled` — bookings of the client across all businesses.
   *
   * @param actor - Authenticated client injected by `@CurrentUser()`.
   * @param bookingsQuery - Query validated by `myBookingsQuerySchema`; `filter` defaults to `upcoming`.
   * @returns Client bookings with business and hall names, sorted by tab (`upcoming` ascending, others descending).
   * @throws {DomainError} `VALIDATION_FAILED` for an unknown filter value.
   * @remarks See {@link http://localhost:3002/docs/features/client-account#filters | Client account filters}.
   */
  @Get()
  listMyBookings(
    @CurrentUser() actor: RequestActor,
    @Query({ schema: myBookingsQuerySchema }) bookingsQuery: MyBookingsQuery,
  ): Promise<ClientBooking[]> {
    return this.bookingsService.listMyBookings(actor, bookingsQuery);
  }

  /**
   * `GET /api/me/bookings/:bookingId` — one booking of the client.
   *
   * @param actor - Authenticated client injected by `@CurrentUser()`.
   * @param bookingId - Booking id from the route.
   * @returns Client booking with business and hall names.
   * @throws {DomainError} `BOOKING_NOT_FOUND` when the booking is missing, malformed or belongs to another user.
   * @remarks See {@link http://localhost:3002/docs/features/client-account#api | Client account API}.
   */
  @Get(':bookingId')
  getMyBooking(
    @CurrentUser() actor: RequestActor,
    @Param('bookingId') bookingId: string,
  ): Promise<ClientBooking> {
    return this.bookingsService.getMyBooking(actor, bookingId);
  }

  /**
   * `POST /api/me/bookings/:bookingId/cancel` — cancels an own confirmed booking before it starts.
   *
   * @param actor - Authenticated client injected by `@CurrentUser()`.
   * @param bookingId - Booking id from the route.
   * @param cancelInput - Body validated by `cancelBookingSchema` (`{ reason? }`).
   * @returns Cancelled client booking with `200 OK`.
   * @throws {DomainError} `BOOKING_NOT_FOUND` for a foreign or missing booking; `INVALID_STATUS_TRANSITION` (409) when the booking is not confirmed or has already started.
   * @remarks The slot becomes free immediately; a `cancelled` event with `actorType: 'client'` is recorded. See {@link http://localhost:3002/docs/features/client-account#cancel | Client cancellation}.
   */
  @Post(':bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  cancelMyBooking(
    @CurrentUser() actor: RequestActor,
    @Param('bookingId') bookingId: string,
    @Body({ schema: cancelBookingSchema }) cancelInput: CancelBookingInput,
  ): Promise<ClientBooking> {
    return this.bookingsService.cancelMyBooking(actor, bookingId, cancelInput);
  }
}

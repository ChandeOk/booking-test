import {
  type IncomingBookingCancel,
  type IncomingBookingStatusUpdate,
  type IncomingMutationResponse,
  incomingBookingCancelSchema,
  incomingBookingStatusUpdateSchema,
} from '@booking/contracts';
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { INCOMING_API_RATE_LIMIT } from '../../common/security/rate-limit.config';
import { RateLimit } from '../../common/security/rate-limit.decorator';
import type { IntegrationActor } from '../../common/tenant/tenant-scope';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentIntegration } from './decorators/current-integration.decorator';
import { ApiKeyGuard } from './guards/api-key.guard';
import { IncomingIntegrationsService } from './incoming-integrations.service';

/**
 * Incoming integration API for external systems under `/api/integrations/v1/bookings`.
 *
 * @remarks Routes are `@Public()` for the session-based global `AuthGuard` and protected by `ApiKeyGuard`
 * (`X-Api-Key`). Every mutation requires the `Idempotency-Key` header: the same key and request replay the stored
 * response (`Idempotency-Replayed: true`), the same key with a different request → `409 IDEMPOTENCY_KEY_REUSED`,
 * missing key → `400 IDEMPOTENCY_KEY_REQUIRED`. Bookings of other businesses are hidden behind
 * `404 BOOKING_NOT_FOUND`. See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
@Controller('integrations/v1/bookings')
@Public()
@RateLimit(INCOMING_API_RATE_LIMIT)
@UseGuards(ApiKeyGuard)
export class IncomingIntegrationsController {
  constructor(private readonly incomingIntegrationsService: IncomingIntegrationsService) {}

  /**
   * `PATCH /api/integrations/v1/bookings/:bookingId/status` — `confirmed` → `completed` or `no_show`.
   *
   * @param integrationActor - Business and API key id resolved by `ApiKeyGuard`.
   * @param bookingId - Booking id from the route.
   * @param idempotencyKey - `Idempotency-Key` header.
   * @param statusInput - Body validated by `incomingBookingStatusUpdateSchema` `{ status }`.
   * @param response - Express response used to set `Idempotency-Replayed: true` on replay.
   * @returns `incomingMutationResponseSchema` `{ booking, changed }` with `200 OK`.
   * @throws {DomainError} `INVALID_API_KEY` (401), `IDEMPOTENCY_KEY_REQUIRED` (400), `BOOKING_NOT_FOUND` (404), `INVALID_STATUS_TRANSITION` (409), `IDEMPOTENCY_KEY_REUSED` (409).
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#endpoints | Incoming API endpoints}.
   */
  @Patch(':bookingId/status')
  @HttpCode(HttpStatus.OK)
  async updateBookingStatus(
    @CurrentIntegration() integrationActor: IntegrationActor,
    @Param('bookingId') bookingId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body({ schema: incomingBookingStatusUpdateSchema })
    statusInput: IncomingBookingStatusUpdate,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IncomingMutationResponse> {
    const mutationResult = await this.incomingIntegrationsService.updateBookingStatus(
      integrationActor,
      bookingId,
      statusInput,
      idempotencyKey,
    );
    if (mutationResult.isReplayed) {
      response.setHeader('Idempotency-Replayed', 'true');
    }
    return mutationResult.response;
  }

  /**
   * `POST /api/integrations/v1/bookings/:bookingId/cancel` — cancels a booking from the external system.
   *
   * @param integrationActor - Business and API key id resolved by `ApiKeyGuard`.
   * @param bookingId - Booking id from the route.
   * @param idempotencyKey - `Idempotency-Key` header.
   * @param cancelInput - Body validated by `incomingBookingCancelSchema` `{ reason? }`.
   * @param response - Express response used to set `Idempotency-Replayed: true` on replay.
   * @returns `incomingMutationResponseSchema` `{ booking, changed }` with `200 OK`.
   * @throws {DomainError} `INVALID_API_KEY` (401), `IDEMPOTENCY_KEY_REQUIRED` (400), `BOOKING_NOT_FOUND` (404), `INVALID_STATUS_TRANSITION` (409), `IDEMPOTENCY_KEY_REUSED` (409).
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#endpoints | Incoming API endpoints}.
   */
  @Post(':bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelBooking(
    @CurrentIntegration() integrationActor: IntegrationActor,
    @Param('bookingId') bookingId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body({ schema: incomingBookingCancelSchema }) cancelInput: IncomingBookingCancel,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IncomingMutationResponse> {
    const mutationResult = await this.incomingIntegrationsService.cancelBooking(
      integrationActor,
      bookingId,
      cancelInput,
      idempotencyKey,
    );
    if (mutationResult.isReplayed) {
      response.setHeader('Idempotency-Replayed', 'true');
    }
    return mutationResult.response;
  }
}

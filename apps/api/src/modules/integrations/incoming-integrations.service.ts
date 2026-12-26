import {
  type IncomingBookingCancel,
  type IncomingBookingStatusUpdate,
  type IncomingMutationResponse,
  idempotencyKeySchema,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { IntegrationActor } from '../../common/tenant/tenant-scope';
import { buildIncomingRequestHash } from './domain/incoming-rules';
import {
  IncomingIntegrationsRepository,
  type IncomingMutationOutcome,
} from './incoming-integrations.repository';

/**
 * Result of an incoming mutation request.
 *
 * @remarks `isReplayed` is `true` when the response was loaded from `idempotency_keys` instead of executing again
 * (`Idempotency-Replayed: true` response header). See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export interface IncomingMutationResult {
  readonly response: IncomingMutationResponse;
  readonly isReplayed: boolean;
}

function parseIdempotencyKey(rawIdempotencyKey: string | undefined): string {
  const parsedKey = idempotencyKeySchema.safeParse(rawIdempotencyKey ?? '');
  if (!parsedKey.success) {
    throw new DomainError('IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required');
  }
  return parsedKey.data;
}

function parseBookingId(bookingId: string): string {
  const parsedBookingId = uuidSchema.safeParse(bookingId);
  if (!parsedBookingId.success) {
    throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
  }
  return parsedBookingId.data;
}

function mapMutationOutcome(outcome: IncomingMutationOutcome): IncomingMutationResult {
  switch (outcome.kind) {
    case 'not_found':
      throw new DomainError('BOOKING_NOT_FOUND', 'Booking not found');
    case 'key_conflict':
      throw new DomainError(
        'IDEMPOTENCY_KEY_REUSED',
        'Idempotency-Key was already used with a different request',
      );
    case 'replayed':
      return { response: outcome.responseBody, isReplayed: true };
    case 'applied':
      return { response: outcome.responseBody, isReplayed: false };
  }
}

/**
 * Incoming integration use cases: external status change and cancellation with mandatory `Idempotency-Key`.
 *
 * @remarks The acting business comes from the API key (`integrationActor.businessId`), so bookings of other businesses
 * are hidden behind `404 BOOKING_NOT_FOUND`. Missing or blank `Idempotency-Key` → `400 IDEMPOTENCY_KEY_REQUIRED`; the
 * same key with a different body, booking or action → `409 IDEMPOTENCY_KEY_REUSED`; the same key with the same request
 * returns the stored response (`Idempotency-Replayed: true`); a target status already reached with a new key returns
 * `200` with `changed: false` without a new event. See
 * {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
@Injectable()
export class IncomingIntegrationsService {
  constructor(private readonly incomingIntegrationsRepository: IncomingIntegrationsRepository) {}

  /**
   * Moves a booking of the API key's business to `completed` or `no_show`.
   *
   * @param integrationActor - Business and API key id resolved by `ApiKeyGuard`.
   * @param bookingId - Booking id from the route.
   * @param statusInput - Validated `incomingBookingStatusUpdateSchema` body `{ status }`.
   * @param rawIdempotencyKey - Raw `Idempotency-Key` header value.
   * @returns Response `{ booking, changed }` and whether it was replayed from the idempotency store.
   * @throws {DomainError} `IDEMPOTENCY_KEY_REQUIRED` (400), `BOOKING_NOT_FOUND` (404), `INVALID_STATUS_TRANSITION` (409) for terminal statuses other than the target, `IDEMPOTENCY_KEY_REUSED` (409).
   * @remarks Writes `booking_events` with `actor_type = 'external'`, `type = 'status_changed'` and enqueues `booking.updated` for active subscribed webhook endpoints. See {@link http://localhost:3002/docs/integrations/incoming-api#endpoints | Incoming API endpoints}.
   */
  async updateBookingStatus(
    integrationActor: IntegrationActor,
    bookingId: string,
    statusInput: IncomingBookingStatusUpdate,
    rawIdempotencyKey: string | undefined,
  ): Promise<IncomingMutationResult> {
    const idempotencyKey = parseIdempotencyKey(rawIdempotencyKey);
    const parsedBookingId = parseBookingId(bookingId);
    const requestHash = buildIncomingRequestHash({
      method: 'PATCH',
      path: `/api/integrations/v1/bookings/${parsedBookingId}/status`,
      body: statusInput,
    });
    const outcome = await this.incomingIntegrationsRepository.applyMutation({
      businessId: integrationActor.businessId,
      bookingId: parsedBookingId,
      idempotencyKey,
      requestHash,
      action: 'status',
      targetStatus: statusInput.status,
      reason: null,
      apiKeyId: integrationActor.apiKeyId,
      now: new Date(),
    });
    return mapMutationOutcome(outcome);
  }

  /**
   * Cancels a booking of the API key's business from the external system.
   *
   * @param integrationActor - Business and API key id resolved by `ApiKeyGuard`.
   * @param bookingId - Booking id from the route.
   * @param cancelInput - Validated `incomingBookingCancelSchema` body `{ reason? }`.
   * @param rawIdempotencyKey - Raw `Idempotency-Key` header value.
   * @returns Response `{ booking, changed }` and whether it was replayed from the idempotency store.
   * @throws {DomainError} `IDEMPOTENCY_KEY_REQUIRED` (400), `BOOKING_NOT_FOUND` (404), `INVALID_STATUS_TRANSITION` (409) when the booking is `completed` or `no_show`, `IDEMPOTENCY_KEY_REUSED` (409).
   * @remarks Frees the slot, sets `cancelled_at`, releases a promo redemption, writes `booking_events` with `actor_type = 'external'`, `type = 'cancelled'` and enqueues `booking.cancelled`. See {@link http://localhost:3002/docs/integrations/incoming-api#endpoints | Incoming API endpoints}.
   */
  async cancelBooking(
    integrationActor: IntegrationActor,
    bookingId: string,
    cancelInput: IncomingBookingCancel,
    rawIdempotencyKey: string | undefined,
  ): Promise<IncomingMutationResult> {
    const idempotencyKey = parseIdempotencyKey(rawIdempotencyKey);
    const parsedBookingId = parseBookingId(bookingId);
    const requestHash = buildIncomingRequestHash({
      method: 'POST',
      path: `/api/integrations/v1/bookings/${parsedBookingId}/cancel`,
      body: cancelInput,
    });
    const outcome = await this.incomingIntegrationsRepository.applyMutation({
      businessId: integrationActor.businessId,
      bookingId: parsedBookingId,
      idempotencyKey,
      requestHash,
      action: 'cancel',
      targetStatus: 'cancelled',
      reason: cancelInput.reason ?? null,
      apiKeyId: integrationActor.apiKeyId,
      now: new Date(),
    });
    return mapMutationOutcome(outcome);
  }
}

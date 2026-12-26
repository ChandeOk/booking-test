import type { IncomingMutationResponse } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DomainError } from '../../common/errors/domain-error';
import { DatabaseService } from '../../database/database.service';
import {
  bookingEvents,
  bookings,
  type IdempotencyKeyRow,
  idempotencyKeys,
  promoCodes,
  promoRedemptions,
} from '../../database/schema';
import { mapBookingRow } from '../bookings/booking.mapper';
import {
  decideIdempotencyReplay,
  decideIncomingBookingMutation,
  type IncomingTargetStatus,
} from './domain/incoming-rules';
import { enqueueBookingWebhookDeliveries } from './webhook-outbox';

/**
 * Input of {@link IncomingIntegrationsRepository.applyMutation}.
 *
 * @remarks `action` selects the booking event and outgoing webhook event: `status` writes `status_changed` + `booking.updated`, `cancel` writes `cancelled` + `booking.cancelled`. See {@link http://localhost:3002/docs/integrations/incoming-api#transitions | Incoming API transitions}.
 */
export interface IncomingMutationInput {
  readonly businessId: string;
  readonly bookingId: string;
  readonly idempotencyKey: string;
  readonly requestHash: string;
  readonly action: 'status' | 'cancel';
  readonly targetStatus: IncomingTargetStatus;
  readonly reason: string | null;
  readonly apiKeyId: string;
  readonly now: Date;
}

/**
 * Result of {@link IncomingIntegrationsRepository.applyMutation}.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export type IncomingMutationOutcome =
  | { readonly kind: 'not_found' }
  | { readonly kind: 'key_conflict' }
  | {
      readonly kind: 'replayed';
      readonly responseStatus: number;
      readonly responseBody: IncomingMutationResponse;
    }
  | {
      readonly kind: 'applied';
      readonly responseStatus: number;
      readonly responseBody: IncomingMutationResponse;
    };

class IdempotencyRaceSignal extends Error {
  constructor(readonly storedIdempotencyRow: IdempotencyKeyRow) {
    super('Idempotency key was stored concurrently');
  }
}

/**
 * Transactional repository of incoming integration mutations (`PATCH .../status`, `POST .../cancel`).
 *
 * @remarks One transaction locks the booking row (`SELECT ... FOR UPDATE`), checks the `idempotency_keys` record,
 * applies the status transition (updating the booking, writing `booking_events` with `actor_type = 'external'`,
 * releasing a promo redemption on external cancel and enqueuing the outgoing webhook event), and stores the response
 * under `(business_id, key)`. Concurrent requests with the same key serialize on the booking lock or on the unique
 * idempotency index (the losing transaction rolls back and replays the stored response). See
 * {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
@Injectable()
export class IncomingIntegrationsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Applies an incoming status change or cancellation idempotently inside a single transaction.
   *
   * @param mutationInput - Business id from the API key, booking id, idempotency key and request hash, action, target status, optional cancel reason, API key id and the request instant.
   * @returns Outcome: `applied` (changed now), `replayed` (stored response for the same key and request), `key_conflict` (same key, different request), `not_found` (booking is not in the key's business).
   * @throws {DomainError} `INVALID_STATUS_TRANSITION` (409) when the transition is not allowed (for example `cancelled → completed`).
   * @remarks A request whose target status is already reached returns `200` with `changed: false`, stores the idempotency record and writes neither `booking_events` nor outbox rows. See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
   */
  async applyMutation(mutationInput: IncomingMutationInput): Promise<IncomingMutationOutcome> {
    try {
      return await this.databaseService.db.transaction(async (transaction) => {
        const lockedBookingRows = await transaction
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.businessId, mutationInput.businessId),
              eq(bookings.id, mutationInput.bookingId),
            ),
          )
          .limit(1)
          .for('update');
        const existingBooking = lockedBookingRows[0];
        if (existingBooking === undefined) {
          return { kind: 'not_found' };
        }

        const storedKeyRows = await transaction
          .select()
          .from(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.businessId, mutationInput.businessId),
              eq(idempotencyKeys.key, mutationInput.idempotencyKey),
            ),
          )
          .limit(1);
        const storedKey = storedKeyRows[0];
        const replayDecision = decideIdempotencyReplay(
          storedKey?.requestHash ?? null,
          mutationInput.requestHash,
        );
        if (replayDecision === 'conflict') {
          return { kind: 'key_conflict' };
        }
        if (replayDecision === 'replay' && storedKey !== undefined) {
          return {
            kind: 'replayed',
            responseStatus: storedKey.responseStatus,
            responseBody: storedKey.responseBody as unknown as IncomingMutationResponse,
          };
        }

        const mutationDecision = decideIncomingBookingMutation(
          existingBooking.status,
          mutationInput.targetStatus,
        );
        if (mutationDecision === 'conflict') {
          throw new DomainError(
            'INVALID_STATUS_TRANSITION',
            `Booking status cannot be changed from ${existingBooking.status} to ${mutationInput.targetStatus}`,
          );
        }

        let finalBookingRow = existingBooking;
        if (mutationDecision === 'apply') {
          const updatedRows = await transaction
            .update(bookings)
            .set({
              status: mutationInput.targetStatus,
              version: sql`${bookings.version} + 1`,
              cancelledAt:
                mutationInput.action === 'cancel' ? mutationInput.now : existingBooking.cancelledAt,
              updatedAt: mutationInput.now,
            })
            .where(
              and(
                eq(bookings.businessId, mutationInput.businessId),
                eq(bookings.id, mutationInput.bookingId),
              ),
            )
            .returning();
          const updatedBooking = updatedRows[0];
          if (updatedBooking === undefined) {
            return { kind: 'not_found' };
          }
          finalBookingRow = updatedBooking;

          if (mutationInput.action === 'cancel') {
            const releasedRedemptions = await transaction
              .update(promoRedemptions)
              .set({ releasedAt: mutationInput.now })
              .where(
                and(
                  eq(promoRedemptions.bookingId, mutationInput.bookingId),
                  isNull(promoRedemptions.releasedAt),
                ),
              )
              .returning({ promoCodeId: promoRedemptions.promoCodeId });
            for (const releasedRedemption of releasedRedemptions) {
              await transaction
                .update(promoCodes)
                .set({
                  usedCount: sql`greatest(${promoCodes.usedCount} - 1, 0)`,
                  updatedAt: mutationInput.now,
                })
                .where(eq(promoCodes.id, releasedRedemption.promoCodeId));
            }

            await transaction.insert(bookingEvents).values({
              businessId: mutationInput.businessId,
              bookingId: mutationInput.bookingId,
              type: 'cancelled',
              actorType: 'external',
              actorUserId: null,
              payload: {
                reason: mutationInput.reason,
                previousStatus: existingBooking.status,
                status: 'cancelled',
                cancelledAt: mutationInput.now.toISOString(),
                cancelledBy: 'external',
                apiKeyId: mutationInput.apiKeyId,
                promoCodeId: existingBooking.promoCodeId,
              },
            });
          } else {
            await transaction.insert(bookingEvents).values({
              businessId: mutationInput.businessId,
              bookingId: mutationInput.bookingId,
              type: 'status_changed',
              actorType: 'external',
              actorUserId: null,
              payload: {
                previousStatus: existingBooking.status,
                status: mutationInput.targetStatus,
                changedBy: 'external',
                apiKeyId: mutationInput.apiKeyId,
              },
            });
          }

          await enqueueBookingWebhookDeliveries(transaction, {
            businessId: mutationInput.businessId,
            eventType: mutationInput.action === 'cancel' ? 'booking.cancelled' : 'booking.updated',
            booking: mapBookingRow(finalBookingRow),
            occurredAt: mutationInput.now,
          });
        }

        const responseBody: IncomingMutationResponse = {
          booking: mapBookingRow(finalBookingRow),
          changed: mutationDecision === 'apply',
        };
        const insertedKeyRows = await transaction
          .insert(idempotencyKeys)
          .values({
            businessId: mutationInput.businessId,
            key: mutationInput.idempotencyKey,
            requestHash: mutationInput.requestHash,
            responseStatus: 200,
            responseBody: responseBody as unknown as Record<string, unknown>,
          })
          .onConflictDoNothing({
            target: [idempotencyKeys.businessId, idempotencyKeys.key],
          })
          .returning();
        if (insertedKeyRows[0] === undefined) {
          const racedKeyRows = await transaction
            .select()
            .from(idempotencyKeys)
            .where(
              and(
                eq(idempotencyKeys.businessId, mutationInput.businessId),
                eq(idempotencyKeys.key, mutationInput.idempotencyKey),
              ),
            )
            .limit(1);
          const racedKey = racedKeyRows[0];
          if (racedKey !== undefined) {
            throw new IdempotencyRaceSignal(racedKey);
          }
        }

        return { kind: 'applied', responseStatus: 200, responseBody };
      });
    } catch (error) {
      if (error instanceof IdempotencyRaceSignal) {
        const replayDecision = decideIdempotencyReplay(
          error.storedIdempotencyRow.requestHash,
          mutationInput.requestHash,
        );
        if (replayDecision === 'conflict') {
          return { kind: 'key_conflict' };
        }
        return {
          kind: 'replayed',
          responseStatus: error.storedIdempotencyRow.responseStatus,
          responseBody: error.storedIdempotencyRow
            .responseBody as unknown as IncomingMutationResponse,
        };
      }
      throw error;
    }
  }
}

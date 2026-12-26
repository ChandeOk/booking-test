import type { WebhookDeliveryStatus, WebhookEventType } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import {
  type WebhookDeliveryRow,
  type WebhookEndpointRow,
  webhookDeliveries,
  webhookEndpoints,
} from '../../database/schema';

/**
 * Delivery row claimed for a single attempt together with its endpoint (URL, secret and activity flag).
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export interface ClaimedWebhookDelivery {
  readonly delivery: WebhookDeliveryRow;
  readonly endpoint: WebhookEndpointRow;
}

/**
 * Optional filters of the webhook delivery log.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export interface WebhookDeliveryFilter {
  readonly status?: WebhookDeliveryStatus;
  readonly eventType?: WebhookEventType;
}

/**
 * Repository of the transactional outbox / delivery log (`webhook_deliveries`).
 *
 * @remarks Rows are inserted in the booking transaction (`enqueueBookingWebhookDeliveries`); the worker claims due
 * `pending` rows with `FOR UPDATE SKIP LOCKED` and leases them (`attempts + 1`, `next_attempt_at = leaseUntil`) before
 * making the HTTP request, so concurrent workers do not deliver the same attempt and a crashed worker retries after
 * the lease expires. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
@Injectable()
export class WebhookDeliveriesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists deliveries of the business, optionally filtered by status and event type.
   *
   * @param businessId - Business id from the tenant scope.
   * @param deliveryFilter - Optional `status` and `eventType` filters.
   * @returns Delivery rows ordered by creation instant descending, then by id descending.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async listByBusiness(
    businessId: string,
    deliveryFilter: WebhookDeliveryFilter,
  ): Promise<WebhookDeliveryRow[]> {
    const listConditions = [eq(webhookDeliveries.businessId, businessId)];
    if (deliveryFilter.status !== undefined) {
      listConditions.push(eq(webhookDeliveries.status, deliveryFilter.status));
    }
    if (deliveryFilter.eventType !== undefined) {
      listConditions.push(eq(webhookDeliveries.eventType, deliveryFilter.eventType));
    }

    return this.databaseService.db
      .select()
      .from(webhookDeliveries)
      .where(and(...listConditions))
      .orderBy(desc(webhookDeliveries.createdAt), desc(webhookDeliveries.id));
  }

  /**
   * Finds a delivery of the business by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param deliveryId - Delivery id.
   * @returns Delivery row or `undefined` when the delivery does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async findById(businessId: string, deliveryId: string): Promise<WebhookDeliveryRow | undefined> {
    const deliveryRows = await this.databaseService.db
      .select()
      .from(webhookDeliveries)
      .where(
        and(eq(webhookDeliveries.businessId, businessId), eq(webhookDeliveries.id, deliveryId)),
      )
      .limit(1);

    return deliveryRows[0];
  }

  /**
   * Resets a `failed` delivery for manual redelivery with a fresh retry cycle.
   *
   * @param businessId - Business id from the tenant scope.
   * @param deliveryId - Delivery id.
   * @param retryAt - Instant when the worker may pick the delivery up.
   * @returns Updated row with `status: 'pending'`, `attempts: 0` and `next_attempt_at = retryAt`, or `undefined` when the delivery is missing or not `failed`.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#dead-letter | Dead letter and manual redelivery}.
   */
  async resetFailedForRetry(
    businessId: string,
    deliveryId: string,
    retryAt: Date,
  ): Promise<WebhookDeliveryRow | undefined> {
    const updatedRows = await this.databaseService.db
      .update(webhookDeliveries)
      .set({
        status: 'pending',
        attempts: 0,
        nextAttemptAt: retryAt,
        updatedAt: retryAt,
      })
      .where(
        and(
          eq(webhookDeliveries.businessId, businessId),
          eq(webhookDeliveries.id, deliveryId),
          eq(webhookDeliveries.status, 'failed'),
        ),
      )
      .returning();

    return updatedRows[0];
  }

  /**
   * Claims up to `limit` due `pending` deliveries and leases them for one delivery attempt.
   *
   * @param claimInput - `now` (due threshold), `leaseUntil` (temporary `next_attempt_at` while the attempt is in flight) and `limit`.
   * @returns Claimed deliveries with their endpoints; `attempts` is already incremented by one.
   * @remarks Selection uses `SELECT ... FOR UPDATE SKIP LOCKED` inside the claim transaction, so two workers never claim the same row. A row whose worker crashed while in flight becomes due again after `leaseUntil`. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  async claimDueDeliveries(claimInput: {
    readonly now: Date;
    readonly leaseUntil: Date;
    readonly limit: number;
  }): Promise<ClaimedWebhookDelivery[]> {
    return this.databaseService.db.transaction(async (transaction) => {
      const dueDeliveries = await transaction
        .select()
        .from(webhookDeliveries)
        .where(
          and(
            eq(webhookDeliveries.status, 'pending'),
            lte(webhookDeliveries.nextAttemptAt, claimInput.now),
          ),
        )
        .orderBy(asc(webhookDeliveries.nextAttemptAt), asc(webhookDeliveries.createdAt))
        .limit(claimInput.limit)
        .for('update', { skipLocked: true });

      if (dueDeliveries.length === 0) {
        return [];
      }

      const dueDeliveryIds = dueDeliveries.map((delivery) => delivery.id);
      const claimedDeliveries = await transaction
        .update(webhookDeliveries)
        .set({
          attempts: sql`${webhookDeliveries.attempts} + 1`,
          nextAttemptAt: claimInput.leaseUntil,
          updatedAt: claimInput.now,
        })
        .where(inArray(webhookDeliveries.id, dueDeliveryIds))
        .returning();

      const endpointIds = [...new Set(claimedDeliveries.map((delivery) => delivery.endpointId))];
      const endpoints = await transaction
        .select()
        .from(webhookEndpoints)
        .where(inArray(webhookEndpoints.id, endpointIds));
      const endpointById = new Map(endpoints.map((endpoint) => [endpoint.id, endpoint]));

      const claimedWithEndpoints: ClaimedWebhookDelivery[] = [];
      for (const delivery of claimedDeliveries) {
        const endpoint = endpointById.get(delivery.endpointId);
        if (endpoint !== undefined) {
          claimedWithEndpoints.push({ delivery, endpoint });
        }
      }
      return claimedWithEndpoints;
    });
  }

  /**
   * Marks a claimed delivery as successfully delivered.
   *
   * @param deliveryId - Delivery id.
   * @param deliveredInput - Delivery instant and HTTP response status (2xx).
   * @returns Updated delivery row or `undefined` when the row is missing.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  async markDelivered(
    deliveryId: string,
    deliveredInput: { readonly deliveredAt: Date; readonly responseStatus: number },
  ): Promise<WebhookDeliveryRow | undefined> {
    const updatedRows = await this.databaseService.db
      .update(webhookDeliveries)
      .set({
        status: 'delivered',
        deliveredAt: deliveredInput.deliveredAt,
        nextAttemptAt: deliveredInput.deliveredAt,
        lastResponseStatus: deliveredInput.responseStatus,
        lastError: null,
        updatedAt: deliveredInput.deliveredAt,
      })
      .where(eq(webhookDeliveries.id, deliveryId))
      .returning();

    return updatedRows[0];
  }

  /**
   * Records a failed delivery attempt: schedules a retry (`pending`) or moves the delivery to dead letter (`failed`).
   *
   * @param deliveryId - Delivery id.
   * @param failureInput - Failure instant, HTTP status (or `null` for network/timeout errors), error text and the next attempt instant (`null` → `failed`).
   * @returns Updated delivery row or `undefined` when the row is missing.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  async recordDeliveryAttemptFailure(
    deliveryId: string,
    failureInput: {
      readonly updatedAt: Date;
      readonly lastResponseStatus: number | null;
      readonly lastError: string;
      readonly nextAttemptAt: Date | null;
    },
  ): Promise<WebhookDeliveryRow | undefined> {
    const isDeadLetter = failureInput.nextAttemptAt === null;
    const updatedRows = await this.databaseService.db
      .update(webhookDeliveries)
      .set({
        status: isDeadLetter ? 'failed' : 'pending',
        nextAttemptAt: failureInput.nextAttemptAt ?? failureInput.updatedAt,
        lastResponseStatus: failureInput.lastResponseStatus,
        lastError: failureInput.lastError,
        updatedAt: failureInput.updatedAt,
      })
      .where(eq(webhookDeliveries.id, deliveryId))
      .returning();

    return updatedRows[0];
  }
}

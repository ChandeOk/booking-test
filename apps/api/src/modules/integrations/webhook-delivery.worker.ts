import type { BookingWebhookEvent } from '@booking/contracts';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { getEnv } from '../../config/env';
import { serializeWebhookEvent } from './domain/webhook-events';
import { calculateNextAttemptAt } from './domain/webhook-retry';
import { buildWebhookDeliveryHeaders, formatWebhookTimestamp } from './domain/webhook-signature';
import {
  type ClaimedWebhookDelivery,
  WebhookDeliveriesRepository,
} from './webhook-deliveries.repository';
import { WebhookDeliverySender } from './webhook-delivery.sender';

const CLAIM_LEASE_BUFFER_MS = 15_000;

/**
 * Interval worker that delivers pending webhook events from the transactional outbox.
 *
 * @remarks Started with the API process (`onModuleInit`) unless `WEBHOOK_WORKER_ENABLED=false` (or `NODE_ENV=test` with
 * the flag unset); the poll interval is `WEBHOOK_WORKER_INTERVAL_MS` (default 2 s), the HTTP timeout is
 * `WEBHOOK_DELIVERY_TIMEOUT_MS` (default 5 s) and the batch size is `WEBHOOK_DELIVERY_BATCH_SIZE` (default 10). Each
 * tick claims due `pending` rows with `FOR UPDATE SKIP LOCKED` and leases them for one attempt, signs the serialized
 * envelope with the endpoint secret and posts it; `2xx` marks the delivery `delivered`, anything else schedules the
 * next attempt (5 s → 30 s → 2 min → 10 min → 30 min) or moves it to `failed` (dead letter) after 6 attempts. Pending
 * deliveries of a deactivated endpoint are marked `failed` with `Webhook endpoint is inactive`. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks | Outgoing webhooks}.
 */
@Injectable()
export class WebhookDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookDeliveryWorker.name);
  private intervalHandle: NodeJS.Timeout | undefined;
  private isRunning = false;

  constructor(
    private readonly webhookDeliveriesRepository: WebhookDeliveriesRepository,
    private readonly webhookDeliverySender: WebhookDeliverySender,
  ) {}

  /**
   * Starts the interval timer when the worker is enabled by configuration.
   *
   * @remarks Logs the configured interval; skipped when `WEBHOOK_WORKER_ENABLED=false` or during tests. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  onModuleInit(): void {
    const apiEnv = getEnv();
    const isEnabled = apiEnv.WEBHOOK_WORKER_ENABLED ?? apiEnv.NODE_ENV !== 'test';
    if (!isEnabled) {
      return;
    }
    this.intervalHandle = setInterval(() => {
      void this.runOnce();
    }, apiEnv.WEBHOOK_WORKER_INTERVAL_MS);
    this.intervalHandle.unref();
    this.logger.log(
      `Webhook delivery worker started (interval ${apiEnv.WEBHOOK_WORKER_INTERVAL_MS} ms, timeout ${apiEnv.WEBHOOK_DELIVERY_TIMEOUT_MS} ms)`,
    );
  }

  /**
   * Stops the interval timer when the application shuts down.
   *
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  onModuleDestroy(): void {
    if (this.intervalHandle !== undefined) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = undefined;
    }
  }

  /**
   * Runs one worker tick: claims and delivers due deliveries until the queue is empty or the batch is not full.
   *
   * @returns Promise resolved when the tick finishes; overlapping ticks are skipped while a tick is in progress.
   * @remarks Never throws: repository or network errors are logged and retried on the next tick. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
   */
  async runOnce(): Promise<void> {
    if (this.isRunning) {
      return;
    }
    this.isRunning = true;
    try {
      const apiEnv = getEnv();
      while (true) {
        const tickNow = new Date();
        const leaseUntil = new Date(
          tickNow.getTime() + apiEnv.WEBHOOK_DELIVERY_TIMEOUT_MS + CLAIM_LEASE_BUFFER_MS,
        );
        const claimedDeliveries = await this.webhookDeliveriesRepository.claimDueDeliveries({
          now: tickNow,
          leaseUntil,
          limit: apiEnv.WEBHOOK_DELIVERY_BATCH_SIZE,
        });
        if (claimedDeliveries.length === 0) {
          break;
        }
        for (const claimedDelivery of claimedDeliveries) {
          await this.deliverClaimedDelivery(claimedDelivery, apiEnv.WEBHOOK_DELIVERY_TIMEOUT_MS);
        }
        if (claimedDeliveries.length < apiEnv.WEBHOOK_DELIVERY_BATCH_SIZE) {
          break;
        }
      }
    } catch (error) {
      const errorDetails = error instanceof Error ? error.stack : String(error);
      this.logger.error('Webhook delivery tick failed', errorDetails);
    } finally {
      this.isRunning = false;
    }
  }

  private async deliverClaimedDelivery(
    claimedDelivery: ClaimedWebhookDelivery,
    timeoutMs: number,
  ): Promise<void> {
    const { delivery, endpoint } = claimedDelivery;
    if (!endpoint.isActive) {
      const failedAt = new Date();
      await this.webhookDeliveriesRepository.recordDeliveryAttemptFailure(delivery.id, {
        updatedAt: failedAt,
        lastResponseStatus: null,
        lastError: 'Webhook endpoint is inactive',
        nextAttemptAt: null,
      });
      this.logger.warn(
        `Webhook delivery ${delivery.id} failed: endpoint ${endpoint.id} is inactive`,
      );
      return;
    }

    const rawBody = serializeWebhookEvent(delivery.payload as unknown as BookingWebhookEvent);
    const timestamp = formatWebhookTimestamp(new Date());
    const headers = buildWebhookDeliveryHeaders({
      eventId: delivery.eventId,
      timestamp,
      secret: endpoint.secret,
      rawBody,
    });
    const sendResult = await this.webhookDeliverySender.send({
      url: endpoint.url,
      headers,
      body: rawBody,
      timeoutMs,
    });

    if (sendResult.isSuccess) {
      const deliveredAt = new Date();
      await this.webhookDeliveriesRepository.markDelivered(delivery.id, {
        deliveredAt,
        responseStatus: sendResult.status ?? 0,
      });
      this.logger.log(
        `Webhook delivery ${delivery.id} (${delivery.eventType}) delivered to ${endpoint.url} on attempt ${delivery.attempts}`,
      );
      return;
    }

    const failedAt = new Date();
    const nextAttemptAt = calculateNextAttemptAt(delivery.attempts, failedAt);
    const lastError = sendResult.error ?? 'Webhook delivery failed';
    await this.webhookDeliveriesRepository.recordDeliveryAttemptFailure(delivery.id, {
      updatedAt: failedAt,
      lastResponseStatus: sendResult.status,
      lastError,
      nextAttemptAt,
    });
    if (nextAttemptAt === null) {
      this.logger.error(
        `Webhook delivery ${delivery.id} (${delivery.eventType}) moved to dead letter after ${delivery.attempts} attempts: ${lastError}`,
      );
      return;
    }
    this.logger.warn(
      `Webhook delivery ${delivery.id} attempt ${delivery.attempts} failed (${lastError}); next attempt at ${nextAttemptAt.toISOString()}`,
    );
  }
}

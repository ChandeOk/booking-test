import { randomUUID } from 'node:crypto';
import type { Booking, WebhookEventType } from '@booking/contracts';
import { and, eq } from 'drizzle-orm';
import type { DatabaseService } from '../../database/database.service';
import { webhookDeliveries, webhookEndpoints } from '../../database/schema';
import { buildBookingWebhookEvent } from './domain/webhook-events';

/**
 * Drizzle transaction handle used by the outbox fan-out helper.
 *
 * @remarks See {@link http://localhost:3002/docs/adr/003-transactional-outbox | ADR-003: transactional outbox}.
 */
export type IntegrationTransaction = Parameters<
  Parameters<DatabaseService['db']['transaction']>[0]
>[0];

/**
 * Enqueues one `webhook_deliveries` row per active endpoint subscribed to the event, inside the caller's transaction.
 *
 * @param transaction - Drizzle transaction that performs the booking change.
 * @param outboxInput - Business id, event type (`booking.created`, `booking.updated` or `booking.cancelled`), booking entity after the change and the occurrence instant.
 * @returns Number of delivery rows inserted (one per active subscribed endpoint).
 * @remarks Each delivery gets its own `event_id` (the envelope `id` sent in `X-Webhook-Id`), so two endpoints subscribed to the same event receive independently deduplicated envelopes. Inactive endpoints and endpoints not subscribed to the event type receive nothing. Because rows are inserted in the booking transaction, a rolled-back change leaves no deliveries. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#outbox | Outbox}.
 */
export async function enqueueBookingWebhookDeliveries(
  transaction: IntegrationTransaction,
  outboxInput: {
    readonly businessId: string;
    readonly eventType: WebhookEventType;
    readonly booking: Booking;
    readonly occurredAt: Date;
  },
): Promise<number> {
  const activeEndpoints = await transaction
    .select()
    .from(webhookEndpoints)
    .where(
      and(
        eq(webhookEndpoints.businessId, outboxInput.businessId),
        eq(webhookEndpoints.isActive, true),
      ),
    );

  const subscribedEndpoints = activeEndpoints.filter((endpoint) =>
    endpoint.events.includes(outboxInput.eventType),
  );

  for (const endpoint of subscribedEndpoints) {
    const eventId = randomUUID();
    const event = buildBookingWebhookEvent({
      eventId,
      type: outboxInput.eventType,
      occurredAt: outboxInput.occurredAt,
      businessId: outboxInput.businessId,
      booking: outboxInput.booking,
    });
    await transaction.insert(webhookDeliveries).values({
      id: randomUUID(),
      endpointId: endpoint.id,
      businessId: outboxInput.businessId,
      eventId,
      eventType: outboxInput.eventType,
      payload: event as unknown as Record<string, unknown>,
      status: 'pending',
      attempts: 0,
      nextAttemptAt: outboxInput.occurredAt,
    });
  }

  return subscribedEndpoints.length;
}

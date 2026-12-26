import type { Booking, BookingWebhookEvent, WebhookEventType } from '@booking/contracts';

/**
 * Input of {@link buildBookingWebhookEvent}.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#payload | Webhook event payload}.
 */
export interface BookingWebhookEventInput {
  readonly eventId: string;
  readonly type: WebhookEventType;
  readonly occurredAt: Date;
  readonly businessId: string;
  readonly booking: Booking;
}

/**
 * Builds the outgoing webhook event envelope `{ id, type, occurredAt, businessId, data: { booking } }`.
 *
 * @param eventInput - Unique event id (UUID, also used as `webhook_deliveries.event_id`), event type, occurrence instant, business id and the booking entity after the change.
 * @returns Envelope validated by `bookingWebhookEventSchema`.
 * @remarks `id` is sent in `X-Webhook-Id` and is unique per endpoint delivery, so receivers can deduplicate retries. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#payload | Webhook event payload}.
 */
export function buildBookingWebhookEvent(
  eventInput: BookingWebhookEventInput,
): BookingWebhookEvent {
  return {
    id: eventInput.eventId,
    type: eventInput.type,
    occurredAt: eventInput.occurredAt.toISOString(),
    businessId: eventInput.businessId,
    data: { booking: eventInput.booking },
  };
}

/**
 * Serializes an outgoing webhook event into the exact raw body that is signed and sent.
 *
 * @param event - Webhook event envelope stored in `webhook_deliveries.payload`.
 * @returns JSON string used both for `X-Webhook-Signature` and as the HTTP request body.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export function serializeWebhookEvent(event: BookingWebhookEvent): string {
  return JSON.stringify(event);
}

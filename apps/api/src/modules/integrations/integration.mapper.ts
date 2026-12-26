import type {
  ApiKey,
  WebhookDelivery,
  WebhookEndpoint,
  WebhookEndpointWithSecret,
} from '@booking/contracts';
import type { ApiKeyRow, WebhookDeliveryRow, WebhookEndpointRow } from '../../database/schema';

/**
 * Maps a webhook endpoint row to the API entity without its signing secret.
 *
 * @param endpointRow - Row of the `webhook_endpoints` table.
 * @returns Webhook endpoint entity returned by list, update and deactivate endpoints.
 * @remarks The secret is returned only by create and rotate-secret responses (`mapWebhookEndpointWithSecretRow`). See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export function mapWebhookEndpointRow(endpointRow: WebhookEndpointRow): WebhookEndpoint {
  return {
    id: endpointRow.id,
    businessId: endpointRow.businessId,
    url: endpointRow.url,
    events: [...endpointRow.events],
    isActive: endpointRow.isActive,
    createdAt: endpointRow.createdAt.toISOString(),
    updatedAt: endpointRow.updatedAt.toISOString(),
  };
}

/**
 * Maps a webhook endpoint row to the API entity with its signing secret.
 *
 * @param endpointRow - Row of the `webhook_endpoints` table.
 * @returns Webhook endpoint entity with `secret`; returned once on creation and secret rotation.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export function mapWebhookEndpointWithSecretRow(
  endpointRow: WebhookEndpointRow,
): WebhookEndpointWithSecret {
  return {
    ...mapWebhookEndpointRow(endpointRow),
    secret: endpointRow.secret,
  };
}

/**
 * Maps a webhook delivery row to the API entity with ISO timestamps.
 *
 * @param deliveryRow - Row of the `webhook_deliveries` table.
 * @returns Webhook delivery entity including the stored event envelope payload.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export function mapWebhookDeliveryRow(deliveryRow: WebhookDeliveryRow): WebhookDelivery {
  return {
    id: deliveryRow.id,
    endpointId: deliveryRow.endpointId,
    businessId: deliveryRow.businessId,
    eventId: deliveryRow.eventId,
    eventType: deliveryRow.eventType,
    payload: deliveryRow.payload,
    status: deliveryRow.status,
    attempts: deliveryRow.attempts,
    nextAttemptAt: deliveryRow.nextAttemptAt.toISOString(),
    lastResponseStatus: deliveryRow.lastResponseStatus,
    lastError: deliveryRow.lastError,
    deliveredAt: deliveryRow.deliveredAt === null ? null : deliveryRow.deliveredAt.toISOString(),
    createdAt: deliveryRow.createdAt.toISOString(),
    updatedAt: deliveryRow.updatedAt.toISOString(),
  };
}

/**
 * Maps an API key row to the API entity without the secret or its hash.
 *
 * @param apiKeyRow - Row of the `api_keys` table.
 * @returns API key metadata entity (`ApiKey`).
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
export function mapApiKeyRow(apiKeyRow: ApiKeyRow): ApiKey {
  return {
    id: apiKeyRow.id,
    businessId: apiKeyRow.businessId,
    name: apiKeyRow.name,
    keyPrefix: apiKeyRow.keyPrefix,
    lastUsedAt: apiKeyRow.lastUsedAt === null ? null : apiKeyRow.lastUsedAt.toISOString(),
    revokedAt: apiKeyRow.revokedAt === null ? null : apiKeyRow.revokedAt.toISOString(),
    createdAt: apiKeyRow.createdAt.toISOString(),
  };
}

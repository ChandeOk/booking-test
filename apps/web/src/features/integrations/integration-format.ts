import type { WebhookDeliveryStatus, WebhookEventType } from '@booking/contracts';
import { DateTime } from 'luxon';

/**
 * Russian labels of outgoing webhook event types.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#events | Webhook events}.
 */
export const WEBHOOK_EVENT_LABELS: Record<WebhookEventType, string> = {
  'booking.created': 'Создание брони',
  'booking.updated': 'Изменение / перенос',
  'booking.cancelled': 'Отмена брони',
};

/**
 * Russian labels of webhook delivery statuses.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export const WEBHOOK_DELIVERY_STATUS_LABELS: Record<WebhookDeliveryStatus, string> = {
  pending: 'Ожидает',
  delivered: 'Доставлено',
  failed: 'Ошибка (dead letter)',
};

/**
 * Formats a UTC ISO instant as local date and time in the business timezone.
 *
 * @param isoInstant - ISO-8601 timestamp or `null`.
 * @param businessTimeZone - IANA timezone of the business.
 * @returns Local `dd.MM.yyyy HH:mm` label or `—` for `null`.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function formatIntegrationDateTime(
  isoInstant: string | null,
  businessTimeZone: string,
): string {
  if (isoInstant === null) {
    return '—';
  }
  const localDateTime = DateTime.fromISO(isoInstant, { setZone: true }).setZone(businessTimeZone);
  if (!localDateTime.isValid) {
    return isoInstant;
  }
  return localDateTime.toFormat('dd.MM.yyyy HH:mm');
}

/**
 * Serializes a stored webhook payload or API response for display in a dialog.
 *
 * @param payload - JSON-compatible value.
 * @returns Pretty-printed JSON string.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function formatIntegrationJson(payload: unknown): string {
  return JSON.stringify(payload, null, 2) ?? 'null';
}

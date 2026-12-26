import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Header carrying the unique id of the webhook event (the envelope `id`).
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export const WEBHOOK_ID_HEADER = 'X-Webhook-Id';

/**
 * Header carrying the Unix timestamp (seconds) used in the signed string.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export const WEBHOOK_TIMESTAMP_HEADER = 'X-Webhook-Timestamp';

/**
 * Header carrying `sha256=<hex HMAC_SHA256(secret, timestamp + "." + rawBody)>`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export const WEBHOOK_SIGNATURE_HEADER = 'X-Webhook-Signature';

/**
 * Formats a send instant as a Unix timestamp in whole seconds for `X-Webhook-Timestamp`.
 *
 * @param timestampInstant - Instant of the delivery attempt.
 * @returns Decimal Unix timestamp string (seconds since epoch).
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export function formatWebhookTimestamp(timestampInstant: Date): string {
  return String(Math.floor(timestampInstant.getTime() / 1000));
}

/**
 * Creates the `X-Webhook-Signature` header value for a webhook delivery.
 *
 * @param secret - Signing secret of the endpoint (shown once on creation or rotation).
 * @param timestamp - Value of `X-Webhook-Timestamp` (Unix seconds as a string).
 * @param rawBody - Exact request body string that is sent over HTTP.
 * @returns `sha256=<hex>` where the digest is `HMAC_SHA256(secret, timestamp + "." + rawBody)`.
 * @remarks The same function is used by `apps/mock-external` verification logic and the unit test with a deterministic vector. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export function createWebhookSignature(secret: string, timestamp: string, rawBody: string): string {
  const signatureHex = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `sha256=${signatureHex}`;
}

/**
 * Verifies an `X-Webhook-Signature` header value against the raw body and timestamp.
 *
 * @param secret - Signing secret of the endpoint.
 * @param timestamp - Value of `X-Webhook-Timestamp`.
 * @param rawBody - Exact request body string received over HTTP.
 * @param signatureHeader - Value of `X-Webhook-Signature`.
 * @returns `true` when the signature matches the expected HMAC in constant time.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signatureHeader: string,
): boolean {
  const expectedSignature = Buffer.from(createWebhookSignature(secret, timestamp, rawBody));
  const receivedSignature = Buffer.from(signatureHeader);
  if (expectedSignature.length !== receivedSignature.length) {
    return false;
  }
  return timingSafeEqual(expectedSignature, receivedSignature);
}

/**
 * Builds the HTTP headers of an outgoing webhook delivery, including the signature.
 *
 * @param headerInput - Event id, timestamp string, endpoint secret and raw body string.
 * @returns Header map with `Content-Type`, `X-Webhook-Id`, `X-Webhook-Timestamp` and `X-Webhook-Signature`.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export function buildWebhookDeliveryHeaders(headerInput: {
  readonly eventId: string;
  readonly timestamp: string;
  readonly secret: string;
  readonly rawBody: string;
}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    [WEBHOOK_ID_HEADER]: headerInput.eventId,
    [WEBHOOK_TIMESTAMP_HEADER]: headerInput.timestamp,
    [WEBHOOK_SIGNATURE_HEADER]: createWebhookSignature(
      headerInput.secret,
      headerInput.timestamp,
      headerInput.rawBody,
    ),
  };
}

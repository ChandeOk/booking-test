import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Creates the expected `X-Webhook-Signature` value for a received webhook body.
 *
 * @param secret - Signing secret configured on the UI page or via `WEBHOOK_SECRET`.
 * @param timestamp - Value of `X-Webhook-Timestamp`.
 * @param rawBody - Exact raw request body string.
 * @returns `sha256=<hex HMAC_SHA256(secret, timestamp + "." + rawBody)>`.
 * @remarks Mirrors the platform signing algorithm. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
 */
export function createMockWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
): string {
  const signatureHex = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `sha256=${signatureHex}`;
}

/**
 * Verifies an incoming webhook signature in constant time.
 *
 * @param secret - Expected signing secret.
 * @param timestamp - Value of `X-Webhook-Timestamp`.
 * @param rawBody - Exact raw request body string.
 * @param signatureHeader - Value of `X-Webhook-Signature` (empty string when missing).
 * @returns `true` when the signature matches.
 * @remarks See {@link http://localhost:3002/docs/integrations/mock-external#ui | Mock external webhook inbox}.
 */
export function verifyMockWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  signatureHeader: string,
): boolean {
  const expectedSignature = Buffer.from(createMockWebhookSignature(secret, timestamp, rawBody));
  const receivedSignature = Buffer.from(signatureHeader);
  if (expectedSignature.length !== receivedSignature.length) {
    return false;
  }
  return timingSafeEqual(expectedSignature, receivedSignature);
}

/**
 * Maximum number of delivery attempts before a delivery moves to the dead-letter status `failed`.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export const WEBHOOK_MAX_ATTEMPTS = 6;

/**
 * Exponential retry delays after failed attempts: 5 s → 30 s → 2 min → 10 min → 30 min.
 *
 * @remarks Index `0` is the delay after attempt 1 (before attempt 2), index `4` is the delay after attempt 5 (before attempt 6). There is no delay after attempt 6: the delivery becomes `failed`. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export const WEBHOOK_RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000, 1_800_000] as const;

/**
 * Returns the delay before the next attempt after a failed delivery attempt.
 *
 * @param failedAttemptNumber - 1-based number of attempts already made (`delivery.attempts` after the failed attempt).
 * @returns Delay in milliseconds, or `null` when the attempt limit (`WEBHOOK_MAX_ATTEMPTS = 6`) is reached and the delivery must become `failed`.
 * @throws {RangeError} When `failedAttemptNumber` is not a positive integer.
 * @remarks Retry delays: 5 s, 30 s, 2 min, 10 min, 30 min; after the 6th failed attempt `null` (dead letter). See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export function getWebhookRetryDelayMs(failedAttemptNumber: number): number | null {
  if (!Number.isInteger(failedAttemptNumber) || failedAttemptNumber < 1) {
    throw new RangeError('failedAttemptNumber must be a positive integer');
  }
  if (failedAttemptNumber >= WEBHOOK_MAX_ATTEMPTS) {
    return null;
  }
  return WEBHOOK_RETRY_DELAYS_MS[failedAttemptNumber - 1] ?? null;
}

/**
 * Calculates `next_attempt_at` after a failed delivery attempt.
 *
 * @param failedAttemptNumber - 1-based number of attempts already made.
 * @param failedAt - Instant when the failed attempt finished.
 * @returns Instant of the next attempt, or `null` when the delivery must become `failed` (dead letter).
 * @throws {RangeError} When `failedAttemptNumber` is not a positive integer.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#retries | Webhook retries}.
 */
export function calculateNextAttemptAt(failedAttemptNumber: number, failedAt: Date): Date | null {
  const retryDelayMs = getWebhookRetryDelayMs(failedAttemptNumber);
  if (retryDelayMs === null) {
    return null;
  }
  return new Date(failedAt.getTime() + retryDelayMs);
}

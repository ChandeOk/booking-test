import { createHash } from 'node:crypto';
import type { BookingStatus } from '@booking/contracts';

/**
 * Target status an incoming integration mutation can set on a booking.
 *
 * @remarks `completed` and `no_show` come from the status endpoint; `cancelled` comes from the cancel endpoint.
 * See {@link http://localhost:3002/docs/integrations/incoming-api#transitions | Incoming API transitions}.
 */
export type IncomingTargetStatus = 'completed' | 'no_show' | 'cancelled';

/**
 * Result of applying an incoming mutation to the current booking status.
 *
 * @remarks `apply` — status changes now; `noop` — target status already reached (`changed: false`); `conflict` — transition is not allowed (`409 INVALID_STATUS_TRANSITION`). See {@link http://localhost:3002/docs/integrations/incoming-api#transitions | Incoming API transitions}.
 */
export type IncomingMutationDecision = 'apply' | 'noop' | 'conflict';

/**
 * Decides how an incoming status change or cancellation applies to the current booking status.
 *
 * @param currentStatus - Current booking status loaded with `SELECT ... FOR UPDATE`.
 * @param targetStatus - Requested target status (`completed`, `no_show` or `cancelled`).
 * @returns `apply` when `currentStatus = confirmed`; `noop` when the booking already has the target status; `conflict` otherwise.
 * @remarks Transition matrix: `confirmed → completed | no_show | cancelled` applies; the same terminal status is an idempotent no-op; any other transition (for example `cancelled → completed` or `completed → no_show`) is a conflict. See {@link http://localhost:3002/docs/integrations/incoming-api#transitions | Incoming API transitions}.
 */
export function decideIncomingBookingMutation(
  currentStatus: BookingStatus,
  targetStatus: IncomingTargetStatus,
): IncomingMutationDecision {
  if (currentStatus === targetStatus) {
    return 'noop';
  }
  if (currentStatus === 'confirmed') {
    return 'apply';
  }
  return 'conflict';
}

function stableStringify(canonicalValue: unknown): string {
  if (canonicalValue === null || typeof canonicalValue !== 'object') {
    return JSON.stringify(canonicalValue);
  }
  if (Array.isArray(canonicalValue)) {
    return `[${canonicalValue.map((arrayEntry) => stableStringify(arrayEntry)).join(',')}]`;
  }
  const record = canonicalValue as Record<string, unknown>;
  const sortedKeys = Object.keys(record)
    .filter((recordKey) => record[recordKey] !== undefined)
    .sort();
  const serializedEntries = sortedKeys.map(
    (recordKey) => `${JSON.stringify(recordKey)}:${stableStringify(record[recordKey])}`,
  );
  return `{${serializedEntries.join(',')}}`;
}

/**
 * Builds the request hash stored with an `Idempotency-Key` to detect body or target changes.
 *
 * @param requestInput - HTTP method, request path (including the booking id) and parsed request body.
 * @returns Hex SHA-256 of `METHOD path\n<stable JSON body>`.
 * @remarks Object keys are sorted recursively, so `{ "a": 1, "b": 2 }` and `{ "b": 2, "a": 1 }` produce the same hash; a different booking, action or body produces a different hash (`409 IDEMPOTENCY_KEY_REUSED`). See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export function buildIncomingRequestHash(requestInput: {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}): string {
  const canonicalRequest = `${requestInput.method.toUpperCase()} ${requestInput.path}\n${stableStringify(requestInput.body)}`;
  return createHash('sha256').update(canonicalRequest).digest('hex');
}

/**
 * Result of comparing a stored idempotency record with the current request hash.
 *
 * @remarks `execute` — no record yet; `replay` — same key and same request, return the stored response; `conflict` — same key with a different request. See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export type IdempotencyReplayDecision = 'execute' | 'replay' | 'conflict';

/**
 * Decides whether an incoming request with an `Idempotency-Key` must execute, replay a stored response or fail.
 *
 * @param storedRequestHash - `request_hash` of the stored idempotency record, or `null`/`undefined` when the key is new.
 * @param requestHash - Hash of the current request built by {@link buildIncomingRequestHash}.
 * @returns `execute` for a new key, `replay` for the same key and request hash, `conflict` for the same key and a different request hash.
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#idempotency | Incoming API idempotency}.
 */
export function decideIdempotencyReplay(
  storedRequestHash: string | null | undefined,
  requestHash: string,
): IdempotencyReplayDecision {
  if (storedRequestHash === null || storedRequestHash === undefined) {
    return 'execute';
  }
  return storedRequestHash === requestHash ? 'replay' : 'conflict';
}

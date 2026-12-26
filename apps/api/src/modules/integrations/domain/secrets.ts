import { createHash, randomBytes } from 'node:crypto';

const WEBHOOK_SECRET_PREFIX = 'whsec_';
const API_KEY_PREFIX = 'hb_live_';
const API_KEY_DISPLAY_LENGTH = 12;

/**
 * Generates a random signing secret for a webhook endpoint.
 *
 * @returns Secret in the form `whsec_<48 hex characters>`; shown to the administrator once on creation or rotation.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export function generateWebhookSecret(): string {
  return `${WEBHOOK_SECRET_PREFIX}${randomBytes(24).toString('hex')}`;
}

/**
 * Generates a plain API key, its display prefix and its storage hash.
 *
 * @returns `{ secret, keyPrefix, keyHash }`: the plain secret (`hb_live_<base64url>`) is shown once, `keyPrefix` is the first 12 characters stored for display, `keyHash` is `sha256(secret)` in hex.
 * @remarks Only `keyPrefix` and `keyHash` are persisted (`api_keys`). See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
export function generateApiKeySecret(): {
  readonly secret: string;
  readonly keyPrefix: string;
  readonly keyHash: string;
} {
  const secret = `${API_KEY_PREFIX}${randomBytes(24).toString('base64url')}`;
  return {
    secret,
    keyPrefix: secret.slice(0, API_KEY_DISPLAY_LENGTH),
    keyHash: hashApiKeySecret(secret),
  };
}

/**
 * Hashes a plain API key for storage and lookup.
 *
 * @param secret - Plain `X-Api-Key` value.
 * @returns Hex SHA-256 of the secret.
 * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
export function hashApiKeySecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

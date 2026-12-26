import type { RateLimitOptions } from './rate-limit';

/**
 * OTP request rule: maximum 10 `POST /api/auth/otp/request` calls per client IP in 15 minutes.
 *
 * @remarks The per-phone 60-second cooldown and challenge attempt limit remain enforced in the auth module. See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export const OTP_REQUEST_RATE_LIMIT: RateLimitOptions = {
  name: 'otp-request',
  limit: 10,
  windowSeconds: 15 * 60,
  keyKind: 'client-ip',
};

/**
 * OTP verify rule: maximum 20 `POST /api/auth/otp/verify` calls per client IP in 15 minutes.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export const OTP_VERIFY_RATE_LIMIT: RateLimitOptions = {
  name: 'otp-verify',
  limit: 20,
  windowSeconds: 15 * 60,
  keyKind: 'client-ip',
};

/**
 * Incoming integration API rule: maximum 60 requests per API key (or client IP without a key) per minute.
 *
 * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
export const INCOMING_API_RATE_LIMIT: RateLimitOptions = {
  name: 'incoming-api',
  limit: 60,
  windowSeconds: 60,
  keyKind: 'api-key-or-ip',
};

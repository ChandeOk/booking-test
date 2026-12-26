import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Time-to-live of an OTP challenge in seconds (5 minutes).
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export const OTP_TTL_SECONDS = 300;

/**
 * Minimum delay between two OTP requests for the same phone in seconds.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

/**
 * Maximum number of verification attempts per OTP challenge.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export const OTP_MAX_ATTEMPTS = 5;

/**
 * Minimal fields of an OTP challenge required to decide whether a code is accepted.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export interface OtpChallengeSnapshot {
  readonly codeHash: string;
  readonly expiresAt: Date;
  readonly attempts: number;
  readonly consumedAt: Date | null;
}

/**
 * Outcome of checking a submitted OTP code against a challenge.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#errors | Auth errors}.
 */
export type OtpVerificationDecision =
  'verified' | 'code_mismatch' | 'expired' | 'too_many_attempts' | 'not_found' | 'already_used';

/**
 * Hashes an OTP code with a random salt for storage in `otp_challenges.code_hash`.
 *
 * @param code - Plain OTP code (4 digits in the prototype).
 * @returns Stored hash in the format `salt:sha256(salt + ":" + code)`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function createOtpCodeHash(code: string): string {
  const salt = randomBytes(16).toString('hex');
  const digest = createHash('sha256').update(`${salt}:${code}`).digest('hex');
  return `${salt}:${digest}`;
}

/**
 * Checks a submitted OTP code against a stored salted hash in constant time.
 *
 * @param code - Plain OTP code from the request.
 * @param storedHash - Value previously produced by {@link createOtpCodeHash}.
 * @returns `true` when the code matches; `false` for a mismatch or a malformed hash.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function verifyOtpCodeHash(code: string, storedHash: string): boolean {
  const [salt, expectedDigest] = storedHash.split(':');
  if (salt === undefined || expectedDigest === undefined) {
    return false;
  }

  const candidateDigest = createHash('sha256').update(`${salt}:${code}`).digest();
  const expectedBuffer = Buffer.from(expectedDigest, 'hex');
  if (candidateDigest.length !== expectedBuffer.length) {
    return false;
  }
  return timingSafeEqual(candidateDigest, expectedBuffer);
}

/**
 * Calculates the expiry instant of a new OTP challenge.
 *
 * @param now - Current instant.
 * @returns `now + OTP_TTL_SECONDS`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function calculateOtpExpiresAt(now: Date): Date {
  return new Date(now.getTime() + OTP_TTL_SECONDS * 1000);
}

/**
 * Tells whether an OTP challenge is expired at the given instant.
 *
 * @param expiresAt - Expiry instant stored on the challenge.
 * @param now - Current instant.
 * @returns `true` when `now >= expiresAt`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function isOtpChallengeExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

/**
 * Tells whether a new OTP request for the same phone is blocked by the resend cooldown.
 *
 * @param latestChallengeCreatedAt - Creation time of the latest challenge, `undefined` when there was none.
 * @param now - Current instant.
 * @returns `true` while less than {@link OTP_RESEND_COOLDOWN_SECONDS} have passed since the latest challenge.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function isOtpCooldownActive(
  latestChallengeCreatedAt: Date | undefined,
  now: Date,
): boolean {
  if (latestChallengeCreatedAt === undefined) {
    return false;
  }
  return now.getTime() - latestChallengeCreatedAt.getTime() < OTP_RESEND_COOLDOWN_SECONDS * 1000;
}

/**
 * Calculates how many seconds remain before the next OTP request is allowed.
 *
 * @param latestChallengeCreatedAt - Creation time of the latest challenge.
 * @param now - Current instant.
 * @returns Non-negative number of seconds (rounded up); `0` when the cooldown is over.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function getOtpRetryAfterSeconds(latestChallengeCreatedAt: Date, now: Date): number {
  const elapsedMilliseconds = now.getTime() - latestChallengeCreatedAt.getTime();
  const remainingMilliseconds = OTP_RESEND_COOLDOWN_SECONDS * 1000 - elapsedMilliseconds;
  return Math.max(0, Math.ceil(remainingMilliseconds / 1000));
}

/**
 * Tells whether a challenge still has verification attempts left.
 *
 * @param attempts - Failed attempts already recorded on the challenge.
 * @returns `true` while `attempts < OTP_MAX_ATTEMPTS`.
 * @remarks See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function hasOtpAttemptsLeft(attempts: number): boolean {
  return attempts < OTP_MAX_ATTEMPTS;
}

/**
 * Decides whether a submitted code is accepted for the latest challenge of a phone.
 *
 * @param challenge - Latest challenge snapshot, or `null` when no code was requested.
 * @param code - Plain OTP code from the request.
 * @param now - Current instant.
 * @returns Verification decision in priority order: missing → used → attempts exhausted → expired → code mismatch → verified.
 * @remarks Pure function tested in `otp.spec.ts`. See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
 */
export function decideOtpVerification(
  challenge: OtpChallengeSnapshot | null,
  code: string,
  now: Date,
): OtpVerificationDecision {
  if (challenge === null) {
    return 'not_found';
  }
  if (challenge.consumedAt !== null) {
    return 'already_used';
  }
  if (!hasOtpAttemptsLeft(challenge.attempts)) {
    return 'too_many_attempts';
  }
  if (isOtpChallengeExpired(challenge.expiresAt, now)) {
    return 'expired';
  }
  if (!verifyOtpCodeHash(code, challenge.codeHash)) {
    return 'code_mismatch';
  }
  return 'verified';
}

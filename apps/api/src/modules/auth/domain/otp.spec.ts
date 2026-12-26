import { describe, expect, it } from 'vitest';
import {
  calculateOtpExpiresAt,
  createOtpCodeHash,
  decideOtpVerification,
  getOtpRetryAfterSeconds,
  hasOtpAttemptsLeft,
  isOtpChallengeExpired,
  isOtpCooldownActive,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
  type OtpChallengeSnapshot,
  verifyOtpCodeHash,
} from './otp';

const now = new Date('2026-12-26T10:00:00.000Z');

function createChallengeSnapshot(
  overrides: Partial<OtpChallengeSnapshot> = {},
): OtpChallengeSnapshot {
  return {
    codeHash: createOtpCodeHash('0000'),
    expiresAt: calculateOtpExpiresAt(now),
    attempts: 0,
    consumedAt: null,
    ...overrides,
  };
}

describe('OTP code hashing', () => {
  it('verifies the original code and rejects another code', () => {
    const codeHash = createOtpCodeHash('0000');

    expect(codeHash).not.toContain('0000');
    expect(verifyOtpCodeHash('0000', codeHash)).toBe(true);
    expect(verifyOtpCodeHash('1234', codeHash)).toBe(false);
  });

  it('produces different hashes for the same code because of the random salt', () => {
    expect(createOtpCodeHash('0000')).not.toBe(createOtpCodeHash('0000'));
  });

  it('rejects malformed hashes', () => {
    expect(verifyOtpCodeHash('0000', 'not-a-hash')).toBe(false);
    expect(verifyOtpCodeHash('0000', 'salt:abcd')).toBe(false);
  });
});

describe('OTP expiry, attempts and cooldown', () => {
  it('expires the code 5 minutes after creation', () => {
    const expiresAt = calculateOtpExpiresAt(now);

    expect(expiresAt.toISOString()).toBe('2026-12-26T10:05:00.000Z');
    expect(isOtpChallengeExpired(expiresAt, new Date('2026-12-26T10:04:59.999Z'))).toBe(false);
    expect(isOtpChallengeExpired(expiresAt, new Date('2026-12-26T10:05:00.000Z'))).toBe(true);
  });

  it('tracks attempts left up to the limit', () => {
    expect(hasOtpAttemptsLeft(0)).toBe(true);
    expect(hasOtpAttemptsLeft(OTP_MAX_ATTEMPTS - 1)).toBe(true);
    expect(hasOtpAttemptsLeft(OTP_MAX_ATTEMPTS)).toBe(false);
    expect(hasOtpAttemptsLeft(OTP_MAX_ATTEMPTS + 1)).toBe(false);
  });

  it('blocks resend requests during the 60 second cooldown', () => {
    expect(isOtpCooldownActive(undefined, now)).toBe(false);
    expect(isOtpCooldownActive(now, now)).toBe(true);
    expect(isOtpCooldownActive(new Date('2026-12-26T09:59:30.000Z'), now)).toBe(true);
    expect(isOtpCooldownActive(new Date('2026-12-26T09:59:00.000Z'), now)).toBe(false);
    expect(isOtpCooldownActive(new Date('2026-12-26T09:58:00.000Z'), now)).toBe(false);
  });

  it('calculates retry-after seconds rounded up', () => {
    expect(getOtpRetryAfterSeconds(new Date('2026-12-26T09:59:30.000Z'), now)).toBe(
      OTP_RESEND_COOLDOWN_SECONDS / 2,
    );
    expect(getOtpRetryAfterSeconds(new Date('2026-12-26T09:59:00.500Z'), now)).toBe(1);
    expect(getOtpRetryAfterSeconds(new Date('2026-12-26T09:58:00.000Z'), now)).toBe(0);
    expect(OTP_TTL_SECONDS).toBe(300);
  });
});

describe('decideOtpVerification', () => {
  it('accepts the correct code for an active challenge', () => {
    expect(decideOtpVerification(createChallengeSnapshot(), '0000', now)).toBe('verified');
  });

  it('returns not_found when no challenge exists', () => {
    expect(decideOtpVerification(null, '0000', now)).toBe('not_found');
  });

  it('never accepts an already used challenge twice', () => {
    const consumedChallenge = createChallengeSnapshot({ consumedAt: now });

    expect(decideOtpVerification(consumedChallenge, '0000', now)).toBe('already_used');
    expect(decideOtpVerification(consumedChallenge, '9999', now)).toBe('already_used');
  });

  it('returns too_many_attempts even for the correct code after the limit', () => {
    const exhaustedChallenge = createChallengeSnapshot({ attempts: OTP_MAX_ATTEMPTS });

    expect(decideOtpVerification(exhaustedChallenge, '0000', now)).toBe('too_many_attempts');
  });

  it('returns expired for an outdated challenge even for the correct code', () => {
    const expiredChallenge = createChallengeSnapshot({
      expiresAt: new Date('2026-12-26T09:59:59.000Z'),
    });

    expect(decideOtpVerification(expiredChallenge, '0000', now)).toBe('expired');
  });

  it('returns code_mismatch for a wrong code before the limit', () => {
    expect(decideOtpVerification(createChallengeSnapshot({ attempts: 1 }), '1234', now)).toBe(
      'code_mismatch',
    );
  });
});

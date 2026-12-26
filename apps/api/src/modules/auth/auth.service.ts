import type { AuthSession, AuthUser, RequestOtpResponse } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { RequestActor } from '../../common/tenant/tenant-scope';
import { getEnv } from '../../config/env';
import { BusinessesRepository } from '../businesses/businesses.repository';
import {
  calculateOtpExpiresAt,
  createOtpCodeHash,
  decideOtpVerification,
  getOtpRetryAfterSeconds,
  isOtpCooldownActive,
  OTP_RESEND_COOLDOWN_SECONDS,
  type OtpVerificationDecision,
} from './domain/otp';
import { OtpRepository } from './otp.repository';
import { SessionService } from './session.service';
import { UsersRepository } from './users.repository';

/**
 * Result of a successful OTP verification: session payload for the response and the signed JWT for the cookie.
 *
 * @remarks Returned by {@link AuthService.verifyOtp}. See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
 */
export interface OtpVerificationResult {
  session: AuthSession;
  sessionToken: string;
}

/**
 * Authentication use cases: OTP request/verify (test code `0000`), session payloads for `verify` and `me`.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly otpRepository: OtpRepository,
    private readonly usersRepository: UsersRepository,
    private readonly businessesRepository: BusinessesRepository,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * Creates a new OTP challenge for the phone with the test code from `TEST_OTP_CODE` (default `0000`).
   *
   * @param phone - Phone normalized to `+7XXXXXXXXXX`.
   * @returns Challenge expiry instant and resend cooldown in seconds.
   * @throws {DomainError} `OTP_RESEND_COOLDOWN` with `details.retryAfterSeconds` while the 60 second cooldown is active.
   * @remarks The code itself is never returned by the API; the prototype accepts `0000`. See {@link http://localhost:3002/docs/features/auth#limits | OTP limits}.
   */
  async requestOtp(phone: string): Promise<RequestOtpResponse> {
    const now = new Date();
    const latestChallenge = await this.otpRepository.findLatestChallengeByPhone(phone);
    if (latestChallenge !== undefined && isOtpCooldownActive(latestChallenge.createdAt, now)) {
      const retryAfterSeconds = getOtpRetryAfterSeconds(latestChallenge.createdAt, now);
      throw new DomainError('OTP_RESEND_COOLDOWN', 'Please wait before requesting a new code', {
        retryAfterSeconds,
      });
    }

    const expiresAt = calculateOtpExpiresAt(now);
    const codeHash = createOtpCodeHash(getEnv().TEST_OTP_CODE);
    await this.otpRepository.createChallenge({ phone, codeHash, expiresAt });

    return {
      expiresAt: expiresAt.toISOString(),
      resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  /**
   * Verifies the OTP code against the latest challenge, creates the user on first sign-in and issues a session JWT.
   *
   * @param phone - Phone normalized to `+7XXXXXXXXXX`.
   * @param code - Submitted 4-digit OTP code.
   * @returns Session payload (`{ user, memberships }`) and the signed JWT for the `session` cookie.
   * @throws {DomainError} `OTP_INVALID_CODE`, `OTP_EXPIRED` or `OTP_TOO_MANY_ATTEMPTS` when the code cannot be accepted.
   * @remarks A wrong code increments `attempts`; a consumed challenge is never accepted twice. See {@link http://localhost:3002/docs/features/auth#flow | OTP flow}.
   */
  async verifyOtp(phone: string, code: string): Promise<OtpVerificationResult> {
    const now = new Date();
    const latestChallenge = await this.otpRepository.findLatestChallengeByPhone(phone);
    const verificationDecision = decideOtpVerification(latestChallenge ?? null, code, now);

    if (verificationDecision !== 'verified' || latestChallenge === undefined) {
      if (verificationDecision === 'code_mismatch' && latestChallenge !== undefined) {
        await this.otpRepository.incrementAttempts(latestChallenge.id);
      }
      throw this.createVerificationError(verificationDecision);
    }

    const isConsumed = await this.otpRepository.consumeChallenge(latestChallenge.id, now);
    if (!isConsumed) {
      throw new DomainError(
        'OTP_INVALID_CODE',
        'Verification code is invalid or has already been used',
      );
    }

    const user = await this.usersRepository.findOrCreateByPhone(phone);
    const memberships = await this.businessesRepository.listMembershipsForUser(user.id);
    const authUser: AuthUser = { id: user.id, phone: user.phone, name: user.name };
    const session: AuthSession = { user: authUser, memberships };
    const sessionToken = await this.sessionService.issueSessionToken(authUser);

    return { session, sessionToken };
  }

  /**
   * Loads the current user and memberships for the authenticated actor.
   *
   * @param actor - Authenticated actor from `request.actor` (JWT payload).
   * @returns Session payload `{ user, memberships }`.
   * @throws {DomainError} `UNAUTHORIZED` when the user from the token no longer exists.
   * @remarks Used by `GET /api/auth/me`. See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  async getSession(actor: RequestActor): Promise<AuthSession> {
    const user = await this.usersRepository.findById(actor.userId);
    if (user === undefined) {
      throw new DomainError('UNAUTHORIZED', 'Session is invalid');
    }
    const memberships = await this.businessesRepository.listMembershipsForUser(user.id);

    return {
      user: { id: user.id, phone: user.phone, name: user.name },
      memberships,
    };
  }

  private createVerificationError(decision: OtpVerificationDecision): DomainError {
    switch (decision) {
      case 'expired':
        return new DomainError('OTP_EXPIRED', 'Verification code has expired');
      case 'too_many_attempts':
        return new DomainError('OTP_TOO_MANY_ATTEMPTS', 'Too many verification attempts');
      case 'not_found':
        return new DomainError('OTP_INVALID_CODE', 'Verification code is invalid');
      case 'already_used':
        return new DomainError(
          'OTP_INVALID_CODE',
          'Verification code is invalid or has already been used',
        );
      case 'code_mismatch':
        return new DomainError('OTP_INVALID_CODE', 'Verification code is invalid');
      case 'verified':
        return new DomainError(
          'INTERNAL_ERROR',
          'Verification error cannot be created for a verified challenge',
        );
    }
  }
}

import {
  type AuthSession,
  type RequestOtpInput,
  type RequestOtpResponse,
  requestOtpSchema,
  type VerifyOtpInput,
  verifyOtpSchema,
} from '@booking/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  OTP_REQUEST_RATE_LIMIT,
  OTP_VERIFY_RATE_LIMIT,
} from '../../common/security/rate-limit.config';
import { RateLimit } from '../../common/security/rate-limit.decorator';
import type { RequestActor } from '../../common/tenant/tenant-scope';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { SessionService } from './session.service';

/**
 * HTTP endpoints of phone OTP authentication: request code, verify code, current session, logout.
 *
 * @remarks `POST /otp/request`, `POST /otp/verify` and `POST /logout` are public; `GET /me` requires a
 * valid `session` cookie (checked by the global `AuthGuard`). See {@link http://localhost:3002/docs/features/auth | Authentication}.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * `POST /api/auth/otp/request` — issues a new OTP challenge for the phone.
   *
   * @param otpRequest - Body validated by `requestOtpSchema` (phone is normalized to `+7XXXXXXXXXX`).
   * @returns `{ expiresAt, resendAfterSeconds }` with `200 OK`.
   * @remarks See {@link http://localhost:3002/docs/features/auth#flow | OTP flow}.
   */
  @Public()
  @RateLimit(OTP_REQUEST_RATE_LIMIT)
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  requestOtp(
    @Body({ schema: requestOtpSchema }) otpRequest: RequestOtpInput,
  ): Promise<RequestOtpResponse> {
    return this.authService.requestOtp(otpRequest.phone);
  }

  /**
   * `POST /api/auth/otp/verify` — verifies the code, sets the `session` cookie and returns the session payload.
   *
   * @param otpVerification - Body validated by `verifyOtpSchema`.
   * @param response - Express response used to set the httpOnly cookie.
   * @returns `{ user, memberships }` with `200 OK`.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  @Public()
  @RateLimit(OTP_VERIFY_RATE_LIMIT)
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Body({ schema: verifyOtpSchema }) otpVerification: VerifyOtpInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSession> {
    const verificationResult = await this.authService.verifyOtp(
      otpVerification.phone,
      otpVerification.code,
    );
    this.sessionService.setSessionCookie(response, verificationResult.sessionToken);
    return verificationResult.session;
  }

  /**
   * `POST /api/auth/logout` — clears the `session` cookie.
   *
   * @param response - Express response used to clear the cookie.
   * @remarks Public and idempotent: works without a session; returns `204 No Content`. See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Res({ passthrough: true }) response: Response): void {
    this.sessionService.clearSessionCookie(response);
  }

  /**
   * `GET /api/auth/me` — returns the current user and business memberships.
   *
   * @param actor - Authenticated actor injected by `@CurrentUser()`.
   * @returns `{ user, memberships }` with `200 OK`.
   * @remarks Protected by the global `AuthGuard`: without a valid cookie returns `401 UNAUTHORIZED`. See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  @Get('me')
  getCurrentSession(@CurrentUser() actor: RequestActor): Promise<AuthSession> {
    return this.authService.getSession(actor);
  }
}

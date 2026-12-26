import type { AuthUser } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { parseCookieHeader } from '../../common/http/cookie-header';
import type { RequestActor } from '../../common/tenant/tenant-scope';
import { getEnv } from '../../config/env';

/**
 * Name of the httpOnly cookie that carries the JWT session token.
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
 */
export const SESSION_COOKIE_NAME = 'session';

/**
 * Session lifetime in days (token `exp` and cookie `Max-Age`).
 *
 * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
 */
export const SESSION_TTL_DAYS = 30;

const SESSION_TTL_MILLISECONDS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

interface SessionTokenPayload {
  sub: string;
  phone: string;
}

/**
 * Issues and verifies JWT session tokens (`@nestjs/jwt`, HS256) and manages the `session` cookie.
 *
 * @remarks Stateless JWT: logout clears the cookie; the token stays valid until `exp` (30 days), so
 * `SESSION_SECRET` rotation invalidates all sessions. See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
 */
@Injectable()
export class SessionService {
  private readonly isCookieSecure: boolean;

  constructor(private readonly jwtService: JwtService) {
    const apiEnv = getEnv();
    this.isCookieSecure = apiEnv.COOKIE_SECURE ?? apiEnv.NODE_ENV === 'production';
  }

  /**
   * Signs a session JWT for the authenticated user.
   *
   * @param authUser - Authenticated user profile.
   * @returns Signed JWT with `sub` (user id) and `phone` claims.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  async issueSessionToken(authUser: AuthUser): Promise<string> {
    return this.jwtService.signAsync({ sub: authUser.id, phone: authUser.phone });
  }

  /**
   * Verifies a session JWT and extracts the request actor.
   *
   * @param sessionToken - JWT taken from the `session` cookie.
   * @returns Actor `{ userId, phone }` or `null` when the token is invalid, expired or malformed.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  async verifySessionToken(sessionToken: string): Promise<RequestActor | null> {
    try {
      const tokenPayload =
        await this.jwtService.verifyAsync<Partial<SessionTokenPayload>>(sessionToken);
      if (typeof tokenPayload.sub !== 'string' || typeof tokenPayload.phone !== 'string') {
        return null;
      }
      return { userId: tokenPayload.sub, phone: tokenPayload.phone };
    } catch {
      return null;
    }
  }

  /**
   * Extracts the raw session token from the request `Cookie` header.
   *
   * @param request - Incoming Express request.
   * @returns Session token or `null` when the cookie is missing or blank.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  extractSessionToken(request: Request): string | null {
    const cookieValues = parseCookieHeader(request.headers.cookie);
    const sessionToken = cookieValues[SESSION_COOKIE_NAME];
    if (sessionToken === undefined || sessionToken === '') {
      return null;
    }
    return sessionToken;
  }

  /**
   * Sets the httpOnly `session` cookie on the response.
   *
   * @param response - Outgoing Express response.
   * @param sessionToken - Signed session JWT.
   * @remarks Cookie flags: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=30 дней`; `Secure` включается по `COOKIE_SECURE` или `NODE_ENV=production`. See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  setSessionCookie(response: Response, sessionToken: string): void {
    response.cookie(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isCookieSecure,
      maxAge: SESSION_TTL_MILLISECONDS,
      path: '/',
    });
  }

  /**
   * Clears the `session` cookie on the response (logout).
   *
   * @param response - Outgoing Express response.
   * @remarks See {@link http://localhost:3002/docs/features/auth#session | Session cookie}.
   */
  clearSessionCookie(response: Response): void {
    response.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isCookieSecure,
      path: '/',
    });
  }
}

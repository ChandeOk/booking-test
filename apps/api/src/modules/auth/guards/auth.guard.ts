import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SessionService } from '../session.service';

/**
 * Global authentication guard (registered via `APP_GUARD`).
 *
 * @remarks Every route requires a valid `session` cookie unless it is marked with `@Public()`. On success
 * the guard puts `{ userId, phone }` into `request.actor`; otherwise throws `401 UNAUTHORIZED`. See
 * {@link http://localhost:3002/docs/features/auth#guards | Auth guards}.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * Checks the session cookie for protected routes and skips the check for `@Public()` routes.
   *
   * @param context - NestJS execution context.
   * @returns `true` when the request may proceed.
   * @throws {DomainError} `UNAUTHORIZED` when the session cookie is missing, invalid or expired.
   * @remarks See {@link http://localhost:3002/docs/features/auth#guards | Auth guards}.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublicRoute =
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;
    if (isPublicRoute) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const sessionToken = this.sessionService.extractSessionToken(request);
    if (sessionToken === null) {
      throw new DomainError('UNAUTHORIZED', 'Authentication required');
    }

    const actor = await this.sessionService.verifySessionToken(sessionToken);
    if (actor === null) {
      throw new DomainError('UNAUTHORIZED', 'Session is invalid or expired');
    }

    request.actor = actor;
    return true;
  }
}

import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import type { RequestActor } from '../../../common/tenant/tenant-scope';

/**
 * Route parameter decorator that returns the authenticated actor (`{ userId, phone }`) placed on the request by `AuthGuard`.
 *
 * @param _data - Unused decorator data.
 * @param context - NestJS execution context of the current handler.
 * @returns Authenticated actor resolved from the session token.
 * @throws {DomainError} `UNAUTHORIZED` when the handler is reached without an authenticated actor.
 * @remarks Use only on protected routes (without `@Public()`). See {@link http://localhost:3002/docs/features/auth#guards | Auth guards}.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestActor => {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    if (request.actor === undefined) {
      throw new DomainError('UNAUTHORIZED', 'Authentication required');
    }
    return request.actor;
  },
);

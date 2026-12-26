import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';

/**
 * Role guard for owner-only business routes (settings: name, slug, timezone).
 *
 * @remarks Must run after `AuthGuard` and `BusinessMemberGuard` (use `@UseGuards(AuthGuard, BusinessMemberGuard, BusinessOwnerGuard)`).
 * Reads `request.tenantScope.role`; an `admin` member receives `403 FORBIDDEN`. See
 * {@link http://localhost:3002/docs/features/businesses-and-halls#roles | Roles}.
 */
@Injectable()
export class BusinessOwnerGuard implements CanActivate {
  /**
   * Allows the request only when the resolved tenant scope belongs to the business owner.
   *
   * @param context - NestJS execution context.
   * @returns `true` when `request.tenantScope.role === 'owner'`.
   * @throws {DomainError} `UNAUTHORIZED` without a resolved tenant scope, `FORBIDDEN` for `admin` members.
   * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#roles | Roles}.
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const tenantScope = request.tenantScope;
    if (tenantScope === undefined) {
      throw new DomainError('UNAUTHORIZED', 'Authentication required');
    }
    if (tenantScope.role !== 'owner') {
      throw new DomainError('FORBIDDEN', 'Only the business owner can change business settings');
    }
    return true;
  }
}

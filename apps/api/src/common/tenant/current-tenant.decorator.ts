import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { DomainError } from '../errors/domain-error';
import type { RequestWithContext } from '../http/request-with-context';
import type { TenantScope } from './tenant-scope';

/**
 * Parameter decorator that extracts the tenant scope resolved by `BusinessMemberGuard`.
 *
 * @returns The `{ businessId, userId, role }` scope of the current member.
 * @throws {DomainError} `UNAUTHORIZED` when the route is used without `BusinessMemberGuard`.
 * @remarks Use it together with `@UseGuards(AuthGuard, BusinessMemberGuard)` on routes with `:businessId`. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TenantScope => {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    if (request.tenantScope === undefined) {
      throw new DomainError('UNAUTHORIZED', 'Tenant scope is not resolved');
    }
    return request.tenantScope;
  },
);

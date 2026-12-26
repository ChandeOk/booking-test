import { DomainError } from '../errors/domain-error';

/**
 * Authenticated actor resolved from the session cookie by `AuthGuard` (stage 3).
 *
 * @remarks Stored on the request as `request.actor`; see {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
export interface RequestActor {
  readonly userId: string;
  readonly phone: string;
}

/**
 * Tenant context resolved by `BusinessMemberGuard` (stage 3): the business being accessed and the member user.
 *
 * @remarks Passed to tenant-scoped repositories and services; see {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
export interface TenantScope {
  readonly businessId: string;
  readonly userId: string;
}

/**
 * Ensures that a loaded entity belongs to the current tenant scope.
 *
 * @param scopeBusinessId - Business id from the resolved tenant scope.
 * @param entityBusinessId - Business id stored on the loaded entity.
 * @throws {DomainError} `NOT_FOUND` when ids differ, so foreign ids are not revealed.
 * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
export function assertResourceInTenant(scopeBusinessId: string, entityBusinessId: string): void {
  if (scopeBusinessId !== entityBusinessId) {
    throw new DomainError('NOT_FOUND', 'Resource not found');
  }
}

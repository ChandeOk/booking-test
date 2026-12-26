import type { BusinessMemberRole } from '@booking/contracts';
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
 * Tenant context resolved by `BusinessMemberGuard`: the business being accessed, the member user and their role.
 *
 * @remarks Passed to tenant-scoped services; `role` lets owner-only routes reject administrators. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope} and {@link http://localhost:3002/docs/features/auth#guards | Auth guards}.
 */
export interface TenantScope {
  readonly businessId: string;
  readonly userId: string;
  readonly role: BusinessMemberRole;
}

/**
 * Business context resolved from an `X-Api-Key` header by `ApiKeyGuard` (stage 9).
 *
 * @remarks Stored on the request as `request.integrationActor`; incoming API lookups and mutations are scoped to `businessId`. See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
export interface IntegrationActor {
  readonly businessId: string;
  readonly apiKeyId: string;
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

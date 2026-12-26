import { assertResourceInTenant } from './tenant-scope';

/**
 * Base class for repositories whose every query is filtered by exactly one business id.
 *
 * @remarks Concrete repositories receive the business id from the resolved tenant scope only, never from an
 * arbitrary request payload. See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
 */
export abstract class TenantScopedRepository {
  protected constructor(protected readonly businessId: string) {}

  /**
   * Business id that every query of this repository instance must be scoped to.
   *
   * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
   */
  get scopeBusinessId(): string {
    return this.businessId;
  }

  /**
   * Throws `NOT_FOUND` when a loaded entity belongs to another business.
   *
   * @param entityBusinessId - Business id stored on the loaded entity.
   * @throws {DomainError} `NOT_FOUND` when the entity is outside the scope.
   * @remarks See {@link http://localhost:3002/docs/architecture/multi-tenancy#tenant-scope | Tenant scope}.
   */
  protected assertEntityInTenant(entityBusinessId: string): void {
    assertResourceInTenant(this.businessId, entityBusinessId);
  }
}

import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors/domain-error';
import { assertResourceInTenant } from './tenant-scope';
import { TenantScopedRepository } from './tenant-scoped.repository';

class DemoHallsRepository extends TenantScopedRepository {
  constructor(businessId: string) {
    super(businessId);
  }

  ensureHallBelongsToTenant(hallBusinessId: string): void {
    this.assertEntityInTenant(hallBusinessId);
  }
}

describe('tenant scope helpers', () => {
  it('exposes the business id every query must be scoped to', () => {
    const repository = new DemoHallsRepository('business-a');

    expect(repository.scopeBusinessId).toBe('business-a');
  });

  it('allows entities of the same business', () => {
    expect(() => assertResourceInTenant('business-a', 'business-a')).not.toThrow();
    expect(() =>
      new DemoHallsRepository('business-a').ensureHallBelongsToTenant('business-a'),
    ).not.toThrow();
  });

  it('hides entities of another business behind NOT_FOUND', () => {
    let thrownError: unknown;
    try {
      new DemoHallsRepository('business-a').ensureHallBelongsToTenant('business-b');
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(DomainError);
    expect((thrownError as DomainError).code).toBe('NOT_FOUND');
    expect((thrownError as DomainError).httpStatus).toBe(404);
    expect((thrownError as DomainError).message).toBe('Resource not found');
  });
});

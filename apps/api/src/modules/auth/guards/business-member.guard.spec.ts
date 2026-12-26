import type { BusinessMemberRole } from '@booking/contracts';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import type { BusinessesRepository } from '../../businesses/businesses.repository';
import { BusinessMemberGuard } from './business-member.guard';

const businessId = '00000000-0000-4000-8000-000000000001';
const actor = { userId: 'user-1', phone: '+79000000001' };

function createExecutionContext(request: RequestWithContext): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function createRepository(membershipRole: BusinessMemberRole | undefined): BusinessesRepository {
  return {
    findMembershipRole: vi.fn(async () => membershipRole),
  } as unknown as BusinessesRepository;
}

describe('BusinessMemberGuard', () => {
  it('rejects a request without an authenticated actor', async () => {
    const guard = new BusinessMemberGuard(createRepository('owner'));
    const request = { params: { businessId } } as unknown as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      httpStatus: 401,
    });
  });

  it('treats a malformed business id as BUSINESS_NOT_FOUND', async () => {
    const repository = createRepository('owner');
    const guard = new BusinessMemberGuard(repository);
    const request = {
      actor,
      params: { businessId: 'not-a-uuid' },
    } as unknown as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).rejects.toMatchObject({
      code: 'BUSINESS_NOT_FOUND',
      httpStatus: 404,
    });
    expect(repository.findMembershipRole).not.toHaveBeenCalled();
  });

  it('hides foreign businesses behind BUSINESS_NOT_FOUND', async () => {
    const repository = createRepository(undefined);
    const guard = new BusinessMemberGuard(repository);
    const request = { actor, params: { businessId } } as unknown as RequestWithContext;

    let thrownError: unknown;
    try {
      await guard.canActivate(createExecutionContext(request));
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(DomainError);
    expect((thrownError as DomainError).code).toBe('BUSINESS_NOT_FOUND');
    expect(repository.findMembershipRole).toHaveBeenCalledWith(businessId, actor.userId);
    expect(request.tenantScope).toBeUndefined();
  });

  it('rejects a client without business membership on an admin endpoint with BUSINESS_NOT_FOUND', async () => {
    const repository = createRepository(undefined);
    const guard = new BusinessMemberGuard(repository);
    const request = { actor, params: { businessId } } as unknown as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).rejects.toMatchObject({
      code: 'BUSINESS_NOT_FOUND',
      httpStatus: 404,
    });
    expect(request.tenantScope).toBeUndefined();
  });

  it('sets the tenant scope with the membership role for an owner', async () => {
    const repository = createRepository('owner');
    const guard = new BusinessMemberGuard(repository);
    const request = { actor, params: { businessId } } as unknown as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).resolves.toBe(true);
    expect(request.tenantScope).toEqual({ businessId, userId: actor.userId, role: 'owner' });
  });

  it('sets the tenant scope with the admin role for an administrator', async () => {
    const repository = createRepository('admin');
    const guard = new BusinessMemberGuard(repository);
    const request = { actor, params: { businessId } } as unknown as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).resolves.toBe(true);
    expect(request.tenantScope).toEqual({ businessId, userId: actor.userId, role: 'admin' });
  });
});

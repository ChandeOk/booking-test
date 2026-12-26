import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import { BusinessOwnerGuard } from './business-owner.guard';

function createExecutionContext(request: RequestWithContext): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('BusinessOwnerGuard', () => {
  const guard = new BusinessOwnerGuard();

  it('allows the owner of the business', () => {
    const request = {
      tenantScope: { businessId: 'business-1', userId: 'user-1', role: 'owner' },
    } as unknown as RequestWithContext;

    expect(guard.canActivate(createExecutionContext(request))).toBe(true);
  });

  it('rejects an admin member with FORBIDDEN', () => {
    const request = {
      tenantScope: { businessId: 'business-1', userId: 'user-2', role: 'admin' },
    } as unknown as RequestWithContext;

    expect(() => guard.canActivate(createExecutionContext(request))).toThrowError(
      expect.objectContaining({ code: 'FORBIDDEN', httpStatus: 403 }),
    );
  });

  it('rejects a request without a resolved tenant scope', () => {
    const request = {} as unknown as RequestWithContext;

    expect(() => guard.canActivate(createExecutionContext(request))).toThrowError(
      expect.objectContaining({ code: 'UNAUTHORIZED', httpStatus: 401 }),
    );
  });
});

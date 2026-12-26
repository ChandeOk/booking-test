import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { SessionService } from '../session.service';
import { AuthGuard } from './auth.guard';

class DemoController {}

function createExecutionContext(request: RequestWithContext): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function demoHandler() {},
    getClass: () => DemoController,
  } as unknown as ExecutionContext;
}

function createReflector(isPublicRoute: boolean): Reflector {
  return {
    getAllAndOverride: (metadataKey: string) =>
      metadataKey === IS_PUBLIC_KEY && isPublicRoute ? true : undefined,
  } as unknown as Reflector;
}

function createSessionService(
  sessionToken: string | null,
  actor: { userId: string; phone: string } | null,
): SessionService {
  return {
    extractSessionToken: vi.fn(() => sessionToken),
    verifySessionToken: vi.fn(async () => actor),
  } as unknown as SessionService;
}

describe('AuthGuard', () => {
  it('lets @Public() routes through without a session', async () => {
    const sessionService = createSessionService(null, null);
    const guard = new AuthGuard(createReflector(true), sessionService);
    const request: RequestWithContext = {} as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).resolves.toBe(true);
    expect(sessionService.extractSessionToken).not.toHaveBeenCalled();
    expect(request.actor).toBeUndefined();
  });

  it('rejects a protected route without a session cookie', async () => {
    const guard = new AuthGuard(createReflector(false), createSessionService(null, null));
    const request: RequestWithContext = {} as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).rejects.toMatchObject({
      name: 'DomainError',
      code: 'UNAUTHORIZED',
      httpStatus: 401,
    });
    expect(request.actor).toBeUndefined();
  });

  it('rejects a protected route with an invalid or expired token', async () => {
    const guard = new AuthGuard(createReflector(false), createSessionService('bad-token', null));
    const request: RequestWithContext = {} as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).rejects.toBeInstanceOf(
      DomainError,
    );
    expect(request.actor).toBeUndefined();
  });

  it('puts the verified actor on the request for a valid session', async () => {
    const actor = { userId: 'user-1', phone: '+79000000001' };
    const guard = new AuthGuard(createReflector(false), createSessionService('valid', actor));
    const request: RequestWithContext = {} as RequestWithContext;

    await expect(guard.canActivate(createExecutionContext(request))).resolves.toBe(true);
    expect(request.actor).toEqual(actor);
  });
});

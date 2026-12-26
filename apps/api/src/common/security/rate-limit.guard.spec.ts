import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors/domain-error';
import type { RequestWithContext } from '../http/request-with-context';
import { RateLimit } from './rate-limit.decorator';
import { RateLimitGuard } from './rate-limit.guard';
import { RateLimitStore } from './rate-limit.store';

function createExecutionContext(request: RequestWithContext, handler: object, controller: object) {
  const responseHeaders = new Map<string, string>();
  const context = {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({
        setHeader: (headerName: string, headerValue: string) => {
          responseHeaders.set(headerName, headerValue);
        },
      }),
    }),
  } as unknown as ExecutionContext;
  return { context, responseHeaders };
}

@RateLimit({ name: 'test-rule', limit: 2, windowSeconds: 60, keyKind: 'client-ip' })
class RateLimitedController {
  handleRequest(): void {}

  @RateLimit({ name: 'api-rule', limit: 1, windowSeconds: 60, keyKind: 'api-key-or-ip' })
  handleIncomingApi(): void {}

  unrestricted(): void {}
}

describe('RateLimitGuard', () => {
  it('skips routes without rate-limit metadata', () => {
    const guard = new RateLimitGuard(new Reflector(), new RateLimitStore());
    const request = { ip: '127.0.0.1', headers: {} } as unknown as RequestWithContext;
    const { context } = createExecutionContext(
      request,
      RateLimitedController.prototype.unrestricted,
      RateLimitedController,
    );
    expect(guard.canActivate(context)).toBe(true);
  });

  it('enforces the class-level rule and returns 429 with Retry-After details', () => {
    const guard = new RateLimitGuard(new Reflector(), new RateLimitStore());
    const request = { ip: '10.0.0.1', headers: {} } as unknown as RequestWithContext;
    const { context, responseHeaders } = createExecutionContext(
      request,
      RateLimitedController.prototype.handleRequest,
      RateLimitedController,
    );

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    let thrownError: unknown;
    try {
      guard.canActivate(context);
    } catch (error) {
      thrownError = error;
    }
    expect(thrownError).toBeInstanceOf(DomainError);
    expect(thrownError).toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      httpStatus: 429,
      details: { retryAfterSeconds: expect.any(Number) },
    });
    expect(responseHeaders.get('Retry-After')).toEqual(expect.stringMatching(/^\d+$/));
  });

  it('keys API-key rules by a hash of X-Api-Key and keeps different keys independent', () => {
    const guard = new RateLimitGuard(new Reflector(), new RateLimitStore());
    const requestWithKeyA = {
      ip: '10.0.0.1',
      headers: { 'x-api-key': 'hb_live_key_a' },
    } as unknown as RequestWithContext;
    const requestWithKeyB = {
      ip: '10.0.0.1',
      headers: { 'x-api-key': 'hb_live_key_b' },
    } as unknown as RequestWithContext;
    const keyAExecutionContext = createExecutionContext(
      requestWithKeyA,
      RateLimitedController.prototype.handleIncomingApi,
      RateLimitedController,
    ).context;
    const keyBExecutionContext = createExecutionContext(
      requestWithKeyB,
      RateLimitedController.prototype.handleIncomingApi,
      RateLimitedController,
    ).context;

    expect(guard.canActivate(keyAExecutionContext)).toBe(true);
    expect(() => guard.canActivate(keyAExecutionContext)).toThrow(DomainError);
    expect(guard.canActivate(keyBExecutionContext)).toBe(true);
  });
});

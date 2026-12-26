import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors/domain-error';
import type { RequestWithContext } from '../http/request-with-context';
import { decideMutationOrigin, normalizeOrigin } from './request-origin';
import { buildRequestOrigin, RequestOriginGuard } from './request-origin.guard';

function createExecutionContext(request: RequestWithContext): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function createRequest(requestInput: {
  method: string;
  headers?: Record<string, string>;
  protocol?: string;
}): RequestWithContext {
  return {
    method: requestInput.method,
    headers: requestInput.headers ?? {},
    protocol: requestInput.protocol ?? 'http',
  } as unknown as RequestWithContext;
}

describe('mutation origin decision', () => {
  it('allows safe methods regardless of origin headers', () => {
    expect(
      decideMutationOrigin({
        method: 'GET',
        originHeader: 'https://evil.example',
        secFetchSiteHeader: 'cross-site',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: 'http://localhost:3000',
      }),
    ).toBe('allowed');
  });

  it('allows matching configured and same-request origins', () => {
    expect(
      decideMutationOrigin({
        method: 'POST',
        originHeader: 'http://localhost:3001',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: 'http://localhost:3001',
      }),
    ).toBe('allowed');
    expect(
      decideMutationOrigin({
        method: 'PATCH',
        originHeader: 'http://localhost:3000',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: 'http://localhost:3000',
      }),
    ).toBe('allowed');
  });

  it('rejects mismatching, malformed and cross-site browser requests', () => {
    expect(
      decideMutationOrigin({
        method: 'POST',
        originHeader: 'https://evil.example',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: 'http://localhost:3000',
      }),
    ).toBe('rejected_origin');
    expect(
      decideMutationOrigin({
        method: 'POST',
        originHeader: 'null',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: null,
      }),
    ).toBe('rejected_origin');
    expect(
      decideMutationOrigin({
        method: 'POST',
        originHeader: 'http://localhost:3001',
        secFetchSiteHeader: 'cross-site',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: 'http://localhost:3001',
      }),
    ).toBe('rejected_cross_site');
  });

  it('checks Referer when Origin is absent and allows non-browser clients without browser headers', () => {
    expect(
      decideMutationOrigin({
        method: 'DELETE',
        refererHeader: 'https://evil.example/form',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: null,
      }),
    ).toBe('rejected_origin');
    expect(
      decideMutationOrigin({
        method: 'POST',
        refererHeader: 'http://localhost:3001/app',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: null,
      }),
    ).toBe('allowed');
    expect(
      decideMutationOrigin({
        method: 'POST',
        allowedOrigins: ['http://localhost:3001'],
        requestOrigin: null,
      }),
    ).toBe('allowed');
  });

  it('normalizes origins and rejects non-http schemes', () => {
    expect(normalizeOrigin('http://localhost:3001/path')).toBe('http://localhost:3001');
    expect(normalizeOrigin('javascript:alert(1)')).toBeNull();
    expect(normalizeOrigin('')).toBeNull();
  });
});

describe('RequestOriginGuard', () => {
  it('builds the request origin from forwarded host and protocol headers', () => {
    const request = createRequest({
      method: 'POST',
      headers: { host: 'localhost:3001', 'x-forwarded-proto': 'https' },
    });
    expect(buildRequestOrigin(request)).toBe('https://localhost:3001');
  });

  it('allows same-origin mutations and rejects cross-origin mutations', () => {
    const guard = new RequestOriginGuard();
    const allowedRequest = createRequest({
      method: 'POST',
      headers: { host: 'localhost:3001', origin: 'http://localhost:3001' },
    });
    expect(guard.canActivate(createExecutionContext(allowedRequest))).toBe(true);

    const blockedRequest = createRequest({
      method: 'POST',
      headers: { host: 'localhost:3001', origin: 'https://evil.example' },
    });
    expect(() => guard.canActivate(createExecutionContext(blockedRequest))).toThrow(DomainError);
    try {
      guard.canActivate(createExecutionContext(blockedRequest));
    } catch (error) {
      expect(error).toMatchObject({ code: 'FORBIDDEN', httpStatus: 403 });
    }
  });
});

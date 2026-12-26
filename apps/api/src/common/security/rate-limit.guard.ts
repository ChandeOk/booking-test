import { createHash } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { DomainError } from '../errors/domain-error';
import type { RateLimitOptions } from './rate-limit';
import { RATE_LIMIT_METADATA_KEY } from './rate-limit.decorator';
import { RateLimitStore } from './rate-limit.store';

function readHeaderValue(rawHeader: string | string[] | undefined): string | undefined {
  return Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
}

function getClientIp(request: Request): string {
  return request.ip ?? request.socket?.remoteAddress ?? 'unknown';
}

function buildRateLimitKey(rateLimitOptions: RateLimitOptions, request: Request): string {
  if (rateLimitOptions.keyKind === 'api-key-or-ip') {
    const rawApiKey = readHeaderValue(request.headers['x-api-key'])?.trim() ?? '';
    if (rawApiKey !== '') {
      const apiKeyHash = createHash('sha256').update(rawApiKey).digest('hex');
      return `api-key:${apiKeyHash}`;
    }
    return `ip:${getClientIp(request)}`;
  }
  return `ip:${getClientIp(request)}`;
}

/**
 * Global rate-limit guard enforcing `@RateLimit` metadata on OTP and incoming integration endpoints.
 *
 * @remarks Uses the in-memory {@link RateLimitStore} (single instance). Excess requests fail with
 * `429 TOO_MANY_REQUESTS`, `details.retryAfterSeconds` and the `Retry-After` response header. API keys are hashed
 * with SHA-256 before becoming map keys. See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimitStore: RateLimitStore,
  ) {}

  /**
   * Checks the configured rule of the target handler or controller and consumes one request slot.
   *
   * @param context - NestJS execution context.
   * @returns `true` when the request is allowed or the route has no rate-limit rule.
   * @throws {DomainError} `TOO_MANY_REQUESTS` (429) with `details.retryAfterSeconds` when the limit is exceeded.
   * @remarks See {@link http://localhost:3002/docs/architecture/security#rate-limiting | Rate limiting}.
   */
  canActivate(context: ExecutionContext): boolean {
    const rateLimitOptions = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(
      RATE_LIMIT_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (rateLimitOptions === undefined) {
      return true;
    }

    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<Request>();
    const rateLimitKey = `${rateLimitOptions.name}:${buildRateLimitKey(rateLimitOptions, request)}`;
    const rateLimitDecision = this.rateLimitStore.consume({
      key: rateLimitKey,
      limit: rateLimitOptions.limit,
      windowSeconds: rateLimitOptions.windowSeconds,
    });

    if (!rateLimitDecision.isAllowed) {
      const response = httpContext.getResponse<Response | undefined>();
      if (response !== undefined && typeof response.setHeader === 'function') {
        response.setHeader('Retry-After', String(rateLimitDecision.retryAfterSeconds));
      }
      throw new DomainError('TOO_MANY_REQUESTS', 'Too many requests', {
        retryAfterSeconds: rateLimitDecision.retryAfterSeconds,
      });
    }

    return true;
  }
}

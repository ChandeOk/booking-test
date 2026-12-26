import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { getEnv } from '../../config/env';
import { DomainError } from '../errors/domain-error';
import { decideMutationOrigin, normalizeOrigin } from './request-origin';

function readFirstHeaderValue(rawHeader: string | string[] | undefined): string | undefined {
  if (Array.isArray(rawHeader)) {
    return rawHeader[0];
  }
  return rawHeader;
}

/**
 * Builds the origin of the API request from host and forwarded protocol headers.
 *
 * @param request - Incoming Express request.
 * @returns Normalized request origin or `null` when the host header is missing.
 * @remarks Behind nginx the original host/protocol arrive in `Host`/`X-Forwarded-*` headers. See {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
 */
export function buildRequestOrigin(request: Request): string | null {
  const forwardedHost = readFirstHeaderValue(request.headers['x-forwarded-host'])?.split(',')[0];
  const hostHeader = forwardedHost?.trim() || request.headers.host?.trim();
  if (hostHeader === undefined || hostHeader === '') {
    return null;
  }
  const forwardedProto = readFirstHeaderValue(request.headers['x-forwarded-proto'])?.split(',')[0];
  const protocol = forwardedProto?.trim() || request.protocol || 'http';
  return normalizeOrigin(`${protocol}://${hostHeader}`);
}

/**
 * Global guard that blocks cross-origin state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`).
 *
 * @remarks Allows the configured `WEB_ORIGIN` and the request's own origin; rejects browser requests with
 * `Sec-Fetch-Site: cross-site` or a mismatching/malformed `Origin`/`Referer`. Non-browser clients without browser
 * origin headers are allowed. See {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
 */
@Injectable()
export class RequestOriginGuard implements CanActivate {
  /**
   * Validates the origin headers of the incoming request.
   *
   * @param context - NestJS execution context.
   * @returns `true` when the request is same-origin/allowed or a non-browser client.
   * @throws {DomainError} `FORBIDDEN` when the request comes from a disallowed cross-site origin.
   * @remarks See {@link http://localhost:3002/docs/architecture/security#origin-check | Origin check}.
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const originDecision = decideMutationOrigin({
      method: request.method,
      originHeader: readFirstHeaderValue(request.headers.origin),
      refererHeader: readFirstHeaderValue(request.headers.referer),
      secFetchSiteHeader: readFirstHeaderValue(request.headers['sec-fetch-site']),
      allowedOrigins: [getEnv().WEB_ORIGIN],
      requestOrigin: buildRequestOrigin(request),
    });

    if (originDecision !== 'allowed') {
      throw new DomainError('FORBIDDEN', 'Cross-origin request is not allowed');
    }
    return true;
  }
}

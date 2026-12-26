import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { DomainError } from '../../../common/errors/domain-error';
import type { RequestWithContext } from '../../../common/http/request-with-context';
import { ApiKeysService } from '../api-keys.service';

/**
 * Authentication guard for incoming integration routes (`/api/integrations/v1/...`).
 *
 * @remarks Reads the `X-Api-Key` header, hashes it with SHA-256 and looks up an active (non-revoked) key. On success
 * puts `{ businessId, apiKeyId }` into `request.integrationActor` and updates `last_used_at`; missing, unknown or
 * revoked keys throw `401 INVALID_API_KEY`. Routes using this guard are also marked `@Public()` so the session-based
 * global `AuthGuard` does not require a cookie. See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  /**
   * Authenticates the request by its `X-Api-Key` header.
   *
   * @param context - NestJS execution context.
   * @returns `true` when the API key is active.
   * @throws {DomainError} `INVALID_API_KEY` (401) when the header is missing, unknown or revoked.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const rawHeader = request.headers['x-api-key'];
    const rawApiKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (rawApiKey === undefined || rawApiKey.trim() === '') {
      throw new DomainError('INVALID_API_KEY', 'API key is required');
    }
    const integrationActor = await this.apiKeysService.authenticateApiKey(rawApiKey.trim());
    if (integrationActor === null) {
      throw new DomainError('INVALID_API_KEY', 'API key is invalid or revoked');
    }
    request.integrationActor = integrationActor;
    return true;
  }
}

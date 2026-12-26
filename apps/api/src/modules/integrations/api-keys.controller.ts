import {
  type ApiKey,
  type ApiKeyWithSecret,
  type CreateApiKeyInput,
  createApiKeySchema,
} from '@booking/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../common/tenant/current-tenant.decorator';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { AuthGuard } from '../auth/guards/auth.guard';
import { BusinessMemberGuard } from '../auth/guards/business-member.guard';
import { ApiKeysService } from './api-keys.service';

/**
 * Admin HTTP endpoints for incoming integration API keys under `/api/businesses/:businessId/api-keys`.
 *
 * @remarks Every route requires a session and business membership (`AuthGuard` + `BusinessMemberGuard`); both `owner`
 * and `admin` manage keys. The plain secret is returned only by the create response; `DELETE` revokes the key
 * (`revoked_at`) and keeps it in the list. Foreign or malformed key ids are reported as `404 API_KEY_NOT_FOUND`. See
 * {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
@Controller('businesses/:businessId/api-keys')
@UseGuards(AuthGuard, BusinessMemberGuard)
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  /**
   * `GET /api/businesses/:businessId/api-keys` — lists API keys without secrets.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns API key metadata entities ordered by creation instant descending, including revoked keys.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  @Get()
  listApiKeys(@CurrentTenant() tenantScope: TenantScope): Promise<ApiKey[]> {
    return this.apiKeysService.listApiKeys(tenantScope);
  }

  /**
   * `POST /api/businesses/:businessId/api-keys` — creates an API key and returns its secret once.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param apiKeyInput - Body validated by `createApiKeySchema` `{ name }`.
   * @returns `{ apiKey, secret }` with `201 Created`; `secret` is the plain `X-Api-Key` value.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
   */
  @Post()
  createApiKey(
    @CurrentTenant() tenantScope: TenantScope,
    @Body({ schema: createApiKeySchema }) apiKeyInput: CreateApiKeyInput,
  ): Promise<ApiKeyWithSecret> {
    return this.apiKeysService.createApiKey(tenantScope, apiKeyInput);
  }

  /**
   * `DELETE /api/businesses/:businessId/api-keys/:apiKeyId` — revokes an API key.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param apiKeyId - API key id from the route.
   * @returns `204 No Content`; repeated revocation is idempotent.
   * @throws {DomainError} `API_KEY_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks Sets `revoked_at`; requests with the revoked key get `401 INVALID_API_KEY`. See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  @Delete(':apiKeyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeApiKey(
    @CurrentTenant() tenantScope: TenantScope,
    @Param('apiKeyId') apiKeyId: string,
  ): Promise<void> {
    await this.apiKeysService.revokeApiKey(tenantScope, apiKeyId);
  }
}

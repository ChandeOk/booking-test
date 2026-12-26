import {
  type ApiKey,
  type ApiKeyWithSecret,
  type CreateApiKeyInput,
  uuidSchema,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { IntegrationActor, TenantScope } from '../../common/tenant/tenant-scope';
import { ApiKeysRepository } from './api-keys.repository';
import { generateApiKeySecret, hashApiKeySecret } from './domain/secrets';
import { mapApiKeyRow } from './integration.mapper';

/**
 * API key management and authentication for incoming integration requests.
 *
 * @remarks Both `owner` and `admin` members manage keys. The plain secret (`hb_live_…`) is returned only once on
 * creation; `api_keys` stores the display prefix (`keyPrefix`) and the SHA-256 hash (`keyHash`). Revocation sets
 * `revoked_at` and keeps the row for audit; a revoked or unknown key authenticates as `null` (`401 INVALID_API_KEY`).
 * See {@link http://localhost:3002/docs/integrations/incoming-api | Incoming API}.
 */
@Injectable()
export class ApiKeysService {
  constructor(private readonly apiKeysRepository: ApiKeysRepository) {}

  /**
   * Lists API keys of the current business without secrets or hashes.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns API key metadata entities ordered by creation instant descending, including revoked keys.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  async listApiKeys(tenantScope: TenantScope): Promise<ApiKey[]> {
    const apiKeyRows = await this.apiKeysRepository.listByBusiness(tenantScope.businessId);
    return apiKeyRows.map(mapApiKeyRow);
  }

  /**
   * Creates an API key and returns the plain secret once.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param apiKeyInput - Validated `createApiKeySchema` body `{ name }`.
   * @returns `{ apiKey, secret }`: key metadata (`keyPrefix` for display) and the plain `X-Api-Key` value.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
   */
  async createApiKey(
    tenantScope: TenantScope,
    apiKeyInput: CreateApiKeyInput,
  ): Promise<ApiKeyWithSecret> {
    const generatedKey = generateApiKeySecret();
    const createdApiKey = await this.apiKeysRepository.create({
      businessId: tenantScope.businessId,
      name: apiKeyInput.name,
      keyPrefix: generatedKey.keyPrefix,
      keyHash: generatedKey.keyHash,
    });
    return { apiKey: mapApiKeyRow(createdApiKey), secret: generatedKey.secret };
  }

  /**
   * Revokes an API key (`revoked_at = now()`); repeated revocation is idempotent.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param apiKeyId - API key id from the route.
   * @throws {DomainError} `API_KEY_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks The key row stays in the list with `revokedAt` set; requests with the revoked key get `401 INVALID_API_KEY`. See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  async revokeApiKey(tenantScope: TenantScope, apiKeyId: string): Promise<void> {
    const parsedApiKeyId = uuidSchema.safeParse(apiKeyId);
    if (!parsedApiKeyId.success) {
      throw new DomainError('API_KEY_NOT_FOUND', 'API key not found');
    }
    const existingApiKey = await this.apiKeysRepository.findById(
      tenantScope.businessId,
      parsedApiKeyId.data,
    );
    if (existingApiKey === undefined) {
      throw new DomainError('API_KEY_NOT_FOUND', 'API key not found');
    }
    if (existingApiKey.revokedAt !== null) {
      return;
    }
    await this.apiKeysRepository.revokeById(tenantScope.businessId, existingApiKey.id, new Date());
  }

  /**
   * Authenticates a plain `X-Api-Key` value and updates `last_used_at` on success.
   *
   * @param rawApiKey - Plain value of the `X-Api-Key` header.
   * @returns Integration actor `{ businessId, apiKeyId }` for an active key, or `null` when the key is unknown or revoked.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
   */
  async authenticateApiKey(rawApiKey: string): Promise<IntegrationActor | null> {
    const keyHash = hashApiKeySecret(rawApiKey);
    const apiKeyRow = await this.apiKeysRepository.findByKeyHash(keyHash);
    if (apiKeyRow === undefined || apiKeyRow.revokedAt !== null) {
      return null;
    }
    await this.apiKeysRepository.touchLastUsedAt(apiKeyRow.id, new Date());
    return { businessId: apiKeyRow.businessId, apiKeyId: apiKeyRow.id };
  }
}

import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { type ApiKeyRow, apiKeys } from '../../database/schema';

/**
 * Insert values of an API key row.
 *
 * @remarks Only the display prefix and SHA-256 hash of the plain secret are stored. See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
export interface CreateApiKeyRowInput {
  readonly businessId: string;
  readonly name: string;
  readonly keyPrefix: string;
  readonly keyHash: string;
}

/**
 * Repository of API keys for incoming integration requests (`api_keys`).
 *
 * @remarks Keys are looked up by `key_hash` (unique); revocation sets `revoked_at` and keeps the row for audit. See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
 */
@Injectable()
export class ApiKeysRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Lists API keys of the business, including revoked ones.
   *
   * @param businessId - Business id from the tenant scope.
   * @returns API key rows ordered by creation instant descending, then by id.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  async listByBusiness(businessId: string): Promise<ApiKeyRow[]> {
    return this.databaseService.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.businessId, businessId))
      .orderBy(desc(apiKeys.createdAt), asc(apiKeys.id));
  }

  /**
   * Finds an API key of the business by id.
   *
   * @param businessId - Business id from the tenant scope.
   * @param apiKeyId - API key id.
   * @returns API key row or `undefined` when the key does not exist in this business.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  async findById(businessId: string, apiKeyId: string): Promise<ApiKeyRow | undefined> {
    const apiKeyRows = await this.databaseService.db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.businessId, businessId), eq(apiKeys.id, apiKeyId)))
      .limit(1);

    return apiKeyRows[0];
  }

  /**
   * Finds an API key by the hash of the presented `X-Api-Key` value.
   *
   * @param keyHash - Hex SHA-256 hash of the plain key.
   * @returns API key row of any business or `undefined` when the hash is unknown.
   * @remarks Revocation is checked by the caller (`revokedAt !== null` → `401 INVALID_API_KEY`). See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
   */
  async findByKeyHash(keyHash: string): Promise<ApiKeyRow | undefined> {
    const apiKeyRows = await this.databaseService.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.keyHash, keyHash))
      .limit(1);

    return apiKeyRows[0];
  }

  /**
   * Inserts a new API key with its prefix and hash.
   *
   * @param apiKeyInput - Business id, display name, key prefix and key hash.
   * @returns Inserted API key row.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  async create(apiKeyInput: CreateApiKeyRowInput): Promise<ApiKeyRow> {
    const insertedRows = await this.databaseService.db
      .insert(apiKeys)
      .values({
        businessId: apiKeyInput.businessId,
        name: apiKeyInput.name,
        keyPrefix: apiKeyInput.keyPrefix,
        keyHash: apiKeyInput.keyHash,
      })
      .returning();

    const createdApiKey = insertedRows[0];
    if (createdApiKey === undefined) {
      throw new Error('Failed to create API key');
    }
    return createdApiKey;
  }

  /**
   * Revokes an active API key of the business by setting `revoked_at`.
   *
   * @param businessId - Business id from the tenant scope.
   * @param apiKeyId - API key id.
   * @param revokedAt - Revocation instant.
   * @returns Revoked API key row or `undefined` when the key is missing or already revoked.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
   */
  async revokeById(
    businessId: string,
    apiKeyId: string,
    revokedAt: Date,
  ): Promise<ApiKeyRow | undefined> {
    const updatedRows = await this.databaseService.db
      .update(apiKeys)
      .set({ revokedAt })
      .where(
        and(
          eq(apiKeys.businessId, businessId),
          eq(apiKeys.id, apiKeyId),
          isNull(apiKeys.revokedAt),
        ),
      )
      .returning();

    return updatedRows[0];
  }

  /**
   * Updates `last_used_at` of an API key after successful authentication.
   *
   * @param apiKeyId - API key id.
   * @param usedAt - Request instant.
   * @remarks See {@link http://localhost:3002/docs/integrations/incoming-api#auth | Incoming API authentication}.
   */
  async touchLastUsedAt(apiKeyId: string, usedAt: Date): Promise<void> {
    await this.databaseService.db
      .update(apiKeys)
      .set({ lastUsedAt: usedAt })
      .where(eq(apiKeys.id, apiKeyId));
  }
}

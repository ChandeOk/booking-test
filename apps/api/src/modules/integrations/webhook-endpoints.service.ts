import {
  type CreateWebhookEndpointInput,
  type UpdateWebhookEndpointInput,
  uuidSchema,
  type WebhookEndpoint,
  type WebhookEndpointWithSecret,
} from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import type { WebhookEndpointRow } from '../../database/schema';
import { generateWebhookSecret } from './domain/secrets';
import { mapWebhookEndpointRow, mapWebhookEndpointWithSecretRow } from './integration.mapper';
import { WebhookEndpointsRepository } from './webhook-endpoints.repository';

/**
 * Webhook endpoint management: list, create (secret shown once), update, secret rotation and soft deactivation.
 *
 * @remarks Both `owner` and `admin` members manage endpoints. A foreign, malformed or missing endpoint id is reported as
 * `404 WEBHOOK_ENDPOINT_NOT_FOUND`. `DELETE` sets `is_active = false` and keeps the delivery log; pending deliveries of a
 * deactivated endpoint are moved to `failed` by the worker. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
@Injectable()
export class WebhookEndpointsService {
  constructor(private readonly webhookEndpointsRepository: WebhookEndpointsRepository) {}

  /**
   * Lists webhook endpoints of the current business without their secrets.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @returns Webhook endpoint entities ordered by creation instant descending.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async listEndpoints(tenantScope: TenantScope): Promise<WebhookEndpoint[]> {
    const endpointRows = await this.webhookEndpointsRepository.listByBusiness(
      tenantScope.businessId,
    );
    return endpointRows.map(mapWebhookEndpointRow);
  }

  /**
   * Creates a webhook endpoint with a generated signing secret.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointInput - Validated `createWebhookEndpointSchema` body `{ url, events, isActive? }`.
   * @returns Created endpoint with its `secret` (shown only in this response).
   * @remarks The secret signs deliveries together with `X-Webhook-Timestamp` and the raw body. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#signature | Webhook signature}.
   */
  async createEndpoint(
    tenantScope: TenantScope,
    endpointInput: CreateWebhookEndpointInput,
  ): Promise<WebhookEndpointWithSecret> {
    const createdEndpoint = await this.webhookEndpointsRepository.create({
      businessId: tenantScope.businessId,
      url: endpointInput.url,
      secret: generateWebhookSecret(),
      events: [...endpointInput.events],
      isActive: endpointInput.isActive ?? true,
    });
    return mapWebhookEndpointWithSecretRow(createdEndpoint);
  }

  /**
   * Updates URL, subscribed events and/or activity flag of a webhook endpoint.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointId - Webhook endpoint id from the route.
   * @param endpointPatch - Validated `updateWebhookEndpointSchema` patch; omitted fields keep their values.
   * @returns Updated endpoint entity without the secret.
   * @throws {DomainError} `WEBHOOK_ENDPOINT_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks Changes to `events` affect only events emitted after the update; already enqueued deliveries keep their event type. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async updateEndpoint(
    tenantScope: TenantScope,
    endpointId: string,
    endpointPatch: UpdateWebhookEndpointInput,
  ): Promise<WebhookEndpoint> {
    const existingEndpoint = await this.findEndpointRowOrThrow(tenantScope, endpointId);
    const updatedEndpoint = await this.webhookEndpointsRepository.updateById(
      tenantScope.businessId,
      existingEndpoint.id,
      {
        url: endpointPatch.url,
        events: endpointPatch.events === undefined ? undefined : [...endpointPatch.events],
        isActive: endpointPatch.isActive,
      },
    );
    if (updatedEndpoint === undefined) {
      throw new DomainError('WEBHOOK_ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
    }
    return mapWebhookEndpointRow(updatedEndpoint);
  }

  /**
   * Rotates the signing secret of a webhook endpoint and returns the new secret once.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointId - Webhook endpoint id from the route.
   * @returns Endpoint entity with the new `secret`.
   * @throws {DomainError} `WEBHOOK_ENDPOINT_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks The worker reads the current endpoint secret on every attempt, so retries after rotation are signed with the new secret. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async rotateEndpointSecret(
    tenantScope: TenantScope,
    endpointId: string,
  ): Promise<WebhookEndpointWithSecret> {
    const existingEndpoint = await this.findEndpointRowOrThrow(tenantScope, endpointId);
    const rotatedEndpoint = await this.webhookEndpointsRepository.updateById(
      tenantScope.businessId,
      existingEndpoint.id,
      { secret: generateWebhookSecret() },
    );
    if (rotatedEndpoint === undefined) {
      throw new DomainError('WEBHOOK_ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
    }
    return mapWebhookEndpointWithSecretRow(rotatedEndpoint);
  }

  /**
   * Soft-deactivates a webhook endpoint (`is_active = false`); the endpoint and its delivery history are kept.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param endpointId - Webhook endpoint id from the route.
   * @throws {DomainError} `WEBHOOK_ENDPOINT_NOT_FOUND` (404) for a malformed or foreign id.
   * @remarks Deactivation is idempotent and can be reverted with `PATCH { isActive: true }`. Pending deliveries of a deactivated endpoint are marked `failed` by the worker. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async deactivateEndpoint(tenantScope: TenantScope, endpointId: string): Promise<void> {
    const existingEndpoint = await this.findEndpointRowOrThrow(tenantScope, endpointId);
    if (!existingEndpoint.isActive) {
      return;
    }
    await this.webhookEndpointsRepository.updateById(tenantScope.businessId, existingEndpoint.id, {
      isActive: false,
    });
  }

  private async findEndpointRowOrThrow(
    tenantScope: TenantScope,
    endpointId: string,
  ): Promise<WebhookEndpointRow> {
    const parsedEndpointId = uuidSchema.safeParse(endpointId);
    if (!parsedEndpointId.success) {
      throw new DomainError('WEBHOOK_ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
    }
    const endpointRow = await this.webhookEndpointsRepository.findById(
      tenantScope.businessId,
      parsedEndpointId.data,
    );
    if (endpointRow === undefined) {
      throw new DomainError('WEBHOOK_ENDPOINT_NOT_FOUND', 'Webhook endpoint not found');
    }
    return endpointRow;
  }
}

import { uuidSchema, type WebhookDeliveriesQuery, type WebhookDelivery } from '@booking/contracts';
import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/errors/domain-error';
import type { TenantScope } from '../../common/tenant/tenant-scope';
import { mapWebhookDeliveryRow } from './integration.mapper';
import { WebhookDeliveriesRepository } from './webhook-deliveries.repository';

/**
 * Webhook delivery log use cases: filtered list and manual redelivery of dead-letter deliveries.
 *
 * @remarks Both `owner` and `admin` members can read the log and retry deliveries. A foreign, malformed or missing
 * delivery id is reported as `404 WEBHOOK_DELIVERY_NOT_FOUND`. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
@Injectable()
export class WebhookDeliveriesService {
  constructor(private readonly webhookDeliveriesRepository: WebhookDeliveriesRepository) {}

  /**
   * Lists webhook deliveries of the current business with optional status and event type filters.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param deliveryFilter - Validated `webhookDeliveriesQuerySchema` query `{ status?, eventType? }`.
   * @returns Delivery entities ordered by creation instant descending, including payload, attempts and last response/error.
   * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
   */
  async listDeliveries(
    tenantScope: TenantScope,
    deliveryFilter: WebhookDeliveriesQuery,
  ): Promise<WebhookDelivery[]> {
    const deliveryRows = await this.webhookDeliveriesRepository.listByBusiness(
      tenantScope.businessId,
      deliveryFilter,
    );
    return deliveryRows.map(mapWebhookDeliveryRow);
  }

  /**
   * Resets a `failed` (dead-letter) delivery to `pending` with `attempts = 0` and `next_attempt_at = now`.
   *
   * @param tenantScope - Tenant scope resolved by `BusinessMemberGuard`.
   * @param deliveryId - Delivery id from the route.
   * @returns Updated delivery entity with `status: 'pending'` and `attempts: 0`.
   * @throws {DomainError} `WEBHOOK_DELIVERY_NOT_FOUND` (404) for a malformed or foreign id, `CONFLICT` (409) when the delivery is not `failed` (`pending` or `delivered`).
   * @remarks The worker picks the delivery up on its next poll and gives it a fresh cycle of up to 6 attempts. See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#dead-letter | Dead letter and manual redelivery}.
   */
  async retryDelivery(tenantScope: TenantScope, deliveryId: string): Promise<WebhookDelivery> {
    const parsedDeliveryId = uuidSchema.safeParse(deliveryId);
    if (!parsedDeliveryId.success) {
      throw new DomainError('WEBHOOK_DELIVERY_NOT_FOUND', 'Webhook delivery not found');
    }
    const existingDelivery = await this.webhookDeliveriesRepository.findById(
      tenantScope.businessId,
      parsedDeliveryId.data,
    );
    if (existingDelivery === undefined) {
      throw new DomainError('WEBHOOK_DELIVERY_NOT_FOUND', 'Webhook delivery not found');
    }
    if (existingDelivery.status !== 'failed') {
      throw new DomainError('CONFLICT', 'Only failed webhook deliveries can be retried');
    }
    const resetDelivery = await this.webhookDeliveriesRepository.resetFailedForRetry(
      tenantScope.businessId,
      existingDelivery.id,
      new Date(),
    );
    if (resetDelivery === undefined) {
      throw new DomainError('CONFLICT', 'Webhook delivery status changed concurrently');
    }
    return mapWebhookDeliveryRow(resetDelivery);
  }
}
